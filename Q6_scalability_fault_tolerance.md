# Q6. Scalability and Fault Tolerance

This document details the architectural strategies employed by BookmarkHub to scale horizontal throughput, ensure database durability, manage caching, handle event-driven retries, and recover from disaster events.

---

## 1. Scaling Paradigms

```mermaid
graph TD
    subgraph vertical_scaling ["Vertical Scaling: Scale Up"]
        ServerV1["Small Instance <br> 4 Cores, 8GB RAM"] -->|Upgrade Hardware| ServerV2["Large Instance <br> 64 Cores, 256GB RAM"]
    end

    subgraph horizontal_scaling ["Horizontal Scaling: Scale Out"]
        LB["Load Balancer"] --> Web1["Service Instance 1"]
        LB --> Web2["Service Instance 2"]
        LB --> Web3["Service Instance 3"]
        LB --> Web4["Service Instance 4"]
    end
```

### Horizontal vs. Vertical Scaling
* **Vertical Scaling (Scale Up)** involves increasing the capacity of a single physical server (e.g., upgrading a database instance from 16GB to 128GB of RAM). While simple to perform, it hits hardware limits and represents a single point of failure (SPOF).
* **Horizontal Scaling (Scale Out)** adds multiple standard server instances behind a load balancer. BookmarkHub implements horizontal scaling for all microservice layers by maintaining stateless applications. Session profiles are stored externally in Redis, permitting instances to scale up/down automatically matching demand.

---

## 2. Database Scaling

### Database Sharding
To scale writes on the document datastore (MongoDB), BookmarkHub employs database sharding. Data is distributed across independent databases using a Sharding Key.
* **Chosen Key**: `user_id` (UUID).
* **Rationale**: Almost all read and write queries are contextual to a specific user (e.g., fetching a user's folders, saving a link, searching their dashboard). By partitioning data on `user_id`, all updates for User A map to Shard A, preventing expensive multi-shard queries (scatter-gather operations) and isolating traffic.

### Database Replication
To protect transactional relational data (PostgreSQL), we implement primary-secondary replication.

```mermaid
graph LR
    Master[("PostgreSQL Primary <br> Reads and Writes")] -->|Async Replication| Replica1[("PostgreSQL Replica 1 <br> Read Only")]
    Master -->|Async Replication| Replica2[("PostgreSQL Replica 2 <br> Read Only")]
    
    style Master fill:#f9f,stroke:#333,stroke-width:2px
```

* **Read/Write Split**: All write requests (`INSERT`, `UPDATE`, `DELETE`) route to the PostgreSQL Primary. Read queries (`SELECT`) route to multiple read-only secondary replicas, scaling read throughput.
* **Failover**: We use Patroni and ZooKeeper to perform automated failover detection. If the primary node experiences a crash, the coordinator initiates a vote, promoting the standby replica with the lowest replication lag to Primary.

---

## 3. Caching Architecture

Caching is deployed at multiple layers to prevent database bottlenecking and decrease latency:

1. **Session Caching**: User session tokens map to stringified JSON profiles in Redis with a 24-hour Time-to-Live (TTL). When API services validate JWT requests, they query Redis rather than executing a SQL query on PostgreSQL.
2. **Hot Read Caching (Cache Aside)**: When fetching a user's bookmarks list, the system checks Redis (`bookmarks:user:{id}`) first. If missed:
   1. Fetch from MongoDB.
   2. Write back to Redis.
   3. Return data.
3. **Cache Eviction**: Uses Least Recently Used (LRU) policy. When Redis reaches its memory limits, it evicts old, inactive cache states. When a write/update occurs, the active key is explicitly deleted or updated to prevent stale data reading.

---

## 4. Handling System Failures and Outages

### Indexing Delays
When ingestion workers fail to process a bookmark event (e.g., target website blocks the scraper, network timeout, database lock), we avoid dropping the message or blocking the Kafka pipeline using a Retry Queue and Dead Letter Queue (DLQ) pattern.

```mermaid
graph TD
    K["Kafka Main Topic"] -->|1. Consume Event| W["Indexing Worker"]
    W -->|2. Scraper Fails| RC{"Retry Counter < 3?"}
    RC -->|Yes| RQ["Kafka Retry Topic <br> Delayed Consumer"]
    RQ -->|3. Re-inject after delay| W
    RC -->|No| DLQ["Kafka Dead Letter Topic"]
    DLQ -->|4. Store for Audit| DB[("MongoDB DLQ Archive")]
```

1. **Retry Loop**: An event that fails processing is published to a `bookmark-created-retry` topic with an incremented headers count. The retry consumer applies exponential backoff (retrying after 5m, 15m, 30m).
2. **Dead Letter Queue (DLQ)**: If the retry count exceeds 3, the message is routed to the `bookmark-created-dlq` topic. An operations worker or alerting script archives the failure payload in MongoDB for developer debugging. This prevents bad payloads (poison pills) from blocking the main partition consumers.

### Synchronization Conflicts
When multiple client devices modify the same folder structure simultaneously, synchronization conflicts occur.
* **Resolution**: BookmarkHub uses a **Last-Write-Wins (LWW)** metadata strategy at the database level. Each update payload includes a high-resolution UTC timestamp. Additionally, the Sync Service tracks user transaction counters (sequence versions) stored in Redis. If a client sends an update with an obsolete version counter, the Gateway prompts the client to pull changes first and merge conflicts locally before pushing updates.

### Recommendation Service Outages
If the ML Recommendation Engine experiences downtime or network partitions:
* **Graceful Degradation**: The API Gateway intercepts requests to `/recommendations` and, upon detecting a service timeout, falls back to a static cached feed stored in **Redis**, or serves a generic trending list calculated by the **Analytics Service** from Kafka log streams. Users see a functional discovery feed instead of an HTTP 500 error page.

---

## 5. Multi-Region Failover and Disaster Recovery

To survive complete region outages, BookmarkHub is designed for Multi-Region Active-Passive deployment.

```mermaid
graph TD
    subgraph active_region ["Primary Region - Active"]
        Route53["Route 53 Global DNS"] -->|Traffic| GW1["API Gateway"]
        GW1 --> App1["Services Layer"]
        App1 --> PG1[("PostgreSQL Primary")]
        App1 --> Mongo1[("MongoDB Cluster")]
    end

    subgraph passive_region ["Secondary Region - Standby"]
        GW2["API Gateway - Idle"]
        App2["Services Layer"]
        PG1 -.->|Cross-Region Replication| PG2[("PostgreSQL Replica")]
        Mongo1 -.->|Cross-Region Replication| Mongo2[("MongoDB Secondary")]
    end
    
    Route53 -.->|Heartbeat / Failover Routing| GW2
```

### High Availability (HA) and Disaster Recovery (DR) Strategy:
* **Global Routing**: AWS Route 53 routes incoming requests to the primary region using latency or geographical rules.
* **Data Replication**: Databases replicate transactions asynchronously across regions.
* **Failover Execution (Passive Promotion)**: If Route 53 health checks detect that the Primary Region is unresponsive for 60 seconds:
   1. DNS routes traffic to the Passive Region Gateway.
   2. The Passive PostgreSQL and MongoDB cluster instances are promoted to Primary.
   3. The Services Layer in the passive zone initializes connections, minimizing recovery time (RTO < 2 minutes, RPO < 15 seconds).

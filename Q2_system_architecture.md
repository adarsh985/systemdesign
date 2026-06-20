# Q2. System Architecture Design

This document details the high-level architecture of BookmarkHub. It illustrates how microservices, event streams, search indexes, real-time sync systems, and polyglot databases interact to manage high-throughput operations.

---

## 1. System Architecture Diagram

This diagram represents the flow of requests from client applications down through the secure gateway, into decoupled microservices, across the Kafka event stream, and into optimized polyglot databases.

```mermaid
graph TD
    subgraph client_layer ["Client Layer"]
        Web["Web Application"]
        Mobile["Mobile App"]
    end

    subgraph gateway_layer ["API Gateway Layer"]
        Gateway["API Gateway / Load Balancer"]
    end

    Web --> Gateway
    Mobile --> Gateway

    subgraph services_layer ["Microservices Layer"]
        Auth["Auth and User Service"]
        Sync["Device Sync Service"]
        Social["Social Graph Manager"]
        Ingest["Content Ingestion and Metadata Service"]
        SearchServ["Search Service"]
        RecServ["Recommendation Service"]
    end

    Gateway --> Auth
    Gateway --> Sync
    Gateway --> Social
    Gateway --> Ingest
    Gateway --> SearchServ
    Gateway --> RecServ

    subgraph event_layer ["Message Bus / Event Streaming"]
        Kafka[("Apache Kafka Event Bus")]
    end

    Ingest -->|Publish Bookmark Created| Kafka
    Sync -->|Publish State Change| Kafka

    subgraph workers_layer ["Async Workers / Pipelines"]
        IndexWorker["Indexing Pipeline"]
        RecEngine["ML Recommendation Engine"]
    end

    Kafka --> IndexWorker
    Kafka --> RecEngine

    subgraph storage_layer ["Polyglot Storage Layer"]
        PostgreSQL[("PostgreSQL <br> Users and Relations")]
        MongoDB[("MongoDB <br> Bookmark Metadata")]
        Neo4j[("Neo4j Graph DB <br> Social Network")]
        Elasticsearch[("Elasticsearch <br> Search and Index")]
        Redis[("Redis Cache <br> Sessions and Sync State")]
    end

    Auth --> PostgreSQL
    Social --> Neo4j
    Sync --> Redis
    IndexWorker --> Elasticsearch
    IndexWorker --> MongoDB
    RecEngine --> MongoDB
    RecEngine --> Redis
    SearchServ --> Elasticsearch
```

---

## 2. Component Design Justifications

For every component used in the architecture, we outline why it is needed, what problem it solves, and why it was chosen over design alternatives:

### API Gateway / Load Balancer
* **Why it is needed**: Serves as the single entry point for all client requests, shielding internal services from direct exposure.
* **What problem it solves**: Handles TLS termination, cross-origin resource sharing (CORS), rate limiting (to protect against DDoS), and initial JWT validation. Without it, every service must implement these checks.
* **Chosen vs Alternatives**: **Kong / Nginx** (C/Lua based, very high throughput) was chosen over *Spring Cloud Gateway* (heavier resource footprint, slower performance) and *Direct Access* (security risk, exposes service IPs).

### Auth & User Service
* **Why it is needed**: Manages credentials, sign-ups, profile data, and session generation.
* **What problem it solves**: Centralizes identity. Decouples login logic from core bookmarking logic.
* **Chosen vs Alternatives**: **Go/Node.js Custom Service + PostgreSQL** (Full control over authentication, hashing, and token schemas) was chosen over *Firebase Auth* (vendor lock-in, hard to scale) and *Auth0* (expensive at scale, introduces external round-trip network latency).

### Content Ingestion (Bookmark) Service
* **Why it is needed**: Orchestrates the write-path when users save bookmarks.
* **What problem it solves**: Accepts user inputs, checks URL formatting, and publishes a `Bookmark_Created` event to Kafka. This keeps user-facing write operations extremely fast (<100ms) by routing slow scraping and indexing tasks to background pipelines.
* **Chosen vs Alternatives**: **Node.js or Go** (Asynchronous non-blocking I/O) was chosen over *Python Django* (synchronous blocking thread model, lower ingestion throughput).

### Device Sync Service
* **Why it is needed**: Keeps active devices (extensions, apps, tabs) synchronized in real-time.
* **What problem it solves**: Prevents stale states. It consumes sync events and pushes modifications directly to active clients using **WebSockets**.
* **Chosen vs Alternatives**: **Go/Node.js WebSockets** (Bi-directional, persistent connection, low frame overhead) was chosen over *Short Polling* (causes massive database read overhead) and *Server-Sent Events (SSE)* (uni-directional only, making client-to-server coordinate flows harder).

### Search Service
* **Why it is needed**: Serves user search queries.
* **What problem it solves**: Provides fuzzy search, auto-completion, highlight matching, and ranking logic. Decouples heavy searches from primary transactional databases.
* **Chosen vs Alternatives**: **Go Service + Elasticsearch** (Distributed index, fast text matching) was chosen over *Database LIKE queries* (causes expensive database table scans, lacks text stemming).

### Recommendation Service
* **Why it is needed**: Serves personalized recommendations and discovery feeds.
* **What problem it solves**: Blends batch collaborative recommendations (from MongoDB) with dynamic session data (from Redis). Decouples feed loads from heavy ML calculation queries.
* **Chosen vs Alternatives**: **Python FastAPI** (Fast, native integrations with machine learning libraries) was chosen over *Node.js* (lacks raw data science library bindings for feed curation).

### Analytics Service
* **Why it is needed**: Tracks usage statistics, click metrics, and popular resource categories.
* **What problem it solves**: Aggregates event streams (like clicks and shares) without lockups on primary databases.
* **Chosen vs Alternatives**: **Apache Flink / Spark Streaming** (Real-time streaming aggregations) was chosen over *Batch SQL queries* (running heavy analytics operations on active PostgreSQL tables causes lockups and CPU spikes).

### Apache Kafka Event Bus
* **Why it is needed**: The event-driven backbone of the architecture.
* **What problem it solves**: Acts as a highly durable, partitioned queue that decouples synchronous HTTP requests from background processes. If downstream indexing workers crash, Kafka saves messages safely.
* **Chosen vs Alternatives**: **Apache Kafka** (Partition ordering guarantees, message log replayability) was chosen over *RabbitMQ* (lacks log replayability, messages are removed once consumed) and *AWS SQS* (vendor lock-in, lacks strict partition order control).

### Redis (Cache, Sessions & Sync State)
* **Why it is needed**: The database cache layer.
* **What problem it solves**: Caches sessions, stores rate limit counters, and manages active device lists to coordinate sync routing.
* **Chosen vs Alternatives**: **Redis** (In-memory, supports hashes, sets, and sorted sets) was chosen over *Memcached* (restricted to simple string key-values).

### Elasticsearch (Search & Index)
* **Why it is needed**: The full-text search index.
* **What problem it solves**: Stores inverted indexes of scraped bookmarks, yielding sub-100ms fuzzy match text searches.
* **Chosen vs Alternatives**: **Elasticsearch** (Scales horizontally, TF-IDF and BM25 search ranking built-in) was chosen over *PostgreSQL PG_Search* (relational databases bottleneck under high indexing load).

### MongoDB (Bookmark Metadata)
* **Why it is needed**: Primary store for bookmarks, folders, and crawled page metadata.
* **What problem it solves**: Scraped link metadata varies by site. MongoDB's document model handles diverse fields without database schema migrations.
* **Chosen vs Alternatives**: **MongoDB** (JSON document format, horizontal scaling via sharding) was chosen over *SQL JSONB fields* (harder to partition and scale writes horizontally).

### PostgreSQL (Users & Relations)
* **Why it is needed**: The transactional account database.
* **What problem it solves**: User logins, passwords, profiles, and billing details require strong schemas, relational constraints, and strict ACID compliance.
* **Chosen vs Alternatives**: **PostgreSQL** (Mature relational database, strong indexing, automated failover support) was chosen over *DynamoDB / NoSQL* (lacks native relational joins, harder to enforce multi-table ACID transactions).

### Neo4j (Social Network)
* **Why it is needed**: Manages follow networks, groups, and sharing circles.
* **What problem it solves**: Relational database joins degrade in performance as relationship depth increases. Neo4j traverses relationships in constant time using index-free adjacency.
* **Chosen vs Alternatives**: **Neo4j** (Native graph database, powerful Cypher query language) was chosen over *PostgreSQL self-referencing tables* (recursive JOIN queries cause severe performance degradation).

# Professor Cross Questions

This document prepares students for unexpected cross-examination by professors during system design and distributed systems viva presentations. It provides three levels of responses (Short, Best, and Advanced) for 30 complex scenarios.

---

### Q1: What happens if there is a network partition in your Redis cluster? Which side of the CAP theorem does it choose?
* **Short Answer**: It chooses Availability (AP) or Consistency (CP) depending on configuration, defaulting to AP where it serves stale data to clients.
* **Best Answer**: Redis Sentinel or Redis Cluster defaults to AP. In a network partition, the partition containing the master remains available for writes, while the isolated partition continues serving stale reads.
* **Advanced Answer**: Under a split-brain scenario, if `min-replicas-to-write` is not configured, both partitions may accept writes, leading to split-brain data loss. We configure `min-replicas-to-write 1` and `min-replicas-max-lag 10` to make the cluster fail-silent in the isolated zone, choosing CP.

### Q2: Why did you use Kafka instead of RabbitMQ?
* **Short Answer**: Kafka is a log-based broker that supports message durability and partitioning, whereas RabbitMQ is a transient queue system.
* **Best Answer**: Kafka stores events durably on disk, allowing messages to be replayed. It scales horizontally via partitions, which fits our indexing and ML workers.
* **Advanced Answer**: RabbitMQ removes messages once consumed, which doesn't support our multi-consumer pattern (Index Worker and Sync Service both consume the same event). Kafka’s log model allows multiple independent consumer groups to read from the same topic at their own offset speeds.

### Q3: What is the "Poison Pill" problem in your Kafka consumer, and how do you handle it?
* **Short Answer**: A corrupt event that repeatedly crashes the consumer. We solve it by routing it to a Dead Letter Queue (DLQ).
* **Best Answer**: If a consumer cannot parse an event, it will crash and retry, blocking the partition offset. We catch deserialization exceptions and route the corrupt payload to a DLQ.
* **Advanced Answer**: We write a custom Kafka deserializer wrapper. If parsing fails, the deserializer returns a marked error payload instead of throwing an exception. The consumer detects the error flag, publishes the raw payload to the DLQ topic, commits the offset, and continues processing the stream.

### Q4: If MongoDB is document-based, how do you handle relationships between Bookmarks and Collections?
* **Short Answer**: By embedding collection details or storing reference IDs (`ObjectId`) inside the bookmark document.
* **Best Answer**: We use manual reference pointers by saving the `collection_id` as an `ObjectId` inside the bookmark document, keeping the collections decoupled.
* **Advanced Answer**: We evaluate the write/read ratio. Since bookmark metadata changes frequently but collection folder moves are rare, referencing `collection_id` prevents document growth. We avoid MongoDB DBRefs and perform application-level joins or lookup aggregations (`$lookup`).

### Q5: How do you handle "Hotspots" in your PostgreSQL database?
* **Short Answer**: By caching hot query results in Redis and scaling read replicas.
* **Best Answer**: We cache hot data like user profiles in Redis. We split database traffic: writes go to the primary node, and reads are load-balanced across standby replicas.
* **Advanced Answer**: For highly active tables, we implement index optimization and connection pooling with PgBouncer. We isolate index scans by moving historical analytics data out of the main transactional database into partitioned tables or cold storage.

### Q6: What if two devices write to the same bookmark simultaneously? How does MongoDB resolve this write conflict?
* **Short Answer**: MongoDB uses document-level locks and optimistic concurrency controls to resolve conflicts.
* **Best Answer**: MongoDB applies pessimistic document-level locks (WiredTiger engine). We also enforce application-level version fields (`__v`) to check for stale updates.
* **Advanced Answer**: We implement optimistic concurrency control (OCC). Every write includes the document's version number. The update query matches on `_id` and `version`. If the version has changed, the write fails, prompting the application to reload the document and retry the write.

### Q7: If your database replicates asynchronously, what happens if the Primary PostgreSQL node crashes before replication completes?
* **Short Answer**: Some recently committed writes will be lost, resulting in replication lag data loss.
* **Best Answer**: Asynchronous replication introduces a recovery point objective (RPO) of a few seconds. If the primary crashes, standby replicas are promoted, resulting in minimal data loss.
* **Advanced Answer**: To prevent this loss, we configure synchronous replication for critical tables (like Auth/Billing), where a transaction is only committed after the replica confirms receipt. For the bookmark document store, we rely on Kafka's durability to replay missed ingestion logs.

### Q8: Why is Elasticsearch not suitable as a primary transactional database?
* **Short Answer**: It lacks ACID transactions, does not support immediate consistency, and has high write overhead.
* **Best Answer**: Elasticsearch is optimized for reads and complex text query evaluation. It relies on a "near real-time" index update cycle, making it unsuitable for transactional operations.
* **Advanced Answer**: Elasticsearch does not support transaction rollback or multi-document ACID transactions. Writing directly to Elasticsearch under heavy loads causes segment merging delays and high garbage collection pauses, which degrades throughput. We use it strictly as a read-only index search mirror.

### Q9: How do you handle schema changes in MongoDB without downtime?
* **Short Answer**: By handling different schema versions directly within the application logic.
* **Best Answer**: We write our application schema layer (e.g., Mongoose models) to support multiple metadata structures, migrating old records lazily as they are read or written.
* **Advanced Answer**: We apply a schema migration pattern. Old documents are kept as-is. The application code handles missing fields by using default values. For breaking schema changes, a background worker script updates document schemas in batches using `$set` operations without locking the database.

### Q10: How do you secure JWT tokens against XSS (Cross-Site Scripting) and CSRF (Cross-Site Request Forgery) attacks?
* **Short Answer**: By storing the JWT token in an `HttpOnly` and `Secure` cookie.
* **Best Answer**: We store JWT access tokens in memory and refresh tokens in `HttpOnly`, `Secure`, and `SameSite=Strict` cookies to block XSS and CSRF access.
* **Advanced Answer**: We implement double-submit cookies or custom headers. The JWT is split: the signature is kept in an `HttpOnly` cookie, while the header and payload are stored in session storage. The frontend javascript combines them for API requests, mitigating both CSRF and XSS threats.

### Q11: In Neo4j, what happens if the follower graph grows too large to fit in memory?
* **Short Answer**: Query performance drops as Neo4j begins swapping page caches to disk.
* **Best Answer**: Neo4j depends on caching graph records in memory. If the active working set exceeds RAM, disk swapping degrades query execution speed.
* **Advanced Answer**: We configure Neo4j shard groups (Neo4j Fabric) to split sub-graphs by region or user category. We also prune inactive follow relations and store cold relationship records in PostgreSQL.

### Q12: Why did you choose WebSocket over Server-Sent Events (SSE) for device synchronization?
* **Short Answer**: WebSockets support bi-directional communication, whereas SSE is strictly uni-directional.
* **Best Answer**: WebSockets allow bidirectional communication over a single TCP connection, enabling client-to-server updates and instant server-to-client pushes.
* **Advanced Answer**: While SSE works well for feeds, BookmarkHub requires two-way state exchanges. When a client goes online, it sends sync bookmarks state queries to the service and receives push updates over the same persistent connection, avoiding connection overhead.

### Q13: If Kafka partitions are out of order, how do you guarantee bookmark order creation?
* **Short Answer**: By using `user_id` as the message key, ensuring all events for a user land in the same ordered partition.
* **Best Answer**: Kafka guarantees order within a partition. By keying messages with `user_id`, we guarantee that all events for a user are routed to the same partition and processed in order.
* **Advanced Answer**: We set `max.in.flight.requests.per.connection=1` on the producer to prevent out-of-order writes during network retries. We also include a monotonic logical timestamp in the metadata payload to resolve ordering issues at the consumer level.

### Q14: How does Redis handle key eviction under memory pressure?
* **Short Answer**: It evicts keys based on the configured policy, typically Least Recently Used (LRU).
* **Best Answer**: Redis uses policies like `allkeys-lru` or `volatile-lru` to evict keys. When memory is full, it removes inactive keys to make room for new data.
* **Advanced Answer**: We configure `maxmemory-policy allkeys-lru` for our session cache. For critical keys (like rate limit counts), we set them as persistent or store them in a separate Redis instance configured with `noeviction` to prevent system failures during memory pressure.

### Q15: How do you prevent split-brain in your ZooKeeper/Kafka coordinator cluster?
* **Short Answer**: By using an odd number of nodes and requiring a majority quorum for all decisions.
* **Best Answer**: We use an odd number of ZooKeeper instances (minimum 3) to prevent split-brain. A leader partition must secure a majority vote ($N/2 + 1$) to operate.
* **Advanced Answer**: With 3 nodes, a partition needs at least 2 active nodes to form a quorum. If a network split occurs, only one partition can form a majority, preventing split-brain conflicts.

### Q16: What is the recovery point objective (RPO) of BookmarkHub, and how is it maintained?
* **Short Answer**: It is 15 seconds, maintained by asynchronous replication across cloud regions.
* **Best Answer**: RPO is the maximum acceptable data loss during a recovery event. We maintain an RPO of 15 seconds through continuous database replication.
* **Advanced Answer**: We monitor replication lag in our PostgreSQL and MongoDB clusters. If replication lag exceeds 15 seconds, our monitoring system triggers alerts to adjust write limits and prevent data loss during failover.

### Q17: What is the difference between latency and throughput, and how do you optimize both?
* **Short Answer**: Latency is request execution speed; throughput is total requests handled per second.
* **Best Answer**: We optimize latency using Redis caches and indexes. We optimize throughput by using Kafka queue buffers and scaling stateless microservices horizontally.
* **Advanced Answer**: We optimize ingestion latency by returning `202 Accepted` immediately after writing to Kafka. We optimize throughput by batching Kafka writes and using connection pooling at the database layer.

### Q18: Why is rate-limiting configured at the API Gateway instead of inside individual microservices?
* **Short Answer**: To stop malicious traffic at the edge before it consumes backend service resources.
* **Best Answer**: Rate-limiting at the gateway isolates microservices from API abuse, protecting internal systems from resource exhaustion.
* **Advanced Answer**: Enforcing rate limits at the gateway prevents bad requests from consuming thread pools in our services. We use a shared Redis cluster for rate limiting across multiple gateway instances.

### Q19: How do you resolve database deadlocks in PostgreSQL?
* **Short Answer**: By keeping transaction scopes small and accessing tables in a consistent order.
* **Best Answer**: PostgreSQL detects deadlocks and rolls back one of the transactions. We prevent deadlocks by ensuring operations update rows in the same order.
* **Advanced Answer**: We set short transaction timeout limits (`lock_timeout`) and use optimistic locking where possible. We also audit SQL logs to detect and resolve nested lock contentions.

### Q20: What is the difference between a SQL and NoSQL database, and when do you use each?
* **Short Answer**: SQL databases are relational and ACID-compliant; NoSQL databases scale horizontally and handle dynamic schemas.
* **Best Answer**: We use PostgreSQL (SQL) for user profiles and billing where data consistency is critical. We use MongoDB (NoSQL) for bookmarks where schema requirements vary.
* **Advanced Answer**: SQL enforces schemas on write, making it ideal for relational integrity. NoSQL databases handle dynamic schemas and scale horizontally, making them ideal for high-volume bookmark storage.

### Q21: What is a cache miss, and how does Cache Aside handle it?
* **Short Answer**: A cache miss occurs when queried data is not in the cache. The application fetches it from the database and writes it back to the cache.
* **Best Answer**: In the Cache Aside pattern, the application checks the cache first. If a miss occurs, it queries the database, updates the cache, and returns the data.
* **Advanced Answer**: We apply a mutex lock during a cache miss to prevent database overload (cache stampede). This ensures only one process queries the database to update the cache.

### Q22: How do you handle pagination when querying millions of bookmarks in MongoDB?
* **Short Answer**: By using cursor-based pagination instead of offset pagination.
* **Best Answer**: Offset pagination (`skip().limit()`) scans all skipped records, degrading performance. Cursor-based pagination uses range queries on indexed fields (like `_id`) to retrieve the next batch.
* **Advanced Answer**: We query on a sorting field: `db.bookmarks.find({_id: {$gt: last_id}}).sort({_id: 1}).limit(20)`. Since `_id` is indexed, lookups run in constant time regardless of page depth.

### Q23: Why do we use connection pooling for PostgreSQL?
* **Short Answer**: To reuse database connections, avoiding the CPU overhead of creating new connections for every query.
* **Best Answer**: PostgreSQL uses a process-per-connection model. Creating connections is expensive; pools keep connections active for reuse.
* **Advanced Answer**: We use PgBouncer in transaction pooling mode. This allows thousands of microservice clients to share a small pool of database connections, optimizing resource usage.

### Q24: How does Elasticsearch score document relevance?
* **Short Answer**: It uses TF-IDF or BM25 relevance scoring algorithms.
* **Best Answer**: Elasticsearch ranks search results using BM25, scoring documents based on term frequency and inverse document frequency.
* **Advanced Answer**: Term Frequency (TF) measures how often a word appears in a document. Document Frequency (DF) checks how common the word is across the index. BM25 optimizes this by preventing term saturation in long documents.

### Q25: How do you handle schema changes in a relational database like PostgreSQL without downtime?
* **Short Answer**: By running migrations in separate, non-blocking steps.
* **Best Answer**: We avoid locks by split-applying schema updates (e.g., adding a column first, then populating data, and finally applying constraints).
* **Advanced Answer**: We use migration DDL operations with short lock timeouts. We add columns as nullable first, run background updates, and validate constraints in separate, non-blocking steps.

### Q26: Explain the difference between synchronous and asynchronous tasks in our system.
* **Short Answer**: Synchronous tasks block execution until complete; asynchronous tasks run in the background.
* **Best Answer**: Bookmark creation is asynchronous (publishing to Kafka and returning immediately). Auth checks are synchronous to ensure immediate validation.
* **Advanced Answer**: We decouple slow processes (metadata extraction, recommendation calculations) into asynchronous worker tasks, keeping user-facing endpoints responsive.

### Q27: What is the CAP Theorem, and how does your architecture map to it?
* **Short Answer**: A distributed system can guarantee at most two of: Consistency, Availability, and Partition Tolerance.
* **Best Answer**: Our system is partition-tolerant (P). PostgreSQL chooses Consistency (CP) for profile data, while Kafka and MongoDB choose Availability (AP) for ingestion tasks.
* **Advanced Answer**: CAP choices are made per component. PostgreSQL uses synchronous write configurations to ensure consistency (CP), while Redis and MongoDB configurations prioritize availability (AP) under partition scenarios.

### Q28: How does the system handle massive spikes in write traffic?
* **Short Answer**: Kafka queues incoming write requests, protecting backend databases from overload.
* **Best Answer**: Kafka acts as a buffer, queueing write requests so indexing workers can process them at a stable rate.
* **Advanced Answer**: This cushioning prevents database connection starvation. If traffic surges, messages queue in Kafka while workers pull data at maximum safe capacity.

### Q29: What is the recovery time objective (RTO), and how do you optimize it?
* **Short Answer**: RTO is the target recovery time after an outage. We optimize it using automated failover configurations.
* **Best Answer**: RTO is the maximum acceptable delay before service recovery. We minimize it using automated route switches to active regions.
* **Advanced Answer**: We configure DNS health checks to trigger failovers within 60 seconds of outage detection, promoting passive standby databases to active status.

### Q30: How do you test the reliability of your distributed architecture?
* **Short Answer**: By using chaos engineering tests to simulate network partitions and server failures.
* **Best Answer**: We run chaos engineering tools to randomly terminate service instances and verify that the system remains online.
* **Advanced Answer**: We simulate network partitions and server failures to confirm that automated failover, database replica promotion, and Kafka partition recovery function correctly under stress.

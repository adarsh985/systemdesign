# Presentation Script

This slide-by-slide presentation script is designed for a 10-minute viva defense before an academic examination committee.

---

### Slide 1: Title and Introduction (Minute 0:00 - 1:00)
* **Visual**: Project Title ("BookmarkHub: A Scalable Polyglot Social Bookmarking Platform"), Student Name, Roll Number, and B.Tech Case Study labels.
* **Spoken Script**:
  > "Respected members of the panel, good morning. Today, I am presenting my system design case study for **BookmarkHub**—a cloud-based, highly scalable social bookmarking platform designed to allow users to save, organize, search, share, and discover web resources.
  > 
  > BookmarkHub is built to handle millions of daily active users, real-time cross-device synchronization, and personalized recommendations. In this presentation, I will walk you through the core requirements, our microservices architecture, our polyglot database design, and our strategies for high availability and fault tolerance."

---

### Slide 2: Problem Statement and Requirements (Minute 1:00 - 2:00)
* **Visual**: Key requirements bullet points: Functional (Auth, Bookmark Ingestion, Metadata scraping, Graph-based follow, Search, Sync) and Non-Functional (SLA targets: <100ms writes, 99.99% availability, eventual consistency).
* **Spoken Script**:
  > "Let's first define the challenge. A social bookmarking system faces unique workloads. Ingestion must be fast and responsive, web metadata must be parsed in the background, and users must be able to search their bookmarks instantly.
  > 
  > To address these requirements, we established functional features: OAuth authentication, asynchronous link crawling, and WebSocket synchronization.
  > 
  > Our non-functional targets include a response time of under 100ms for writes, 99.99% system availability, and secure rate limiting to protect our API endpoints."

---

### Slide 3: High-Level System Architecture (Minute 2:00 - 3:30)
* **Visual**: System Architecture Diagram (API Gateway, decoupled Microservices, Kafka Broker, Index/ML Workers, Polyglot Databases).
* **Spoken Script**:
  > "To satisfy these constraints, we designed a decentralized microservices architecture. Client apps access the system through an **API Gateway**, which handles TLS termination, routing, and rate limiting.
  > 
  > Behind the gateway, we decouple services by their business domain: Auth, Sync, Social Graph, Content Ingestion, Search, and Recommendations.
  > 
  > The core architecture choice is our event-driven backbone built on **Apache Kafka**. By routing write events through Kafka, we decouple user-facing HTTP request actions from slow asynchronous tasks like web scraping, search indexing, and machine learning updates."

---

### Slide 4: Bookmark Ingestion and Synchronization Workflow (Minute 3:30 - 5:00)
* **Visual**: Sequence Diagram representing user bookmarking sequence, worker scraping, database updating, and WebSocket pushes.
* **Spoken Script**:
  > "Let’s look at the lifecycle of a bookmark request. When a user saves a link, the client sends a `POST` request to the API Gateway, which forwards it to the Ingest Service. Instead of waiting for page scraping to complete, the Ingest Service publishes a `Bookmark_Created` event to Kafka and returns a `202 Accepted` response.
  > 
  > In the background, our Indexing Worker consumes this event, scrapes OpenGraph metadata, and updates MongoDB and Elasticsearch.
  > 
  > Simultaneously, our Sync Service consumes the event and sends a WebSocket notification to the user's other active devices, synchronizing state in real-time."

---

### Slide 5: Polyglot Database Design (Minute 5:00 - 6:30)
* **Visual**: Diagram mapping Data Types to Database Engines (PostgreSQL, MongoDB, Neo4j, Redis, Elasticsearch).
* **Spoken Script**:
  > "A key highlight of this architecture is our **Polyglot Persistence** strategy. We match individual data types to the database engine best suited for their storage and query requirements:
  > 
  > We use **PostgreSQL** for user account details and credentials due to its strict schema and ACID compliance. We store bookmark documents in **MongoDB** because scraped web page metadata requires a flexible JSON document structure.
  > 
  > We use **Neo4j** to manage user follow relationships, enabling relationship traversals without complex SQL joins. **Redis** caches session tokens and synchronization state in-memory, while **Elasticsearch** handles full-text search indexing."

---

### Slide 6: Python System Implementations (Minute 6:30 - 8:00)
* **Visual**: Core Python classes: Jaccard Similarity Recommendation, Inverted Index search matching, and Time-Decay trending formulas.
* **Spoken Script**:
  > "To validate these concepts, I simulated our core features in Python. 
  > 
  > Our recommendation engine uses the Jaccard index to calculate similarity between user interests and bookmark tags.
  > 
  > Our search engine uses an inverted index structure, tokenizing query inputs to retrieve matching documents.
  > 
  > Finally, our trending system calculates popularity decay using the Hacker News formula, ensuring fresh content floats to the top of trending feeds."

---

### Slide 7: Scalability and Fault Tolerance (Minute 8:00 - 9:00)
* **Visual**: Scaling configurations, database replicas, Kafka retry loops, and multi-region failover.
* **Spoken Script**:
  > "To ensure scalability, we run stateless microservice instances behind load balancers. MongoDB is partitioned horizontally by `user_id` to distribute write traffic, and PostgreSQL uses primary-secondary replication to scale reads.
  > 
  > We handle processing failures using Kafka retry topics and Dead Letter Queues, preventing corrupt messages from blocking our pipelines.
  > 
  > For disaster recovery, we implement an active-passive multi-region configuration with DNS failovers, keeping recovery times under two minutes during regional outages."

---

### Slide 8: Conclusion and Future Scope (Minute 9:00 - 10:00)
* **Visual**: Project Abstract, Conclusion, Future Scope (Vector DBs, edge pre-fetching), and standard IEEE references.
* **Spoken Script**:
  > "In conclusion, BookmarkHub demonstrates how polyglot persistence and event-driven architectures solve the challenges of high-concurrency writes, search indexing, and real-time syncing.
  > 
  > For future work, we plan to implement vector databases for semantic search and use edge computing to pre-fetch bookmark content, further improving performance.
  > 
  > Thank you for your time. I am open to any questions you may have."

# Q1. Requirements Analysis

This document provides a detailed breakdown of the Functional and Non-Functional Requirements for the BookmarkHub platform, followed by an analysis of why search efficiency, personalization, and scalability are critical for BookmarkHub's operational success.

---

## 1. Functional Requirements (FR)

Functional requirements define the core behaviors, operations, and services the BookmarkHub platform must provide to its end users.

| Req ID | Feature Area | Description | Actor / Trigger | Target System Component |
| :--- | :--- | :--- | :--- | :--- |
| **FR-01** | User Authentication | Users must be able to sign up, log in, and manage their profile securely via OAuth2 / JWT. | User App | Auth & User Service |
| **FR-02** | Create Bookmark | Users can input a URL, specify a title, description, folder, and tags to create a bookmark. | User App / browser extension | Content Ingestion Service |
| **FR-03** | Auto-Metadata Scraping | Upon saving a bookmark, the system must parse the target page to extract OpenGraph/HTML metadata (meta title, description, image). | System (Async Event) | Indexing Worker |
| **FR-04** | Search Bookmarks | Users must be able to perform full-text fuzzy searches on their bookmarked titles, URLs, tags, and page metadata. | User App | Search Service |
| **FR-05** | Social Graph (Follow) | Users can follow other users, see their public collections, and share bookmarks. | User App | Social Graph Manager |
| **FR-06** | Real-time Sync | Changes (adds, updates, deletes) on one device must instantly synchronize across all other active devices for that user. | System | Device Sync Service |
| **FR-07** | Personal Feed | Users must receive a personalized recommendation feed of bookmarks based on interest tags and follower activity. | User App | Recommendation Service |
| **FR-08** | Collections Management | Users must be able to create, rename, delete, and nest folders/collections to organize saved links. | User App | Content Ingestion Service |

---

## 2. Non-Functional Requirements (NFR)

Non-functional requirements describe the operational constraints, performance limits, SLAs, and quality attributes the system must satisfy.

| Req ID | Quality Attribute | Technical Target / Metric | Measurement Basis | Reference / Industry Standard |
| :--- | :--- | :--- | :--- | :--- |
| **NFR-01** | Ingestion Latency | 99th percentile response time for `POST /bookmarks` < 100ms. | HTTP response timing at Gateway. | **Pocket** (asynchronous write queue model). |
| **NFR-02** | Sync Latency | Real-time WebSocket propagation time to other active devices < 500ms. | Time from Kafka event publish to WebSocket delivery. | **Slack/Discord** event propagation models. |
| **NFR-03** | Search Latency | Full-text query execution time < 150ms. | Elasticsearch query telemetry. | **LinkedIn** search indexing speeds. |
| **NFR-04** | Scalability | System must scale horizontally to support 10 Million Daily Active Users (DAU) and 100M total bookmarks. | Load testing simulated peak traffic of 15,000 write QPS. | **Pinterest** (handling billions of pins). |
| **NFR-05** | Availability | High availability target of **99.99%** (four nines). | Annual downtime < 52.6 minutes. | **Netflix** active-active multi-region design. |
| **NFR-06** | Security | End-to-end transport security (TLS 1.3), hashed passwords (bcrypt), and rate limiting. | Penetration testing and OWASP vulnerability score of zero. | **Instagram / Meta** security standards. |
| **NFR-07** | Data Durability | Zero data loss for finalized metadata transactions; database write-ahead logs synced. | Replication lag < 1 second. | **Reddit** relational user database reliability. |

---

## 3. Core Operational Characteristics

### Importance of Search Efficiency
In a social bookmarking system, search is the primary mechanism for resource retrieval. Traditional SQL relational databases (`LIKE %query%`) trigger costly sequential table scans, degrading performance as row count scales. 
* **Importance for BookmarkHub**: As users accumulate thousands of bookmarks over years, a lack of search efficiency turns the platform into a "data graveyard." If search queries take several seconds or return inaccurate matches, user satisfaction falls, causing churn. 
* **Implementation Mechanism**: We achieve Search Efficiency by decoupling search queries from the primary transactional database using **Elasticsearch**. Elasticsearch builds an inverted index—a mapping of terms to the documents containing them. Text is tokenized, normalized, and stemmed to support fast, highly relevant fuzzy match querying in $\mathcal{O}(1)$ or $\mathcal{O}(\log N)$ time.
* **Real-World Reference**: **LinkedIn** uses an inverted search index to query profiles, posts, and job vacancies instantly across hundreds of millions of entities.

### Importance of Personalization
A platform containing millions of bookmarks requires discovery features to keep users active. Simply showing a chronological list of general bookmarks causes users to drop off due to information overload.
* **Importance for BookmarkHub**: Personalization ensures that when a user logs in, they are immediately shown a feed of bookmarks, folders, and resources relevant to their explicit interests (tag selection) and implicit interests (follows, clicks, likes).
* **Implementation Mechanism**: Personalization is implemented via a hybrid recommendation engine. Collaborative filtering (analyzing overlap in bookmark tags between similar users) runs asynchronously in the **ML Recommendation Engine**, producing recommendation tables. Real-time relevance adjusts recommendation lists using the user's active session state in **Redis**, updating results in under 50ms.
* **Real-World Reference**: **Pinterest** employs personalized boards ("Related Pins") matching collaborative user behavior and image/text embeddings to maintain user engagement.

### Importance of Scalability
A system designed for millions of users must scale horizontally rather than vertically. Upgrading single servers (Vertical Scaling) reaches hard CPU and RAM limits and creates single points of failure.
* **Importance for BookmarkHub**: The write-load on the platform fluctuates heavily, especially during peak internet usage hours or major news events (ingestion spikes). The read-load (search, feed loading) is also asymmetrical, typically exhibiting a 10:1 Read-to-Write ratio.
* **Implementation Mechanism**: We achieve scalability by designing **stateless microservices**. Services do not store session state locally; instead, session tokens (JWT) are verified via the **Auth Service** against a distributed **Redis Cache**. This permits the API Gateway to route traffic to any available instance of a microservice behind a Round-Robin load balancer. Furthermore, the storage layer is sharded horizontally (by `user_id`), allowing data distribution across independent database nodes.
* **Real-World Reference**: **Reddit** horizontally scales its document store and caching clusters to manage billions of page views, comments, and posts monthly.

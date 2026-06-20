# Q3. Bookmarking and Recommendation Workflow

This document details the operational workflows of BookmarkHub. It explains how resources are saved, organized, shared, recommended, and synchronized across devices in real-time.

---

## 1. Resource Ingestion Workflow (Saving Bookmarks)

The bookmark write-path is engineered to be asynchronous. This ensures that slow metadata parsing and external website latency do not impact the responsiveness of the client application.

```
[User Device A]
       │  1. HTTP POST /bookmarks
       ▼
[API Gateway]
       │  2. Route and Rate Limit Check
       ▼
[Ingestion Service] ── 3. Write Placeholder ──► [MongoDB]
       │
       ├── 4. Publish Event "Bookmark_Created" ──► [Apache Kafka]
       │
       ▼  5. HTTP 202 Accepted (Async Processing)
[User Device A]
```

### Steps:
1. **Initiation**: The user saves a link (via the Web application, Mobile App, or browser extension). The client fires an HTTP `POST` request containing the `url`, `title` (optional), and user-assigned `tags` to the API Gateway.
2. **Gateway Processing**: The Gateway validates the user's JWT session, runs rate-limiting checks (using Token Bucket via Redis), and forwards the request to the *Content Ingestion Service*.
3. **Placeholder Write**: The Ingestion Service generates a unique ID, writes a minimal bookmark document to MongoDB (storing the raw URL, user ID, and timestamp), and publishes a `Bookmark_Created` event containing the bookmark ID and URL to the Apache Kafka broker.
4. **Immediate Response**: The service immediately returns an `HTTP 202 Accepted` status code to the client application. The user sees a "Saved" confirmation immediately, with no page loading delays.
5. **Downstream Execution**: An *Indexing Worker* consumes the `Bookmark_Created` event, scrapes the URL to extract OpenGraph metadata (image, summary, title), updates the MongoDB document, and indexes the text in Elasticsearch for search retrieval.

---

## 2. Organization and Folder Structures

Bookmarks are organized into hierarchical folders (Collections) managed by document reference pointers.

* **Database Schema**: Collections are stored in MongoDB. Each collection document contains a `parent_id` field pointing to another collection, forming a parent-child tree structure.
* **Write Operations**: Creating, moving, or renaming folders translates to local updates in the `collections` document.
* **Recursive Actions**: If a user deletes a collection folder, the *Content Ingestion Service* publishes a `Collection_Deleted` event to Kafka. Downstream workers process the recursion, updating all bookmarks contained in that folder and nested sub-folders to have `collection_id: null` or removing them based on user selection.

---

## 3. Social Sharing and Social Graph Management

BookmarkHub allows users to share bookmarks and follow other users to discover content.

* **Relationships**: Follow networks are managed by the **Social Graph Manager** using the **Neo4j** database. When User A follows User B, a `:FOLLOWS` relationship is created.
* **Shared Boards**: Users can mark collections as public. When a collection is marked public, its `is_public` attribute in MongoDB is updated to `true`.
* **Discovery Queries**: When User A loads their discovery page, the *Recommendation Service* queries Neo4j to find the list of users User A follows. It then queries MongoDB to retrieve public collections and recent bookmarks from those users.

---

## 4. Feed and Recommendations Generation

Personalization is designed as a hybrid system that separates heavy calculations from the real-time request path.

```
[System User Logs]
       │
       ▼ (Daily Batch Logs)
[ML Recommendation Engine] ── Calculate Jaccard/Collaborative Feeds ──► [MongoDB]
                                                                            │
                                                                            ▼
[User App] ── GET /recommendations ──► [Rec Service] ── Read Feed ───► [MongoDB]
                                          │
                                     Check Cache
                                          ▼
                                      [Redis]
```

### Steps:
1. **Batch Calculation**: The **ML Recommendation Engine** runs batch jobs (daily or hourly) analyzing user interactions and tag overlaps. Using collaborative filtering and Jaccard similarity metrics, it creates customized recommendation records for active users and writes them to the `recommendation_history` collection in MongoDB.
2. **Query Phase**: When a user accesses their dashboard, their client calls `GET /recommendations`. The *Recommendation Service* intercept queries MongoDB to pull this pre-calculated list of bookmark recommendations.
3. **Dynamic Filtering**: The service checks the user's active session cache in Redis for real-time interactions (e.g., if the user just clicked "Hide this post" or added a new interest tag). It filters the recommendation list and returns the tailored recommendations to the client in under 50ms.

---

## 5. Multi-Device Real-time Synchronization

State synchronization ensures that when a change occurs on one device, all other active devices for that user update instantly.

```
[Kafka Event Bus]
       │  1. Event "Bookmark_Created"
       ▼
[Device Sync Service] ── 2. Query Active Devices ──► [Redis Cache]
       │                                                 │
       │                                            (Gets Socket IDs)
       ▼  3. WebSocket Push Notification
[User App (Device B)]
```

### Steps:
1. **Ingestion Trigger**: A bookmark is saved or modified on Device A. The transaction publishes a synchronization event to the Apache Kafka event stream.
2. **Sync Consumption**: The **Device Sync Service** consumes the event from Kafka. It queries the user's active connection list in **Redis** (`sync:user_devices:{user_id}`) to retrieve the WebSocket connection IDs for the user's other active devices (e.g., Device B).
3. **WebSocket Push**: The Sync Service pushes a low-overhead WebSocket frame containing the event details (e.g., `{ "action": "create", "bookmark_id": "..." }`) to those active connections.
4. **Local Update**: Device B receives the frame, triggers a background fetch to get the data delta, and updates the local user interface without requiring a full page refresh.

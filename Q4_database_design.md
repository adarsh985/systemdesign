# Q4. Database Design

This document details the database schemas and data models for BookmarkHub. The architecture utilizes a **Polyglot Persistence** strategy, matching individual data requirements to the appropriate storage engine.

---

## 1. PostgreSQL (Users & Relations Datastore)

### Table: `users`
* **Purpose**: Stores core user credentials, configuration, and account state.
* **Fields & Types**:
  * `id`: `UUID` (Primary Key)
  * `email`: `VARCHAR(255)` (Unique, Indexed)
  * `password_hash`: `CHAR(60)` (Bcrypt)
  * `username`: `VARCHAR(50)` (Unique, Indexed)
  * `created_at`: `TIMESTAMP WITH TIME ZONE`
  * `is_active`: `BOOLEAN`
  * `tier`: `VARCHAR(20)` (e.g., 'free', 'premium')

* **Sample Record**:
```sql
INSERT INTO users (id, email, password_hash, username, created_at, is_active, tier)
VALUES (
  'a3b1c5d7-0123-4567-89ab-cdef01234567',
  'john.doe@example.com',
  '$2b$12$R9h/cIPz0gi.UR3fHwVpbuR29fBfS8W5L/W8h5d.K2t6l2f3bBq5e',
  'johndoe',
  '2026-06-19 20:47:16+05:30',
  TRUE,
  'premium'
);
```

---

## 2. MongoDB (Bookmark & Content Datastore)

### Collection: `bookmarks`
* **Purpose**: Stores bookmarks, extracted metadata, tags, and ownership details.
* **Relationships**: Referenced by `user_id` (User UUID from PostgreSQL) and `collection_id`.
* **Fields & Types**:
  * `_id`: `ObjectId` (Primary Key)
  * `url`: `String` (Indexed)
  * `title`: `String`
  * `description`: `String`
  * `user_id`: `String` (UUID mapping to PostgreSQL Users)
  * `collection_id`: `ObjectId` (Nullable)
  * `tags`: `Array[String]` (Indexed)
  * `metadata`: `Document` (Nested OpenGraph attributes)
    * `og_title`: `String`
    * `og_description`: `String`
    * `og_image_url`: `String`
    * `author`: `String`
  * `created_at`: `Date`
  * `updated_at`: `Date`

* **Sample Record**:
```json
{
  "_id": {"$oid": "60b8d5c4f1d2e3456789abcd"},
  "url": "https://deepmind.google/technologies/gemini/",
  "title": "Gemini Models - Google DeepMind",
  "description": "Discover Gemini, our next-generation AI model family.",
  "user_id": "a3b1c5d7-0123-4567-89ab-cdef01234567",
  "collection_id": {"$oid": "60b8d5d4f1d2e3456789abce"},
  "tags": ["ai", "machine-learning", "google"],
  "metadata": {
    "og_title": "Gemini AI Core Technologies",
    "og_description": "Exploring multimodality in Google DeepMind's flagship model.",
    "og_image_url": "https://deepmind.google/gemini-og.jpg",
    "author": "Google DeepMind Team"
  },
  "created_at": {"$date": "2026-06-19T15:17:16.000Z"},
  "updated_at": {"$date": "2026-06-19T15:17:16.000Z"}
}
```

### Collection: `collections`
* **Purpose**: Organizes folder directories for grouping bookmarks.
* **Relationships**: Relates to `users.id` (creator) and contains parent-child reference pointers.
* **Fields & Types**:
  * `_id`: `ObjectId` (Primary Key)
  * `name`: `String`
  * `user_id`: `String` (UUID)
  * `parent_id`: `ObjectId` (Nullable, self-reference for nested folders)
  * `is_public`: `BOOLEAN`
  * `created_at`: `Date`

* **Sample Record**:
```json
{
  "_id": {"$oid": "60b8d5d4f1d2e3456789abce"},
  "name": "Artificial Intelligence Research",
  "user_id": "a3b1c5d7-0123-4567-89ab-cdef01234567",
  "parent_id": null,
  "is_public": true,
  "created_at": {"$date": "2026-06-19T15:15:00.000Z"}
}
```

---

## 3. Neo4j (Social Graph Datastore)

### Nodes & Labels:
* **Node Class**: `User`
  * Properties: `uuid: String`, `username: String`

### Relationships:
* **Type**: `FOLLOWS` (Directed graph edge User A $\rightarrow$ User B)
  * Properties: `timestamp: Integer`

* **Cypher Insertion/Query Sample**:
```cypher
// Create Users and a Directed Follow Relationship
CREATE (u1:User {uuid: 'a3b1c5d7-0123-4567-89ab-cdef01234567', username: 'johndoe'})
CREATE (u2:User {uuid: 'e5f6a7b8-9012-3456-789a-bcde01234567', username: 'janedoe'})
CREATE (u1)-[:FOLLOWS {timestamp: 1781881636}]->(u2);

// Query: Find bookmarks saved by people johndoe follows (collaborative recommendations)
MATCH (u:User {username: 'johndoe'})-[:FOLLOWS]->(f:User)
RETURN f.uuid;
```

---

## 4. Redis (Cache, Sessions & Dynamic Active States)

### Keyspace Schema:
1. **User Session Store**:
   * Key: `session:token:{session_uuid}`
   * Type: `String (JSON Stringified Session)`
   * TTL: `86400 seconds (24 Hours)`
2. **WebSocket Sync Connections**:
   * Key: `sync:user_devices:{user_id}`
   * Type: `Set` (Contains active device IDs, e.g., "desktop_chrome", "mobile_ios")
3. **Trending Bookmark Scores**:
   * Key: `trending:bookmarks`
   * Type: `Sorted Set (ZSET)` (Member: `bookmark_url`, Score: calculated popularity index)

* **Sample Commands & Structure**:
```redis
# Save user session details
SET session:token:x9y8z7w6 '{"user_id":"a3b1c5d7-0123-4567-89ab-cdef01234567","username":"johndoe","tier":"premium"}' EX 86400

# Track active devices connected to Websockets
SADD sync:user_devices:a3b1c5d7-0123-4567-89ab-cdef01234567 "desktop_chrome" "iphone_app"

# Increment a bookmark's trending click-score
ZINCRBY trending:bookmarks 1.5 "https://deepmind.google/technologies/gemini/"
```

---

## 5. Elasticsearch (Search Engine Indexes)

### Index: `bookmarks_index`
* **Mapping Analyzer**: `standard` + `edge_ngram` (for fast autocomplete/typeahead)
* **Fields & Types**:
  * `bookmark_id`: `keyword` (Maps to MongoDB `_id`)
  * `title`: `text` (boosted for matching relevance)
  * `description`: `text`
  * `url`: `keyword`
  * `tags`: `keyword`
  * `user_id`: `keyword` (for filtering results by owner)

---

## 6. Recommendation & Analytics Storage (Elastic/Mongo/Postgres)

### Collection: `recommendation_history` (MongoDB)
* **Fields**:
  * `_id`: `ObjectId`
  * `user_id`: `String` (UUID)
  * `recommended_bookmarks`: `Array[ObjectId]` (References bookmarks collection)
  * `generated_at`: `Date`
  * `viewed`: `BOOLEAN`

### Table: `analytics_events` (PostgreSQL / Time-series partition)
* **Fields**:
  * `event_id`: `BIGSERIAL` (Primary Key)
  * `user_id`: `UUID` (Nullable for guest visits)
  * `bookmark_id`: `VARCHAR(24)`
  * `event_type`: `VARCHAR(50)` (e.g., 'click', 'share', 'hover')
  * `timestamp`: `TIMESTAMP WITH TIME ZONE`

---

## 7. Polyglot Persistence Architecture Rationale

Polyglot persistence refers to using different database engines to handle different data paradigms within the same system. In BookmarkHub, choosing a single database system would result in severe trade-offs:

1. **Transactional Safety vs Schema Flexibility**: User billing details require relational structure and strict ACID properties (PostgreSQL). Bookmarked web links, however, have unstructured metadata scraped dynamically (some have 10 metadata fields, some have none). A document database (MongoDB) accommodates this without costly database locks or migration schemes.
2. **Relational Joins vs Graph Traversal**: Following a user and retrieving nested circles of follower activity involves complex queries. Performing this in a SQL relational database requires multiple `JOIN` operations, scaling query latency exponentially ($\mathcal{O}(V + E)$). A graph database (Neo4j) utilizes pointer-based *index-free adjacency*, executing traversals in constant time regardless of graph size.
3. **Disk I/O vs Low Latency Caching**: Querying session keys on every API call from disk databases introduces latency and limits scale. Redis stores session states directly in RAM, answering in sub-millisecond times.
4. **Full-Text Matching**: Traditional databases lack lexical features like stemming and synonym detection. Elasticsearch maintains inverted indexes, yielding accurate fuzzy text searches across fields without slowing down primary read/write database transactions.

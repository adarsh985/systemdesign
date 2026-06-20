# BookmarkHub - Scalable Social Bookmarking Platform

BookmarkHub is a cloud-native, high-concurrency social bookmarking and resource discovery platform (comparable to Pocket and Pinterest). This repository contains the complete B.Tech-level System Design Case Study documentation, runnable simulation code, and an interactive frontend dashboard connected to a live MongoDB backend.

---

## Workspace Deliverables Directory

The case study sections and implementation models are organized as follows:

| Deliverable File | Focus Area / Question Mapped | Description |
| :--- | :--- | :--- |
| `README.md` | **System Overview & Setup** | Master catalog index and installation instructions. |
| `Q1_requirements_analysis.md` | **Q1. Requirements Engineering** | Detailed functional & non-functional specification sheets and system characteristics analysis. |
| `Q2_system_architecture.md` | **Q2. Distributed Architecture** | Infrastructure components topology and decoupled microservices design justifications. |
| `Q3_workflow_synchronization.md` | **Q3. Request Workflows & Sync** | Ingestion pipeline flows, WebSocket synchronization loops, and recommendation paths. |
| `Q4_database_design.md` | **Q4. Polyglot Database Blueprint** | SQL, NoSQL, Neo4j Graph, and Redis key schema structures with sample queries. |
| `Q5_algorithm_implementation.py` | **Q5. Python Simulation Logic** | Executable logic for similarity matching, search indexes, web scrapers, and decay rankings. |
| `Q6_scalability_fault_tolerance.md` | **Q6. Recovery & Scaling Patterns** | Database sharding keys, active-passive configurations, and Kafka retry models. |
| `viva_question_bank.md` | **Viva Prep: 50 Questions** | Key oral exam questions with direct answers and real-world system analogs. |
| `professor_cross_questions.md` | **Viva Prep: Cross-Examination** | 30 examiner queries covering architecture bottlenecks with Short, Best, and Advanced answers. |
| `presentation_script.md` | **Academic Defense Guide** | Minute-by-minute slide presentation script for defense. |
| `final_submission_package.md` | **Submission Package** | Executive summary, abstract, conclusions, future scopes, and IEEE-format references. |
| `server.js` | **MongoDB Express Backend** | Real-time REST API server connecting to MongoDB, serving static assets, and running async scraping workers. |
| `index.html` | **System Playground Dashboard** | UI layout containing real-time logger consoles, SVG graph simulations, and capacity calculators. |
| `style.css` | **Dashboard Visual Themes** | Dark-mode styles, glassmorphism layouts, and network packet visual pulse keyframes. |
| `app.js` | **Interactive Controller** | Client-side scripting handling live API requests, SVG pulses, and dynamic calculations. |

---

## System Architecture Highlights

BookmarkHub leverages a modern **Polyglot Persistence** and **Event-Driven Architecture** to handle high throughput and low-latency requirements:
1. **Content Ingestion (Async 202 Accepted)**: Write requests from clients bypass slow synchronous operations. The API Gateway forwards requests to the Ingestion Service, which stores a placeholder record in MongoDB and publishes a `Bookmark_Created` event to Apache Kafka before returning an immediate `202 Accepted` response.
2. **Background Metadata Scraper**: An asynchronous indexing worker consumes events from Kafka, crawls target web pages to scrape OpenGraph title, description, and image components, updates MongoDB, and indexes metadata in Elasticsearch.
3. **Low-Latency Synchronization**: As updates complete, the Device Sync service detects changes in Kafka, queries active WebSocket connection channels in Redis, and broadcasts packet push updates directly to active user screens (simulated on Device B in the UI).
4. **Graph-Based Social Network**: Follower connections and circles are managed via Neo4j using pointer-based index-free adjacency to run recursive traverses without complex SQL multi-joins.

---

## Getting Started

### Prerequisites
- **Node.js**: v18.0.0 or higher
- **MongoDB**: A local instance running on default port `27017`

### 1. Database Setup
Ensure that MongoDB is running locally on port `27017`. You can confirm connectivity by running:
```bash
# Verify connection to local MongoDB instance
nc -zv localhost 27017
```

### 2. Install Dependencies & Launch Backend
Run the following commands inside the project directory:
```bash
# Install npm dependencies
npm install

# Start the Express and MongoDB server
node server.js
```
The server will boot and display:
```
MongoDB connected successfully at mongodb://localhost:27017/bookmarkhub
Seeded database with default bookmarks.
BookmarkHub Backend running at http://localhost:3000
Frontend served statically at http://localhost:3000
```
Open [http://localhost:3000](http://localhost:3000) in your web browser to explore the dashboard.

### 3. Running the Python Algorithm Simulations
To run the python simulation logic containing Jaccard Similarity recommendations, inverted search indexes, page crawlers, and decay-rate ranking engines:
```bash
python Q5_algorithm_implementation.py
```

---

## Express REST API Specifications

The server exposes the following endpoints (prefixed with `/api` when served from the backend):

- `GET /api/bookmarks` - Returns all saved bookmarks from MongoDB ordered by creation time.
- `POST /api/bookmarks` - Ingests a new bookmark. Inserts a placeholder, immediately responds with `202 Accepted`, and spawns an asynchronous scraper process.
- `DELETE /api/bookmarks/:id` - Deletes a bookmark from MongoDB by its unique string identifier.
- `GET /api/folders` - Retrieves list of collections folders.
- `POST /api/folders` - Registers a new collection folder.
- `GET /api/follows` - Returns the set of followed usernames.
- `POST /api/follows` - Establishes a follower edge in the social graph structure.

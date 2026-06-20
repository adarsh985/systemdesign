// BookmarkHub API Base Check
const API_BASE = window.location.origin.startsWith('http') ? '/api' : null;

// Fallback Mock Database (in-memory if local filesystem is used)
const fallbackBookmarks = [
    {
        id: "bm1",
        url: "https://deepmind.google/technologies/gemini/",
        title: "Gemini Models - Google DeepMind",
        desc: "Discover Gemini, our next-generation AI model family, built to be natively multimodal and highly scalable.",
        image: "https://vitejs.dev/logo.png",
        tags: ["ai", "machine-learning", "google"],
        folder: "ai",
        status: "active",
        domain: "deepmind.google",
        creator: "system"
    },
    {
        id: "bm2",
        url: "https://github.com",
        title: "GitHub Software Repositories",
        desc: "The world's leading developer platform to host code, manage projects, and build software architectures.",
        image: null,
        tags: ["dev", "git", "architecture"],
        folder: "dev",
        status: "active",
        domain: "github.com",
        creator: "system"
    },
    {
        id: "bm3",
        url: "https://mermaid.js.org",
        title: "Mermaid.js Flowchart Engine",
        desc: "Generation of diagram codes and flow charts using plain text files inside markdown pages.",
        image: null,
        tags: ["design", "documentation"],
        folder: "design",
        status: "active",
        domain: "mermaid.js.org",
        creator: "system"
    }
];

const fallbackFolders = ["ai", "dev", "design"];
const fallbackFollowing = ["janedoe", "bobsmith"];

// State Variables
let bookmarks = [];
let folders = [];
let following = [];
let activeFolder = "all";
let activeFeed = "my"; // 'my' or 'discover'

// Real-Time System Trace Logger
function logSystemEvent(msg, type = '') {
    const terminal = document.getElementById('terminal-logs');
    if (!terminal) return;
    const logLine = document.createElement('div');
    logLine.className = `term-log ${type}`;
    logLine.innerHTML = `<span class="term-prompt">&gt;</span> ${msg}`;
    terminal.appendChild(logLine);
    terminal.scrollTop = terminal.scrollHeight;
}

function updatePayloadInspector(data) {
    const inspector = document.getElementById('json-payload-inspector');
    if (inspector) {
        inspector.innerText = JSON.stringify(data, null, 2);
    }
}

// Reset node and connection path visual pulses on the SVG graph
function resetDiagramHighlights() {
    document.querySelectorAll('.node-box').forEach(rect => rect.classList.remove('node-active'));
    document.querySelectorAll('path').forEach(path => path.classList.remove('path-pulse-active'));
}

// Highlight individual nodes or connections
function highlightDiagramNode(id) {
    const node = document.getElementById(`node-${id}`);
    if (node) {
        const box = node.querySelector('.node-box');
        if (box) box.classList.add('node-active');
    }
}

function highlightDiagramPath(id) {
    const path = document.getElementById(`path-${id}`);
    if (path) {
        path.classList.add('path-pulse-active');
    }
}

// Diagram nodes selection panel details
const nodeDetails = {
    'client': {
        title: "Web & Mobile Client Application",
        desc: "The frontend dashboard where users click, save, and retrieve bookmarks. Requests route through a load balancer to active API Gateway endpoints."
    },
    'gateway': {
        title: "API Gateway (Kong / Nginx)",
        desc: "Handles SSL, authentication headers, rate limits, and routes ingress calls to stateless microservice clusters."
    },
    'service': {
        title: "Microservices Cluster",
        desc: "Decoupled logic pools (Auth, Ingestion, Sync, Graph) handling transactions. Go/Node.js based for optimized scale."
    },
    'kafka': {
        title: "Apache Kafka Event Bus",
        desc: "Buffers ingestion payloads. Messages queue here, ensuring database writing load is smoothed during write spike periods."
    },
    'worker': {
        title: "Indexing Worker Pipeline",
        desc: "Asynchronous worker. Consumes Kafka streams, fetches page HTML metadata, writes documents to MongoDB, and indexes content in Elasticsearch."
    },
    'postgres': {
        title: "PostgreSQL Database",
        desc: "Relational database holding core customer authentication details, billing rows, and account constraints under ACID guarantees."
    },
    'mongo': {
        title: "MongoDB Document Datastore",
        desc: "Primary document store. Flexible schema support allows bookmark collections and nested tags to update without blocking database migrations."
    },
    'elastic': {
        title: "Elasticsearch Index Cluster",
        desc: "Distributed index engine serving instant, relevant fuzzy search matching on bookmark titles, descriptions, and tags."
    },
    'redis': {
        title: "Redis Session and Cache Store",
        desc: "RAM-based key-value store caching active user session details and syncing Websocket connection socket IDs."
    }
};

function showNodeDetails(id) {
    resetDiagramHighlights();
    highlightDiagramNode(id);
    const data = nodeDetails[id] || { title: "Custom Component", desc: "System Design infrastructure node." };
    document.getElementById('diagram-node-title').innerText = data.title;
    document.getElementById('diagram-node-desc').innerText = data.desc;
}

// Database Connection & Initial Loading
async function initializeData() {
    if (API_BASE) {
        try {
            await Promise.all([
                loadBookmarks(),
                loadFolders(),
                loadFollows()
            ]);
            logSystemEvent('[System Setup] Connected to MongoDB database successfully.', 'success');
        } catch (err) {
            console.warn("API loading failed, falling back to mock memory:", err);
            logSystemEvent('[System Setup] MongoDB backend connection failed. Running in sandbox demo mode.', 'warn');
            loadFallbackData();
        }
    } else {
        logSystemEvent('[System Setup] Static filesystem execution detected. Running in-memory sandbox demo.', 'info');
        loadFallbackData();
    }
}

function loadFallbackData() {
    bookmarks = [...fallbackBookmarks];
    folders = [...fallbackFolders];
    following = [...fallbackFollowing];
    renderBookmarks();
    renderFoldersMenu();
    renderFollowsMenu();
}

async function loadBookmarks() {
    const res = await fetch(`${API_BASE}/bookmarks`);
    if (!res.ok) throw new Error('Failed to load bookmarks');
    bookmarks = await res.json();
    renderBookmarks();
}

async function loadFolders() {
    const res = await fetch(`${API_BASE}/folders`);
    if (!res.ok) throw new Error('Failed to load folders');
    folders = await res.json();
    renderFoldersMenu();
}

async function loadFollows() {
    const res = await fetch(`${API_BASE}/follows`);
    if (!res.ok) throw new Error('Failed to load follows');
    following = await res.json();
    renderFollowsMenu();
}

// Sidebar Render Helpers
function renderFoldersMenu() {
    const foldersList = document.getElementById('folders-list');
    if (!foldersList) return;
    foldersList.innerHTML = `<li class="folder-item ${activeFolder === 'all' ? 'active' : ''}" onclick="filterFolder('all')">📁 All Bookmarks</li>`;
    folders.forEach(f => {
        const li = document.createElement('li');
        li.className = `folder-item ${activeFolder === f ? 'active' : ''}`;
        let dispName = f;
        if (f === 'ai') dispName = 'AI & Research';
        else if (f === 'dev') dispName = 'Software Engineering';
        else if (f === 'design') dispName = 'System Architecture';
        else dispName = f.charAt(0).toUpperCase() + f.slice(1);
        li.innerText = `📁 ${dispName}`;
        li.onclick = () => filterFolder(f);
        foldersList.appendChild(li);
    });
}

function renderFollowsMenu() {
    const followingList = document.getElementById('following-list');
    if (!followingList) return;
    followingList.innerHTML = '';
    following.forEach(user => {
        const li = document.createElement('li');
        li.innerText = `👤 @${user} (Following)`;
        followingList.appendChild(li);
    });
}

// Navigation Tabs Switcher
function switchTab(evt, tabId) {
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));
    
    evt.currentTarget.classList.add('active');
    document.getElementById(tabId).classList.add('active');

    if (tabId === 'tab-calculator') {
        runCapacityCalculator();
    } else if (tabId === 'tab-guide') {
        loadStudyGuide();
    }
}

// Toggle Bookmarks View: My vs Discover Recommendation feed
function toggleFeed(type) {
    activeFeed = type;
    document.getElementById('btn-my-bookmarks').classList.toggle('active', type === 'my');
    document.getElementById('btn-discover').classList.toggle('active', type === 'discover');
    
    document.getElementById('feed-title').innerText = type === 'my' ? "My Bookmarks" : "Recommended Feed (Jaccard Similarity)";
    
    if (type === 'discover') {
        logSystemEvent('[Rec Service] Fetching offline recommendations cache from MongoDB...', 'info');
        logSystemEvent('[Rec Service] Filtering recommendation lists by active interests cached in Redis.', 'info');
    }
    
    renderBookmarks();
}

// Filter bookmarks by folders/collection folders
function filterFolder(folder) {
    activeFolder = folder;
    document.querySelectorAll('.folder-item').forEach(el => {
        el.classList.toggle('active', el.innerText.toLowerCase().includes(folder));
    });
    renderBookmarks();
}

// Render the Pinterest card interface for Bookmarks
function renderBookmarks(filteredList = null) {
    const grid = document.getElementById('bookmarks-grid');
    grid.innerHTML = '';

    let list = filteredList || bookmarks;

    // Filter by feed
    if (!filteredList) {
        if (activeFeed === 'my') {
            list = list.filter(bm => bm.creator !== 'recommendation');
        } else {
            // Generate mock recommendations if feed is discover
            list = [
                {
                    id: "rec1",
                    url: "https://pocket.com",
                    title: "Pocket Link Organizer",
                    desc: "An outline detailing Pocket's bookmark sync speed and offline article scraper architectures.",
                    image: null,
                    tags: ["architecture", "reading"],
                    folder: "design",
                    status: "active",
                    domain: "pocket.com",
                    creator: "recommendation"
                },
                {
                    id: "rec2",
                    url: "https://arxiv.org",
                    title: "LLM Quantization Research Paper",
                    desc: "Academic paper detailing transformer model weight reduction for mobile device processors.",
                    image: null,
                    tags: ["ai", "machine-learning"],
                    folder: "ai",
                    status: "active",
                    domain: "arxiv.org",
                    creator: "recommendation"
                }
            ];
        }

        // Filter by active folder
        if (activeFolder !== 'all') {
            list = list.filter(bm => bm.folder === activeFolder);
        }
    }

    if (list.length === 0) {
        grid.innerHTML = '<div class="description" style="grid-column: 1/-1; text-align: center; padding: 40px 0;">No saved links found in this collection folder.</div>';
        return;
    }

    list.forEach(bm => {
        const card = document.createElement('div');
        card.className = 'bookmark-card';
        card.id = `bm-card-${bm.id}`;
        
        let tagsHtml = bm.tags.map(t => `<span class="tag">#${t}</span>`).join('');
        let imageHtml = bm.image ? `<img src="${bm.image}" alt="og image">` : `<span class="icon-fallback">📄</span>`;

        card.innerHTML = `
            <div class="card-image-box">
                ${imageHtml}
            </div>
            <div class="card-body">
                <span class="card-domain">${bm.domain}</span>
                <h4 class="card-title">${bm.title}</h4>
                <p class="card-desc">${bm.desc || 'No description extracted.'}</p>
                <div class="card-tags">
                    ${tagsHtml}
                </div>
            </div>
            <div class="card-actions">
                <button class="card-action-btn" onclick="deleteBookmark('${bm.id}')">Delete</button>
            </div>
        `;

        if (bm.status === 'ingesting' || bm.status === 'indexing') {
            const overlay = document.createElement('div');
            overlay.className = 'card-loading-overlay';
            overlay.id = `overlay-${bm.id}`;
            overlay.innerHTML = `
                <div class="spinner"></div>
                <span class="status-label" id="status-${bm.id}">${bm.status === 'ingesting' ? 'Ingesting (202)...' : 'Indexing (Kafka)...'}</span>
            `;
            card.appendChild(overlay);
        }

        grid.appendChild(card);
    });

    renderPhoneSync();
}

// Render the mobile phone mock screen mirror sync
function renderPhoneSync() {
    const phoneGrid = document.getElementById('phone-bookmarks-grid');
    if (!phoneGrid) return;
    phoneGrid.innerHTML = '';

    const myBookmarks = bookmarks.filter(bm => bm.creator !== 'recommendation' && bm.status === 'active');
    
    if (myBookmarks.length === 0) {
        phoneGrid.innerHTML = '<div style="font-size: 8px; color: var(--color-text-muted); text-align: center; margin-top: 20px;">Empty collection</div>';
        return;
    }

    myBookmarks.forEach(bm => {
        const pCard = document.createElement('div');
        pCard.className = 'phone-card';
        pCard.innerHTML = `
            <span class="phone-card-title">${bm.title}</span>
            <span class="phone-card-tags">${bm.tags.map(t => '#'+t).join(' ')}</span>
        `;
        phoneGrid.appendChild(pCard);
    });
}

// Ingestion Dialog Modals triggers
function openSaveModal() {
    document.getElementById('save-modal').style.display = 'flex';
}

function closeSaveModal() {
    document.getElementById('save-modal').style.display = 'none';
}

// Execute direct bookmark ingestion workflow simulation
async function submitNewBookmark() {
    const url = document.getElementById('bm-url').value;
    const title = document.getElementById('bm-title').value || "Untitled Link";
    const folder = document.getElementById('bm-folder').value;
    const tags = document.getElementById('bm-tags').value.split(',').map(t => t.trim()).filter(Boolean);

    if (!url) {
        alert('Please specify a URL link.');
        return;
    }

    closeSaveModal();

    const newId = "bm_" + Date.now();
    const domain = new URL(url).hostname || "web-link";
    const newBookmark = {
        id: newId,
        url: url,
        title: title,
        desc: "Awaiting OpenGraph extraction worker processes...",
        image: null,
        tags: tags,
        folder: folder,
        status: "ingesting",
        domain: domain,
        creator: "user"
    };

    // If API backend is active, save to database first
    if (API_BASE) {
        try {
            const res = await fetch(`${API_BASE}/bookmarks`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(newBookmark)
            });
            if (!res.ok) throw new Error('DB write failed');
            const savedBookmark = await res.json();
            bookmarks.unshift(savedBookmark);
        } catch (err) {
            console.error('Error saving bookmark to MongoDB:', err);
            logSystemEvent('[DB Error] Failed to write record to MongoDB. Falling back to local session.', 'warn');
            bookmarks.unshift(newBookmark);
        }
    } else {
        bookmarks.unshift(newBookmark);
    }

    renderBookmarks();

    // Begin real-time system logs console trace workflow
    resetDiagramHighlights();
    logSystemEvent(`[Device A] POST /bookmarks HTTP request initiated. Ingesting URL: ${url}`, 'info');
    updatePayloadInspector({
        "url": url,
        "assigned_tags": tags,
        "folder_collection": folder,
        "user_id": "a3b1c5d7-0123-4567-89ab-cdef01234567"
    });

    highlightDiagramNode('client');
    highlightDiagramPath('client-gateway');

    // Step 2: Gateway to Service
    setTimeout(() => {
        resetDiagramHighlights();
        highlightDiagramNode('gateway');
        highlightDiagramPath('gateway-service');
        logSystemEvent('[API Gateway] Validated JWT Token. Executing rate-limits checks: PASS. Routing connection to Ingestion Service.');
        updatePayloadInspector({
            "token_valid": true,
            "rate_limit_bucket": "100/100",
            "routed_destination": "Content_Ingestion_Service"
        });

        // Step 3: Service writes placeholder and writes to Kafka
        setTimeout(() => {
            resetDiagramHighlights();
            highlightDiagramNode('service');
            highlightDiagramPath('service-kafka');
            logSystemEvent('[Ingestion Service] Written placeholder bookmark metadata ID: ' + newId + ' to MongoDB.');
            logSystemEvent('[Ingestion Service] Emitted event "Bookmark_Created" to Kafka event-bus topic "bookmark-ingestion".');
            logSystemEvent('[Ingestion Service] Returned HTTP 202 Accepted response to Device A (Latency: 11ms).', 'success');
            
            // Switch card status to Indexing
            const statusLabel = document.getElementById(`status-${newId}`);
            if (statusLabel) statusLabel.innerText = "Indexing (Kafka)...";
            
            const bmIndex = bookmarks.findIndex(bm => bm.id === newId);
            if (bmIndex !== -1) bookmarks[bmIndex].status = "indexing";

            updatePayloadInspector({
                "bookmark_id": newId,
                "mongodb_action": "INSERT_PLACEHOLDER",
                "kafka_topic": "bookmark-ingestion",
                "http_response": 202
            });

            // Step 4: Index worker consumes event from Kafka
            setTimeout(() => {
                resetDiagramHighlights();
                highlightDiagramNode('kafka');
                highlightDiagramPath('kafka-worker');
                logSystemEvent('[Kafka Broker] Committed consumer group offset index. Indexing Worker pulls event from partition 2.');

                // Step 5: Index worker scrapes OG page details and writes to DBs
                setTimeout(() => {
                    resetDiagramHighlights();
                    highlightDiagramNode('worker');
                    highlightDiagramPath('worker-mongo');
                    highlightDiagramPath('worker-elastic');
                    logSystemEvent('[Indexing Worker] Crawling HTML page header components...');
                    logSystemEvent('[Indexing Worker] Scraped OpenGraph attributes. Writing final card to MongoDB and updating search index in Elasticsearch.', 'info');
                    
                    updatePayloadInspector({
                        "extracted_meta": {
                            "og_title": title,
                            "og_description": "Extracted description for: " + domain + " matching tags: " + tags.join(', '),
                            "og_image": "https://vitejs.dev/logo.png"
                        },
                        "indexing_action": "UPSERT_DOCUMENTS"
                    });

                    // Step 6: Finalize ingestion & trigger websocket sync
                    setTimeout(async () => {
                        resetDiagramHighlights();
                        highlightDiagramNode('mongo');
                        highlightDiagramNode('elastic');
                        
                        logSystemEvent('[MongoDB] Document update transaction saved.', 'success');
                        logSystemEvent('[Elasticsearch] Document text tokens indexed.', 'success');

                        // Re-fetch database to catch actual scraped title/descriptions from backend API
                        if (API_BASE) {
                            try {
                                await loadBookmarks();
                            } catch (err) {
                                console.error('Error reloading bookmarks:', err);
                            }
                        } else {
                            const bmIndex = bookmarks.findIndex(bm => bm.id === newId);
                            if (bmIndex !== -1) {
                                bookmarks[bmIndex].status = "active";
                                bookmarks[bmIndex].desc = "Extracted details and bookmark indexes saved successfully for link references on: " + domain;
                                bookmarks[bmIndex].image = "https://vitejs.dev/logo.png";
                            }
                            renderBookmarks();
                        }

                        // Trigger Device B WebSocket sync log
                        const freshBm = bookmarks.find(bm => bm.id === newId) || newBookmark;
                        triggerWebSocketSync(freshBm);

                    }, 2000);
                }, 1500);
            }, 1500);
        }, 1500);
    }, 1500);
}

// WebSocket Device B Sync Simulator
function triggerWebSocketSync(bookmarkObj) {
    logSystemEvent('[Device Sync Service] Consumed "Bookmark_Created" event from Kafka.', 'info');
    logSystemEvent('[Device Sync Service] Querying Redis cache for user active device links...', 'info');
    
    highlightDiagramNode('redis');
    highlightDiagramPath('service-redis');

    setTimeout(() => {
        logSystemEvent('[Device Sync Service] Active WebSocket found: "dev_iphone_app_x88" (Device B). Broadcasting update.', 'info');
        
        // Update Smartphone visual log
        const phoneLogs = document.getElementById('phone-sync-logs');
        if (phoneLogs) {
            phoneLogs.innerHTML = `<span style="color: #4ade80;">[WS] Sync Add: "${bookmarkObj.title}"</span>`;
        }
        
        renderPhoneSync();
        resetDiagramHighlights();
        logSystemEvent('[Device B] WebSocket synchronization complete. Local data matching parent collection updated.', 'success');
    }, 1000);
}

// Delete bookmark action
async function deleteBookmark(id) {
    if (API_BASE) {
        try {
            const res = await fetch(`${API_BASE}/bookmarks/${id}`, {
                method: 'DELETE'
            });
            if (!res.ok) throw new Error('DB delete failed');
        } catch (err) {
            console.error('Error deleting bookmark from MongoDB:', err);
            logSystemEvent('[DB Error] Failed to delete record from MongoDB. Falling back to local session.', 'warn');
        }
    }

    bookmarks = bookmarks.filter(bm => bm.id !== id);
    renderBookmarks();

    resetDiagramHighlights();
    logSystemEvent(`[Device A] DELETE request sent for bookmark ID: ${id}`);
    logSystemEvent(`[Ingestion Service] Document deleted from MongoDB. Emitters published to Kafka.`);
    
    const phoneLogs = document.getElementById('phone-sync-logs');
    if (phoneLogs) {
        phoneLogs.innerHTML = `<span style="color: #f87171;">[WS] Sync Delete ID: ${id}</span>`;
    }
    renderPhoneSync();
}

// Inverted Search matches logic
function handleSearch() {
    const val = document.getElementById('search-input').value.toLowerCase().trim();
    const timing = document.getElementById('search-timing');

    if (!val) {
        if (timing) timing.style.display = 'none';
        renderBookmarks();
        return;
    }

    resetDiagramHighlights();
    highlightDiagramNode('service-search');
    highlightDiagramNode('db-elastic');

    if (timing) {
        timing.style.display = 'inline';
        timing.innerText = `Query time: ${Math.floor(Math.random() * 12) + 2}ms (Elasticsearch index)`;
    }

    logSystemEvent(`[Search Service] GET /bookmarks_index/_search?q=${encodeURIComponent(val)} query received.`, 'info');
    
    const results = bookmarks.filter(bm => {
        return bm.title.toLowerCase().includes(val) || 
               bm.desc.toLowerCase().includes(val) || 
               bm.url.toLowerCase().includes(val) ||
               bm.tags.some(t => t.toLowerCase().includes(val));
    });

    renderBookmarks(results);
}

// Follow User (Social Graph Cypher logs)
async function followUser() {
    const userVal = document.getElementById('follow-username').value.trim();
    if (!userVal) return;

    if (userVal.startsWith('@') === false) {
        alert('Usernames must start with "@" symbol.');
        return;
    }

    document.getElementById('follow-username').value = '';
    const cleanUsername = userVal.substring(1);

    if (API_BASE) {
        try {
            const res = await fetch(`${API_BASE}/follows`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: cleanUsername })
            });
            if (res.status === 409) {
                alert('Already following this user.');
                return;
            }
            if (!res.ok) throw new Error('DB write failed');
            await loadFollows();
        } catch (err) {
            console.error('Error saving follower to MongoDB:', err);
            logSystemEvent('[DB Error] Failed to save follow to MongoDB. Falling back to local session.', 'warn');
            following.push(cleanUsername);
            renderFollowsMenu();
        }
    } else {
        following.push(cleanUsername);
        renderFollowsMenu();
    }

    resetDiagramHighlights();
    highlightDiagramNode('service-social');
    highlightDiagramNode('db-neo4j');

    logSystemEvent(`[Social Graph Manager] CREATE follow relationship link in graph datastore.`);
    logSystemEvent(`[Neo4j] Executed Cypher: MATCH (u1:User {username:"me"}), (u2:User {username:"${cleanUsername}"}) CREATE (u1)-[:FOLLOWS]->(u2)`, 'success');
}

// Create new collections/folder directory
async function createNewFolder() {
    const nameVal = document.getElementById('new-folder-name').value.trim();
    if (!nameVal) return;

    document.getElementById('new-folder-name').value = '';
    const safeName = nameVal.toLowerCase().replace(/[^a-z0-9]/g, '-');

    if (API_BASE) {
        try {
            const res = await fetch(`${API_BASE}/folders`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: safeName })
            });
            if (res.status === 409) {
                alert('Folder already exists.');
                return;
            }
            if (!res.ok) throw new Error('DB write failed');
            await loadFolders();
        } catch (err) {
            console.error('Error saving folder to MongoDB:', err);
            logSystemEvent('[DB Error] Failed to save folder to MongoDB. Falling back to local session.', 'warn');
            folders.push(safeName);
            renderFoldersMenu();
        }
    } else {
        folders.push(safeName);
        renderFoldersMenu();
    }

    logSystemEvent(`[Content Ingestion] New collection directory folder created: "${nameVal}". Saved reference in MongoDB.`);
    updatePayloadInspector({
        "collection_id": "col_" + Date.now(),
        "collection_name": nameVal,
        "parent_id": null,
        "is_public": false
    });
}

// --- Tab 2: Capacity Calculator Logic ---
function runCapacityCalculator() {
    const dau = parseInt(document.getElementById('input-dau').value);
    const bookmarksCount = parseInt(document.getElementById('input-bookmarks').value);
    const size = parseInt(document.getElementById('input-size').value);
    const ratio = parseInt(document.getElementById('input-ratio').value);

    // Update range numeric text label displays
    document.getElementById('val-dau').innerText = dau.toLocaleString();
    document.getElementById('val-bookmarks').innerText = bookmarksCount;
    document.getElementById('val-size').innerText = size + ' KB';
    document.getElementById('val-ratio').innerText = ratio + ':1';

    // Computations
    const writeQps = Math.ceil((dau * bookmarksCount) / 86400);
    const readQps = Math.ceil(writeQps * ratio);
    const dailyStorageGb = (dau * bookmarksCount * size) / (1024 * 1024);
    const yearlyStorageTb = (dailyStorageGb * 365) / 1024;
    const ingressMbps = (writeQps * size * 8) / 1024;
    const partitionsNeeded = Math.ceil(writeQps / 500);

    // Update Card UI fields
    document.getElementById('calc-write-qps').innerText = writeQps.toLocaleString();
    document.getElementById('calc-read-qps').innerText = readQps.toLocaleString();
    document.getElementById('calc-storage-day').innerText = dailyStorageGb.toFixed(2) + ' GB';
    document.getElementById('calc-storage-year').innerText = yearlyStorageTb.toFixed(2) + ' TB';
    document.getElementById('calc-network-in').innerText = ingressMbps.toFixed(2) + ' Mbps';
    document.getElementById('calc-partitions').innerText = partitionsNeeded + (partitionsNeeded === 1 ? ' Partition' : ' Partitions');
}

// --- Tab 4: Study Q&A Guide Explorer Data ---
const studyGuides = {
    q1: `
        <h2>Q1. Requirements Analysis</h2>
        <p><strong>Functional Requirements (FR)</strong> represent target capabilities: OAuth Authentication, Link Ingestion, OpenGraph HTML Scraping, Inverted Index Search, Social Follow Graphs, and websocket state synchronization.</p>
        <p><strong>Non-Functional Requirements (NFR)</strong> define limitations: writes under 100ms, searches under 150ms, 99.99% system availability, rate-limiting, and replication integrity.</p>
        <h3>Critical Architectural Attributes:</h3>
        <table>
            <tr><th>Attribute</th><th>Importance</th><th>Implementation</th></tr>
            <tr><td>Search Efficiency</td><td>Prevents data graveyard states as folders grow.</td><td>Elasticsearch inverted indexing.</td></tr>
            <tr><td>Personalization</td><td>Suggests matches to maintain engagement.</td><td>Tag Jaccard Similarity and ML clustering.</td></tr>
            <tr><td>Scalability</td><td>Supports massive write ingestion spikes.</td><td>Stateless services and sharding pools.</td></tr>
        </table>
    `,
    q2: `
        <h2>Q2. System Architecture Design</h2>
        <p>BookmarkHub uses a decoupled, event-driven microservices architecture. Client interfaces transit requests through an API Gateway load balancer.</p>
        <p><strong>Decoupled Pipeline</strong>: The write path is isolated via Apache Kafka. Ingestion services immediately buffer events to Kafka and reply to the user. Workers consume the events asynchronously, parsing pages and indexing search datastores without slowing down the active API endpoint.</p>
        <p><strong>Polyglot Storage</strong>: PostgreSQL stores relational billing/profiles; MongoDB manages unstructured links metadata; Neo4j maintains follows; Redis caches sessions; and Elasticsearch indexes searches.</p>
    `,
    q3: `
        <h2>Q3. Bookmarking & Sync Workflows</h2>
        <h3>1. Ingestion Workflow:</h3>
        <p>Client sends <code>POST /bookmarks</code>. Gateway forwards to Ingestion Service. Ingestion Service writes a placeholder to MongoDB, publishes a created event to Kafka, and immediately replies with 202 Accepted. Workers crawl page metadata asynchronously.</p>
        <h3>2. Device Sync Loop:</h3>
        <p>Modification events are committed to Kafka. The Sync Service consumes the events, queries Redis to find socket IDs associated with the user's active device set, and sends WebSocket push packets to update clients instantly.</p>
        <h3>3. Recommendations:</h3>
        <p>The ML engine computes interest profiles offline, writing recommendations to MongoDB. The Recommendation Service retrieves these and filters them with real-time cached Redis values.</p>
    `,
    q4: `
        <h2>Q4. Database Design</h2>
        <p>BookmarkHub implements Polyglot Persistence, choosing databases based on schema requirements and operational trade-offs:</p>
        <ul>
            <li><strong>PostgreSQL (Relational)</strong>: Enforces strict schemas and transaction control for User accounts.</li>
            <li><strong>MongoDB (NoSQL Document)</strong>: Stores bookmark metadata. The document structure supports dynamic fields without database migrations.</li>
            <li><strong>Neo4j (NoSQL Graph)</strong>: Traverses follower connections using pointer-based index-free adjacency instead of complex SQL joins.</li>
            <li><strong>Redis (RAM Cache)</strong>: Handles user session validation and sync socket IDs in under 1 millisecond.</li>
            <li><strong>Elasticsearch (Inverted Index)</strong>: Indexes text fields to serve fast search queries.</li>
        </ul>
    `,
    q5: `
        <h2>Q5. Algorithm and Implementation</h2>
        <p>To view our complete Python code implementations, please open our project script file: 
        <a href="Q5_algorithm_implementation.py" target="_blank">Q5_algorithm_implementation.py</a></p>
        <h3>Simulated Algorithms:</h3>
        <ol>
            <li><strong>Tag-Based Recommendations</strong>: Calculates overlap scores using Jaccard Similarity: <code>Jaccard = |A ∩ B| / |A ∪ B|</code>.</li>
            <li><strong>Inverted Search Index</strong>: Monospace token mapping showing text matching without using linear database scans.</li>
            <li><strong>OpenGraph Metadata Scraper</strong>: Scrapes HTML page structures using regular expressions.</li>
            <li><strong>Trending Score Engine</strong>: Implements popularity calculations applying time-decay: <code>Score = Clicks / (Age + 2)^1.5</code>.</li>
        </ol>
    `,
    q6: `
        <h2>Q6. Scalability & Fault Tolerance</h2>
        <h3>1. Database Sharding</h3>
        <p>We shard MongoDB collections horizontally using the sharding key <code>user_id</code>. This isolates query ranges and ensures user-specific data is stored on a single node, preventing cross-shard lookups.</p>
        <h3>2. Handling Faults</h3>
        <ul>
            <li><strong>Indexing Delays</strong>: Kafka buffers messages, preserving logs during downstream indexing worker outages.</li>
            <li><strong>Sync Conflicts</strong>: Resolved using a Last-Write-Wins (LWW) timestamp strategy and sequence numbers tracked in Redis.</li>
            <li><strong>ML Recommendation Outages</strong>: The API Gateway catches timeout failures and falls back to cached trending lists in Redis, ensuring service continuity.</li>
        </ul>
    `
};

function loadStudyGuide() {
    const qKey = document.getElementById('guide-select').value;
    const html = studyGuides[qKey] || '<p>Error loading guide.</p>';
    document.getElementById('guide-display').innerHTML = html;
}

// Run render calls on load
window.addEventListener('DOMContentLoaded', async () => {
    await initializeData();
    runCapacityCalculator();
    loadStudyGuide();
});

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/bookmarkhub';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '.'))); // Serves static files in root (index.html, style.css, app.js)

// Connect to MongoDB
mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('MongoDB connected successfully at', MONGO_URI);
    seedDatabase();
  })
  .catch(err => {
    console.error('MongoDB connection error:', err);
  });

// Schema Declarations
const BookmarkSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  url: { type: String, required: true },
  title: { type: String, required: true },
  desc: { type: String, default: '' },
  image: { type: String, default: null },
  tags: [{ type: String }],
  folder: { type: String, default: 'all' },
  status: { type: String, default: 'active' },
  domain: { type: String, required: true },
  creator: { type: String, default: 'user' },
  createdAt: { type: Date, default: Date.now }
});

const FolderSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  createdAt: { type: Date, default: Date.now }
});

const FollowSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  createdAt: { type: Date, default: Date.now }
});

const Bookmark = mongoose.model('Bookmark', BookmarkSchema);
const Folder = mongoose.model('Folder', FolderSchema);
const Follow = mongoose.model('Follow', FollowSchema);

// Initial Database Seeding Helper
async function seedDatabase() {
  try {
    // 1. Seed Bookmarks
    const bookmarkCount = await Bookmark.countDocuments();
    if (bookmarkCount === 0) {
      const defaultBookmarks = [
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
      await Bookmark.insertMany(defaultBookmarks);
      console.log('Seeded database with default bookmarks.');
    }

    // 2. Seed Folders
    const folderCount = await Folder.countDocuments();
    if (folderCount === 0) {
      const defaultFolders = [{ name: 'ai' }, { name: 'dev' }, { name: 'design' }];
      await Folder.insertMany(defaultFolders);
      console.log('Seeded database with default folders.');
    }

    // 3. Seed Follows
    const followCount = await Follow.countDocuments();
    if (followCount === 0) {
      const defaultFollows = [{ username: 'janedoe' }, { username: 'bobsmith' }];
      await Follow.insertMany(defaultFollows);
      console.log('Seeded database with default follows.');
    }
  } catch (err) {
    console.error('Seeding database failed:', err);
  }
}

// Background Scraping Engine
async function scrapeMetadata(url) {
  try {
    const response = await fetch(url, {
      headers: { 
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' 
      },
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const html = await response.text();

    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const ogTitleMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
                         html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
    const ogDescMatch = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i) ||
                        html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i);
    const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
                      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
    const ogImageMatch = html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
                         html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i);

    const title = (ogTitleMatch ? ogTitleMatch[1] : (titleMatch ? titleMatch[1] : '')).trim();
    const desc = (ogDescMatch ? ogDescMatch[1] : (descMatch ? descMatch[1] : '')).trim();
    const image = ogImageMatch ? ogImageMatch[1] : null;

    return { 
      title: title || null, 
      desc: desc || null, 
      image: image || null 
    };
  } catch (err) {
    console.error(`Metadata scraping failed for URL (${url}):`, err.message);
    return null;
  }
}

// REST API Endpoints

// 1. GET Bookmarks
app.get('/api/bookmarks', async (req, res) => {
  try {
    const list = await Bookmark.find().sort({ createdAt: -1 });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. POST Bookmarks (with 202 Accepted & Async Worker Crawler execution)
app.post('/api/bookmarks', async (req, res) => {
  try {
    const { id, url, title, tags, folder, domain, creator } = req.body;
    
    // Save placeholder bookmark with status "ingesting"
    const newBookmark = new Bookmark({
      id: id || `bm_${Date.now()}`,
      url,
      title: title || 'Scraping Metadata...',
      desc: 'Retrieving page description and scraping OpenGraph components...',
      image: null,
      tags: tags || [],
      folder: folder || 'all',
      status: 'ingesting',
      domain: domain || new URL(url).hostname || 'web-link',
      creator: creator || 'user'
    });

    await newBookmark.save();

    // Respond immediately with 202 Accepted
    res.status(202).json(newBookmark);

    // Kick off async background scrape process (decoupled worker simulator)
    setTimeout(async () => {
      console.log(`[Worker] Started metadata scraping for bookmark ID: ${newBookmark.id}`);
      
      // Update state to indexing
      await Bookmark.updateOne({ id: newBookmark.id }, { status: 'indexing' });

      // Run crawler
      const scraped = await scrapeMetadata(url);
      
      const updateData = { status: 'active' };
      if (scraped) {
        if (scraped.title) updateData.title = scraped.title;
        if (scraped.desc) updateData.desc = scraped.desc;
        if (scraped.image) updateData.image = scraped.image;
      } else {
        updateData.desc = `Extracted details saved successfully. Active link host reference: ${newBookmark.domain}.`;
      }

      await Bookmark.updateOne({ id: newBookmark.id }, updateData);
      console.log(`[Worker] Finalized metadata updates for bookmark ID: ${newBookmark.id}`);
    }, 4000); // 4-second delay simulates Kafka ingestion and worker process execution

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. DELETE Bookmarks
app.delete('/api/bookmarks/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await Bookmark.deleteOne({ id });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: 'Bookmark not found' });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. GET Folders/Collections
app.get('/api/folders', async (req, res) => {
  try {
    const list = await Folder.find();
    res.json(list.map(f => f.name));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. POST Folders/Collections
app.post('/api/folders', async (req, res) => {
  try {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Folder name is required' });
    
    const newFolder = new Folder({ name: name.toLowerCase() });
    await newFolder.save();
    res.status(201).json(newFolder);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Folder already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// 6. GET Follows
app.get('/api/follows', async (req, res) => {
  try {
    const list = await Follow.find();
    res.json(list.map(f => f.username));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. POST Follows
app.post('/api/follows', async (req, res) => {
  try {
    const { username } = req.body;
    if (!username) return res.status(400).json({ error: 'Username is required' });

    const newFollow = new Follow({ username: username.toLowerCase().replace('@', '') });
    await newFollow.save();
    res.status(201).json(newFollow);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Already following this user' });
    }
    res.status(500).json({ error: err.message });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`BookmarkHub Backend running at http://localhost:${PORT}`);
  console.log(`Frontend served statically at http://localhost:${PORT}`);
  console.log(`=======================================================`);
});

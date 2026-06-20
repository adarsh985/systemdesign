"""
BookmarkHub Core System Simulations
-----------------------------------
This file contains the Python implementations for the four core features of BookmarkHub:
1. Tag-Based Recommendation System (using Jaccard Similarity)
2. Bookmark Search System (using an Inverted Index simulation)
3. Metadata Extraction Service (using HTML parsing)
4. Trending Bookmark Detection (using a dynamic popularity decay algorithm)


These implementations are designed to be clean, self-contained, easy to execute,
and straightforward for students to explain during system design presentations.
"""

import math
import re
import time
from collections import defaultdict


# ==============================================================================
# 1. TAG-BASED RECOMMENDATION SYSTEM
# ==============================================================================
class TagRecommendationSystem:
    """
    Implements a recommendation engine based on Jaccard Similarity.
    Jaccard Similarity measures user taste by comparing overlaps in interest tags:
        Jaccard(A, B) = Size(A ∩ B) / Size(A ∪ B)
    """

    def __init__(self):
        # Maps user_id -> set of tags they have used or marked as interests
        self.user_profiles = {}
        # Maps bookmark_id -> set of tags associated with that bookmark
        self.bookmark_catalog = {}

    def register_user(self, user_id, tags):
        self.user_profiles[user_id] = set(tags)

    def register_bookmark(self, bookmark_id, tags):
        self.bookmark_catalog[bookmark_id] = set(tags)

    def calculate_similarity(self, set_a, set_b):
        """Calculates Jaccard Similarity coefficient."""
        if not set_a or not set_b:
            return 0.0
        intersection = len(set_a.intersection(set_b))
        union = len(set_a.union(set_b))
        return intersection / union

    def recommend_bookmarks(self, target_user_id, top_n=3):
        """
        Recommends bookmarks for a user by scoring overlap between
        the user's interest tags and individual bookmark tags.
        """
        user_tags = self.user_profiles.get(target_user_id, set())
        if not user_tags:
            return []

        scores = []
        for bookmark_id, bookmark_tags in self.bookmark_catalog.items():
            similarity = self.calculate_similarity(user_tags, bookmark_tags)
            scores.append((bookmark_id, similarity))

        # Sort recommendations by similarity score in descending order
        scores.sort(key=lambda x: x[1], reverse=True)
        return scores[:top_n]


# ==============================================================================
# 2. BOOKMARK SEARCH SYSTEM
# ==============================================================================
class InvertedIndexSearch:
    """
    Simulates full-text search indexing used in databases like Elasticsearch.
    Matches text strings by mapping terms directly to document lists.
    """

    def __init__(self):
        # Inverted index: maps term -> set of document IDs
        self.index = defaultdict(set)
        # Raw bookmark collection: maps document ID -> document details
        self.documents = {}

    def _tokenize(self, text):
        """Splits, normalizes, and sanitizes text into words."""
        clean_text = re.sub(r"[^\w\s]", "", text.lower())
        return clean_text.split()

    def index_document(self, doc_id, title, description, tags):
        """Indexes a bookmark document's fields."""
        self.documents[doc_id] = {
            "title": title,
            "description": description,
            "tags": tags,
        }
        # Gather all text associated with this bookmark document
        combined_text = f"{title} {description} {' '.join(tags)}"

        # Tokenize and populate the inverted index
        for term in self._tokenize(combined_text):
            self.index[term].add(doc_id)

    def search(self, query):
        """
        Executes a multi-term lookup in the inverted index, returning
        ranked matching documents (scored by count of term hits).
        """
        query_terms = self._tokenize(query)
        if not query_terms:
            return []

        doc_hits = defaultdict(int)
        for term in query_terms:
            if term in self.index:
                for doc_id in self.index[term]:
                    doc_hits[doc_id] += 1  # Score increments for every hit

        # Rank matches by score in descending order
        sorted_results = sorted(
            doc_hits.items(), key=lambda x: x[1], reverse=True
        )
        return [
            {
                "doc_id": doc_id,
                "score": score,
                "document": self.documents[doc_id],
            }
            for doc_id, score in sorted_results
        ]


# ==============================================================================
# 3. METADATA EXTRACTION SERVICE
# ==============================================================================
class MetadataExtractor:
    """
    Simulates raw HTML scraping of links to extract OpenGraph attributes.
    Extracts tags like <title>, <meta property="og:title">, and description.
    """

    def extract_metadata(self, html_content):
        """
        Parses raw HTML text using regex patterns to find headers
        and standard metadata fields.
        """
        metadata = {
            "title": "Untitled",
            "og_title": None,
            "og_description": None,
            "og_image": None,
        }

        # 1. Capture HTML page title tag
        title_match = re.search(
            r"<title>(.*?)</title>", html_content, re.IGNORECASE
        )
        if title_match:
            metadata["title"] = title_match.group(1).strip()

        # 2. Capture OpenGraph title
        og_title_match = re.search(
            r'<meta\s+[^>]*property=["\']og:title["\'][^>]*content=["\'](.*?)["\']',
            html_content,
            re.IGNORECASE,
        )
        if og_title_match:
            metadata["og_title"] = og_title_match.group(1).strip()

        # 3. Capture OpenGraph description
        og_desc_match = re.search(
            r'<meta\s+[^>]*property=["\']og:description["\'][^>]*content=["\'](.*?)["\']',
            html_content,
            re.IGNORECASE,
        )
        if og_desc_match:
            metadata["og_description"] = og_desc_match.group(1).strip()

        # 4. Capture OpenGraph image
        og_img_match = re.search(
            r'<meta\s+[^>]*property=["\']og:image["\'][^>]*content=["\'](.*?)["\']',
            html_content,
            re.IGNORECASE,
        )
        if og_img_match:
            metadata["og_image"] = og_img_match.group(1).strip()

        return metadata


# ==============================================================================
# 4. TRENDING BOOKMARK DETECTION
# ==============================================================================
class TrendingEngine:
    """
    Calculates bookmark popularity trending scores.
    Uses Hacker News / Reddit-style time-decay mathematical algorithms:
        Score = Clicks / (Age + 2) ^ Gravity
    This scores items higher if clicked recently, letting older items decay.
    """

    def __init__(self, gravity=1.8):
        self.gravity = gravity
        # Maps bookmark_id -> click count
        self.clicks = defaultdict(int)
        # Maps bookmark_id -> creation Unix timestamp
        self.creation_times = {}

    def register_bookmark(self, bookmark_id, creation_timestamp):
        self.creation_times[bookmark_id] = creation_timestamp

    def record_click(self, bookmark_id):
        self.clicks[bookmark_id] += 1

    def calculate_trending_score(self, bookmark_id, current_time):
        """Calculates popularity score applying gravity time-decay."""
        total_clicks = self.clicks[bookmark_id]
        created_at = self.creation_times.get(bookmark_id, current_time)

        # Convert age difference to hours
        age_in_hours = (current_time - created_at) / 3600.0

        # Hacker News algorithm formula
        score = total_clicks / math.pow((age_in_hours + 2.0), self.gravity)
        return score

    def get_trending_feed(self, top_n=3):
        """Sorts all bookmarks by active trending score."""
        current_time = time.time()
        scores = []

        for bookmark_id in self.creation_times.keys():
            score = self.calculate_trending_score(bookmark_id, current_time)
            scores.append((bookmark_id, score))

        # Sort descending by trend score
        scores.sort(key=lambda x: x[1], reverse=True)
        return scores[:top_n]


# ==============================================================================
# DEMONSTRATION RUN
# ==============================================================================
if __name__ == "__main__":
    print("--- Running BookmarkHub Core System Demonstrations ---\n")

    # 1. Test Recommendation System
    rec_sys = TagRecommendationSystem()
    rec_sys.register_user("johndoe", ["ai", "python", "cloud"])
    rec_sys.register_bookmark("b1", ["ai", "deep-learning"])  # Highly relevant
    rec_sys.register_bookmark("b2", ["cooking", "desserts"])  # Irrelevant
    rec_sys.register_bookmark("b3", ["python", "cloud", "aws"])  # Highly relevant
    print("1. Recommendations for johndoe:")
    for b_id, score in rec_sys.recommend_bookmarks("johndoe"):
        print(f"   Bookmark ID: {b_id} (Jaccard Score: {score:.2f})")

    # 2. Test Search Index
    search_sys = InvertedIndexSearch()
    search_sys.index_document(
        "doc1",
        "Introduction to Python",
        "An introductory guide to scripting",
        ["coding", "basics"],
    )
    search_sys.index_document(
        "doc2",
        "Advanced Cloud Architecture on AWS",
        "Building scalable databases on Amazon clouds",
        ["cloud", "architecture"],
    )
    print("\n2. Search Results for query 'Python coding':")
    results = search_sys.search("Python coding")
    for r in results:
        print(
            f"   Match Doc: {r['doc_id']} | Score: {r['score']} | Title: {r['document']['title']}"
        )

    # 3. Test Metadata Scraper
    mock_html = """
    <html>
        <head>
            <title>Vite App Starter</title>
            <meta property="og:title" content="Fast Frontend Tools with Vite" />
            <meta property="og:description" content="Build simple static web interfaces in seconds." />
            <meta property="og:image" content="https://vitejs.dev/logo.png" />
        </head>
        <body>Vite Starter Documentation</body>
    </html>
    """
    scraper = MetadataExtractor()
    metadata = scraper.extract_metadata(mock_html)
    print("\n3. Extracted OpenGraph Metadata:")
    for k, v in metadata.items():
        print(f"   {k}: {v}")

    # 4. Test Trending Engine
    trending = TrendingEngine(gravity=1.5)
    now = time.time()

    # Register bookmarks created: 1 hour ago vs 12 hours ago
    trending.register_bookmark("new_post", now - 3600)  # 1 hour ago
    trending.register_bookmark("old_post", now - 43200)  # 12 hours ago

    # Simulate clicks (clicks happen over time)
    trending.record_click("new_post")
    trending.record_click("new_post")  # 2 clicks on new post
    for _ in range(10):
        trending.record_click(
            "old_post"
        )  # 10 clicks on old post, but it is much older!

    print("\n4. Top Trending Bookmarks:")
    for b_id, score in trending.get_trending_feed(top_n=2):
        print(
            f"   Bookmark ID: {b_id} (Calculated Time-Decay Score: {score:.4f})"
        )

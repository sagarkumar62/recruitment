# Redrob AI Recruiter - Candidate Discovery & Ranking System

[![Deploy to Render](https://render.com/images/deploy-to-render.button.svg)](https://render.com/deploy?repo=https://github.com/sagarkumar62/recruitment)

Redrob AI Recruiter is an intelligent, high-performance candidate search and ranking platform. It replaces rigid keyword matching with semantic title understanding, quantitative skill analysis, and multi-dimensional engagement signal scoring. 

The system is designed to rank candidates the way a great recruiter would, resolving talent Discovery across a dataset of **100,000 profiles** in sub-second times.

---

## 🚀 Key Features

*   **Dual Sourcing Modes (Zero-Configuration Fallback)**:
    *   **Online Mode**: Connects to a Flask backend served from memory offsets to query all **100,000 candidates** (~465MB) with direct disk seek times under **3 ms**.
    *   **Offline Mode**: Falls back automatically to running the search, ranking, and scoring engine **entirely in client-side JavaScript** over a subset of 1,000 candidates, bypassing CORS restrictions when the HTML page is opened directly from your file explorer.
*   **Recruiter Sourcing Strategy Configurator**: Dynamic weights sliders allowing recruiters to adjust priorities in real-time (Role Relevance, Skills Match, Experience Fit, Behavioral Signals).
*   **Multi-Dimensional Recruiter Scoring**:
    *   **Role Fit (40%)**: Current/past title match using token-overlap and synonym clusters (e.g. mapping "ml engineer" to "data scientist").
    *   **Skills Match (30%)**: Matches required/preferred skills weighted by proficiency, endorsement logs, and platform skill assessment scores.
    *   **Experience Fit (15%)**: Compares candidate experience against requirements, adding penalties for experience deficits and warning flags for overqualification.
    *   **Behavioral Fit (15%)**: Real-time platform signals (notice period, open to work, responsiveness rate, average response speed, interview completion, and code contributions).
*   **Detailed AI Profiler Drawer**: Instantly loads visual radial match scores, career progression timelines, skills competence bars, and auto-generated interview justifications and recommended questions.
*   **Constraint Checking**: Automated alerts for salary expectation budget caps, notice period constraints, and work-mode location requirements.

---

## 🛠️ Technology Stack

*   **Frontend**: Vanilla HTML5, CSS3 (Glassmorphism, animations, dark mode variables), Vanilla ES6 JavaScript (client-side matching and SVG radial indicators).
*   **Backend**: Python 3, Flask 3, custom file offset indexer (no external DB dependencies, sub-1GB memory footprint).
*   **Environment**: Windows Batch launcher (`run.bat`).

---

## 📦 Project Structure

```text
recruiter-ai/
├── backend/
│   ├── app.py             # Flask API server
│   ├── engine.py          # Python candidate ranking engine
│   └── jobs.json          # Job sourcing profiles storage
├── frontend/
│   ├── index.html         # Recruiter workspace layout
│   ├── index.css          # Glassmorphic styling system
│   ├── index.js           # Client-side API caller & JS ranking engine
│   └── candidates_subset.js # Local JS candidate database (1,000 records)
├── .gitignore             # Git ignore file
├── README.md              # Documentation
└── run.bat                # Automated batch launcher
```

---

## ⚡ Performance Metrics

Benchmarked on a database of **100,000 profiles**:

| Metric | Time | Description |
| :--- | :--- | :--- |
| **Indexing Speed** | **6.03 seconds** | Loads and maps byte offsets for 100,000 records on startup. |
| **Disk Detail Seek** | **3.01 ms** | Seeking full profile JSON strings directly from disk. |
| **Search & Sourcing** | **526 ms - 735 ms** | Executing full rank and scoring for query requirements. |

---

## 💻 Quick Start & Setup

### Option A: Serverless Static Run (Instant Local Sourcing)
1. Go to the `frontend/` folder.
2. Double-click **`index.html`** to open it directly in Chrome, Edge, or Firefox.
3. The dashboard will load in **Offline Mode** utilizing the local 1,000 candidate database.

### Option B: Flask Server Run (Full 100,000 Sourcing)
1. Go to the project root folder.
2. Double-click or run **`run.bat`** in your command line.
3. The launcher will check configurations, install Flask if missing, and boot the server at `http://127.0.0.1:5000/`.

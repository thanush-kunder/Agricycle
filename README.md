# AgriCycle 🌾♻️
> **Turning Agricultural Waste into Valuable Resources**

AgriCycle is a location-aware web exchange connecting agricultural waste generators (farmers) with waste utilizers (industries, mushroom growers, composting units). The platform leverages proximity-based matching, deep learning verification, and conversational AI guidance to promote a sustainable circular economy.

---

## 👥 Project Team (CEC/CSE/2026-27/ P-44)
* **Thanush (4CB24CS164)** — Backend Architecture, Database, Authentication (Lead)
* **Shreya (4CB24CS141)** — Matching Algorithms & Geospatial Proximity (Haversine)
* **Samarth (4CB24CS126)** — AI Chatbot & CNN Image Verification
* **Tanisha (4CB24CS160)** — Frontend UI/UX & Responsive Dashboards 
* **Faculty Guide:** Ms. Verdine Saviola Noronha

---

## 🛠️ Technology Stack
* **Primary Frontend:** HTML5, CSS3, Vanilla JavaScript (`AgriCycle-Multipage/`), Leaflet (Maps) — served directly by Express on port `5000`
* **Backend:** Node.js, Express.js, JWT (Authentication), Multer (Image Uploads)
* **Database & Storage:** MongoDB (Mongoose), with automatic local JSON fallback (`server/data/store.json`) when offline
* **AI & Algorithms:** Python (FastAPI, Pillow, NumPy) optional microservice + Google Gemini / Heuristic Analysis, Haversine Proximity Formula

---

## 📂 Project Architecture
```text
agricycle/
├── AgriCycle-Multipage/  # Primary submitted frontend (served by Node/Express at /)
├── server/               # Node.js + Express REST API + static frontend host
├── ai-service/           # Optional Python FastAPI AI microservice
└── client/               # Legacy React UI prototype (inactive; kept for reference only)
```

---

## 🚀 Getting Started (Single Recommended Setup)

### Prerequisites
* [Node.js (v18+)](https://nodejs.org/)
* [MongoDB](https://www.mongodb.com/) (Atlas or local instance — optional; falls back to persistent local JSON store `server/data/store.json`)
* [Python (v3.10+)](https://www.python.org/) *(optional, only needed if running `ai-service` separately)*

### 1. Configure & Start Backend + Primary Frontend (`server` + `AgriCycle-Multipage`)
The Node.js server serves both the REST API (`/api/*`) and the primary `AgriCycle-Multipage/` frontend on the same port (`5000`).
```bash
cd server
npm install
cp .env.example .env   # Configure MONGO_URI, JWT_SECRET (required in production), and ALLOWED_ORIGINS
npm start              # Or `npm run dev` for auto-reload with nodemon
```
Once running, open **http://localhost:5000** in your browser.

### 2. (Optional) Start Python AI Microservice (`ai-service`)
If omitted, the Node backend uses its configured Gemini API / local fallback directly.
```bash
cd ai-service
pip install -r requirements.txt
cp .env.example .env
uvicorn main:app --reload --port 8000
```

> **Note on `client/`:** The `client/` folder is an early React prototype using mock data and is **not** part of the active build or deployment. Use `http://localhost:5000` (`AgriCycle-Multipage/`) for all testing and evaluation.

### 3. Running Test Suites
```bash
# Server unit & API route tests
cd server
npm test

# Consolidated integration & team mode tests
node test/test_consolidated_integration.js
node test/test_marketplace_chatbot_integration.js

# AI Microservice test suite (requires ai-service dependencies installed)
cd ../ai-service
python test_ai_service.py
```

### 4. AI Chatbot Team Setup
For detailed setup instructions on running the AI chatbot locally or connecting to a shared backend, see [server/CHATBOT_SETUP_GUIDE.md](server/CHATBOT_SETUP_GUIDE.md).

---

## 🌿 Contribution & Git Guidelines
1. **Never commit directly to `main`**.
2. Create a feature branch for your work: `git checkout -b feature/<feature-name>`.
3. Open a Pull Request on GitHub and request review before merging.
4. Keep `.env` files untracked.

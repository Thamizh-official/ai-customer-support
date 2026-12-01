# AI Customer Support Agent (FAISS RAG + Flask)

![Python](https://img.shields.io/badge/Python-Flask-3776AB?logo=python&logoColor=white)
![Vector Search](https://img.shields.io/badge/Vector%20Store-FAISS%20%2F%20NumPy-00ADD8)
![LLM](https://img.shields.io/badge/LLM-Gemini%202.5%20Flash%20(Optional)-8E75B2)
![Port](https://img.shields.io/badge/Port-5003-10b981)

A 4-in-1 retail apparel customer support platform combining **Retrieval-Augmented Generation (RAG)**, **FAISS vector search**, interactive **order & return workflows**, and an **Admin Analytics & Knowledge Base portal**—all served from a single Flask application.

---

## Highlights

- **Hybrid RAG Pipeline (`rag_pipeline.py`)**:
  - Encodes `data/knowledge_base.json` using a custom 256-dimensional TF-IDF `LightweightEmbedder` with stopword suppression and persists `vocab.json` + `faiss_store.index`.
  - Uses **`faiss.IndexFlatIP`** when `faiss-cpu` is installed and transparently falls back to a **NumPy cosine-similarity engine** if FAISS is unavailable.
  - **Dual Response Mode**: Operates 100% locally via deterministic RAG retrieval by default, or enhances answers with **Google Gemini (`gemini-2.5-flash`)** when `GEMINI_API_KEY` is provided.
- **4-in-1 Web Interface (`templates/index.html`)**:
  1. **Login Screen** (`/`) — Role-based quick entry (`admin` email routes to Admin Dashboard; customer email routes to Chat).
  2. **Customer Support Chat** (`/chat`) — Instant FAQ answers, guided return workflows (`Yes, guide me` / `No, thanks`), quick-reply chips, live order tracking (`ORD-78921`, `ORD-54210`, `ORD-33190`), return scheduling, and human callback requests.
  3. **Admin Analytics Dashboard** (`/admin`) — Chart.js query volume & category charts, live chat log history, customer directory, feedback ratings, and live AI model/threshold settings.
  4. **Knowledge Base Manager** (`/admin/knowledge`) — Searchable, paginated FAQ CRUD that automatically updates `data/knowledge_base.json` and rebuilds the FAISS index on every create/edit/delete.

---

## Stack

- **Backend**: Python, Flask, `python-dotenv`
- **Retrieval & Vectors**: `faiss-cpu` (optional, NumPy fallback), `numpy`, custom TF-IDF embedder
- **LLM Integration**: `google-genai` (`gemini-2.5-flash`, optional)
- **Frontend**: Vanilla HTML/CSS/JS, Chart.js, Font Awesome, Plus Jakarta Sans

---

## Directory Structure

```text
ai-customer-support/
├── app.py                   # Flask server, auth/orders/returns/analytics/KB REST APIs
├── rag_pipeline.py          # LightweightEmbedder, FAISS/NumPy RAG & KB persistence
├── launch.pyw               # Windowless Python launcher
├── data/
│   └── knowledge_base.json  # Store policies, shipping, returns & product FAQs
├── templates/
│   └── index.html           # 4-screen SPA template
├── static/
│   ├── script.js            # Chat interactions, Chart.js dashboards & KB CRUD UI
│   └── style.css            # Responsive UI styling
├── faiss_store.index        # Generated FAISS flat inner-product index
├── vocab.json               # Saved TF-IDF vocabulary & IDF weights
├── .env                     # Environment configuration (GEMINI_API_KEY)
└── run.bat                  # Windows launcher (sets PORT=5003)
```

---

## Configuration

Create or update `.env` in the project root:

```env
GEMINI_API_KEY=your_gemini_api_key_here
PORT=5003
```

> **Note:** `GEMINI_API_KEY` is optional. Leaving it blank runs the app in **Local FAISS/NumPy RAG** mode without external API calls.

---

## Setup & Run

### Using Python Directly

```powershell
# Install core dependencies (faiss-cpu and google-genai are optional enhancements)
pip install flask numpy python-dotenv faiss-cpu google-genai

# Start the Flask server (defaults to port 5003)
python app.py
```

Open **`http://localhost:5003`** (or `/chat`, `/admin`, `/admin/knowledge`).

### Using Windows Launcher

Double-click **`run.bat`** (or **`run_app.bat`**) to launch on port `5003` and open `http://127.0.0.1:5003`.

---

## Key API Endpoints

| Endpoint | Methods | Purpose |
| :--- | :--- | :--- |
| `/api/chat` | `POST` | Query the FAISS/Gemini RAG pipeline |
| `/api/knowledge` | `GET`, `POST` | Search/paginate KB docs or add & reindex a new entry |
| `/api/knowledge/<id>` | `PUT`, `DELETE` | Update or remove a KB entry and refresh vectors |
| `/api/orders/<order_id>` | `GET` | Fetch order status and fulfillment timeline |
| `/api/returns/create` | `POST` | Schedule a return pickup (`RET-2026-...`) |
| `/api/support/callback` | `POST` | Request a human specialist callback |
| `/api/stats`, `/api/chat-logs`, `/api/users`, `/api/feedback`, `/api/settings` | `GET` / `POST` | Admin dashboard metrics, logs, ratings, and runtime AI settings |

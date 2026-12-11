# SeatSync — Event Ticketing API & AI Booking Copilot

**SeatSync** is a full-stack, double-booking-proof event and movie ticket-booking platform with an integrated AI Booking Copilot. It is built in two phases plus a unified **Vite + React + Tailwind CSS** frontend:

1. **Phase 1 — SeatSync Booking API:** Production-grade FastAPI backend with PostgreSQL row-level locking, Redis 10-minute seat holds, JWT auth, idempotent async payments, and organizer controls.
2. **Phase 2 — SeatSync AI Booking Copilot:** Natural-language booking agent with Hybrid RAG over venue policies, Human-in-the-Loop (HITL) refund approvals, an MCP server, Agent-to-Agent (A2A) support handoff, and prompt-injection safety guardrails.
3. **Unified Frontend:** Separate Login/Sign Up pages, Organizer Dashboard (event publishing, custom seat categories, customer booking management, end-bookings control), and Customer Dashboard (event discovery, interactive seat map, bookings manager, and AI Copilot chat).

---

## System Architecture

```mermaid
flowchart LR
    UI[Vite + React + Tailwind UI] --> API[FastAPI App]
    API --> RL[Redis Rate Limiter]
    API --> Auth[JWT Auth & Roles]
    API --> Holds[Redis Seat Holds 10m TTL]
    API --> DB[(PostgreSQL + SELECT FOR UPDATE)]
    API --> Pay[Async Payment Provider + Idempotency]
    API --> Agent[AI Booking Agent]
    Agent --> RAG[Hybrid RAG: Policies & FAQs]
    Agent --> HITL[HITL Refund Approval]
    Agent --> A2A[A2A Support Handoff]
    MCP[SeatSync MCP Server] --> DB
    MCP --> Holds
```

---

## Phase 1: SeatSync Booking API

### Key Features
* **Double-Booking Prevention:**
  1. **Redis Seat Holds (`600s` TTL):** Selecting a seat acquires an atomic `SET NX EX` lock in Redis.
  2. **PostgreSQL Row Locks (`SELECT ... FOR UPDATE`):** Checkout locks the seat row inside a database transaction before confirming.
* **Idempotent Async Payments:** Payment calls (`app/services/payment.py`) use explicit timeouts, retries, and `idempotency_key` deduplication so network retries never double-charge.
* **Role-Based Access Control (JWT + bcrypt):** Separate `customer` and `organiser` roles.
* **Rate Limiting & Structured Logging:** IP-based Redis rate limiting and JSON logs via `structlog`.

### Phase 1 Workflows
* **Organizer Workflow:**
  1. Sign up / log in as `organiser`.
  2. Create a venue (`POST /venues`) and publish an event (`POST /events`) with custom seat categories and prices (e.g., VIP, Standard, Balcony).
  3. View published events (`GET /events/organiser/mine`), customer bookings (`GET /events/{id}/bookings`), and sales/revenue (`GET /events/{id}/sales`).
  4. Book seats on behalf of customers (`POST /bookings/organiser-book`), cancel bookings (`POST /bookings/{id}/cancel`), or close bookings (`POST /events/{id}/close-bookings`).
* **Customer Workflow:**
  1. Sign up / log in as `customer`.
  2. Browse events (`GET /events`) and inspect the live seat map (`GET /events/{id}/seats`).
  3. Hold a seat (`POST /bookings/hold/{seat_id}`) for 10 minutes.
  4. Complete checkout (`POST /bookings/checkout`) with an `idempotency_key`, or cancel a confirmed booking (`POST /bookings/{id}/cancel`).

---

## Phase 2: SeatSync AI Booking Copilot

### Key Features
* **Unified LLM Layer (`app/ai/llm.py`):** Supports Cloud (OpenAI-compatible), local **Ollama**, and an offline deterministic fallback, with token/cost/latency tracing and a hand-written tool-calling loop.
* **Hybrid RAG (`app/ai/rag.py`):** Chunks `data/policies.md` and runs hybrid keyword + TF-IDF cosine search with reranking. Returns cited answers (`[policy-1: ...]`) and **explicitly refuses** out-of-domain questions.
* **Stateful Booking Agent (`app/ai/agent.py`):**
  * Maintains per-thread conversation memory.
  * Places 10-minute seat holds from plain-language requests.
  * **Human-in-the-Loop (HITL) Refunds:** Pauses before processing refunds and generates an `approval_id` that must be approved or rejected via `POST /ai/approve-refund`.
* **MCP Server (`app/ai/mcp_server.py`):** Stdio JSON-RPC 2.0 server exposing `search_events`, `hold_seat`, and `booking_status` for Claude Code / Claude Desktop.
* **A2A Handoff (`app/ai/a2a.py`):** Escalates support requests from the Booking Agent to a Support Agent with a generated ticket ID (`SUP-...`).
* **Safety (`app/ai/safety.py`):** Prompt-injection detection and PII redaction (emails/card numbers).

---

## Project Structure

```text
SeatSync/
├── app/
│   ├── ai/                 # LLM layer, Hybrid RAG, Agent, MCP server, A2A, Safety
│   ├── models/             # SQLAlchemy ORM models (User, Venue, Event, Seat, Booking)
│   ├── routers/            # FastAPI routers (auth, venues, events, bookings, ai)
│   ├── schemas/            # Pydantic v2 request/response schemas
│   ├── services/           # Auth/JWT, Redis holds & rate limits, async payment
│   ├── config.py           # Pydantic settings
│   ├── database.py         # SQLAlchemy engine & session
│   └── main.py             # FastAPI entrypoint & static frontend mount
├── alembic/                # Database migrations
├── data/policies.md        # Venue policies & FAQs for RAG
├── frontend/               # Vite + React + Tailwind CSS application
├── tests/                  # Pytest suite (Phase 1 + Phase 2)
├── docker-compose.yml      # Postgres + Redis + FastAPI
├── Dockerfile
└── requirements.txt
```

---

## Quick Start

### 1. Run with Docker Compose (Recommended)
```powershell
docker compose up --build
```
* **Unified Web App:** `http://localhost:8000/`
* **Swagger API Docs:** `http://localhost:8000/docs`
* **Health Check:** `http://localhost:8000/health`

### 2. Local Development & Tests
```powershell
# Backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
python -m pytest -v

# Frontend (dev server with API proxy)
cd frontend
npm install
npm run dev
```

### 3. Optional Environment Variables (`.env`)
No API keys are required to run locally. To enable a cloud LLM, create `.env` from `.env.example` and add:
```env
OPENAI_API_KEY=your-key-here
LLM_MODEL=gpt-4o-mini
```

# SeatSync Booking API (Phase 1)

Double-booking-proof event and movie ticket-booking backend built with **FastAPI**, **PostgreSQL**, **SQLAlchemy**, **Alembic**, and **Redis**.

## Architecture

```mermaid
flowchart LR
    Client[Client / Swagger UI] --> API[FastAPI App]
    API --> RateLimit[Redis Rate Limiter]
    API --> Auth[JWT Auth]
    API --> Holds[Redis Seat Holds 10m TTL]
    API --> DB[(PostgreSQL + Row Locks)]
    API --> Pay[Async Payment Provider + Idempotency]
```

## Quick Start (Docker)

```bash
docker compose up --build
```

API docs will be available at `http://localhost:8000/docs` and health check at `http://localhost:8000/health`.

## Local Development & Tests

```bash
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
pytest
```

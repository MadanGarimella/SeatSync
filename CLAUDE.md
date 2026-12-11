# SeatSync Booking API — Engineering Guidelines

## Overview
SeatSync is a double-booking-proof event and movie ticket-booking backend built with FastAPI, PostgreSQL, SQLAlchemy, Alembic, and Redis.

## Conventions
- **API:** FastAPI routers under `app/routers/`, Pydantic v2 schemas under `app/schemas/`, consistent JSON error responses.
- **Database:** SQLAlchemy 2.0 ORM models under `app/models/`, managed via Alembic migrations (`alembic/`).
- **Concurrency:** Never allow double bookings. Use Redis TTL (`600s`) for temporary seat holds and PostgreSQL row-level locks (`SELECT ... FOR UPDATE`) during checkout.
- **Payments:** All payment provider calls must be async, with explicit timeouts, retries, and idempotency keys.
- **Security:** Passwords hashed with bcrypt, JWT-protected routes, CORS configured, secrets in `.env` (never committed).
- **Testing:** Run `pytest` before committing.

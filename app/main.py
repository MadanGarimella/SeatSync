from pathlib import Path
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from app.config import get_settings
from app.database import Base, engine
from app.logging_config import get_logger, setup_logging
from app.routers import ai, auth, bookings, events, venues
from app.services.redis_client import check_rate_limit

setup_logging()
settings = get_settings()
logger = get_logger("seatsync.app")

app = FastAPI(
    title="SeatSync Booking API",
    version="1.0.0",
    description="Double-booking-proof event and movie ticket-booking backend.",
)


@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)
    if engine.dialect.name == "postgresql":
        with engine.begin() as conn:
            conn.execute(
                text(
                    "ALTER TABLE events ADD COLUMN IF NOT EXISTS bookings_closed BOOLEAN NOT NULL DEFAULT FALSE"
                )
            )

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    client_ip = request.client.host if request.client else "unknown"
    if client_ip != "testclient" and not check_rate_limit(client_ip):
        return JSONResponse(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            content={"detail": "Rate limit exceeded. Please try again later."},
        )
    return await call_next(request)


@app.get("/health", tags=["health"])
def health_check():
    return {"status": "ok", "service": "seatsync-api", "environment": settings.ENVIRONMENT}


app.include_router(auth.router)
app.include_router(venues.router)
app.include_router(events.router)
app.include_router(bookings.router)
app.include_router(ai.router)

FRONTEND_DIR = Path(__file__).resolve().parents[1] / "frontend" / "dist"
if FRONTEND_DIR.exists():
    app.mount("/assets", StaticFiles(directory=str(FRONTEND_DIR / "assets")), name="assets")

    @app.get("/", include_in_schema=False)
    def serve_frontend():
        return FileResponse(str(FRONTEND_DIR / "index.html"))

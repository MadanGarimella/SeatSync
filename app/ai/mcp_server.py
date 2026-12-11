"""
SeatSync MCP Server (stdio JSON-RPC 2.0)
Exposes search_events, hold_seat, and booking_status for Claude Code / Claude Desktop.
"""
import json
import sys
from typing import Any
from sqlalchemy import select

from app.database import SessionLocal
from app.models import Booking, Event, Seat, SeatStatus
from app.services.redis_client import acquire_seat_hold


def mcp_search_events(query: str = "") -> list[dict[str, Any]]:
    with SessionLocal() as db:
        events = list(db.scalars(select(Event).order_by(Event.starts_at)))
        q = query.lower().strip()
        return [
            {
                "id": e.id,
                "title": e.title,
                "category": e.category,
                "starts_at": e.starts_at.isoformat(),
                "base_price": float(e.base_price),
            }
            for e in events
            if not q or q in e.title.lower() or q in e.category.lower()
        ]


def mcp_hold_seat(seat_id: int, user_id: int) -> dict[str, Any]:
    with SessionLocal() as db:
        seat = db.get(Seat, seat_id)
        if not seat:
            return {"error": "Seat not found"}
        if seat.status == SeatStatus.BOOKED:
            return {"error": "Seat already booked"}
        acquired, ttl = acquire_seat_hold(seat.event_id, seat.id, user_id)
        return {"acquired": acquired, "seat_id": seat_id, "ttl_seconds": ttl}


def mcp_booking_status(booking_id: int) -> dict[str, Any]:
    with SessionLocal() as db:
        booking = db.get(Booking, booking_id)
        if not booking:
            return {"error": "Booking not found"}
        return {
            "id": booking.id,
            "status": booking.status.value,
            "event_id": booking.event_id,
            "seat_id": booking.seat_id,
            "amount_paid": float(booking.amount_paid),
        }


TOOLS = {
    "search_events": mcp_search_events,
    "hold_seat": mcp_hold_seat,
    "booking_status": mcp_booking_status,
}


def main() -> None:
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        req = json.loads(line)
        req_id = req.get("id")
        method = req.get("method")
        if method == "tools/list":
            result = {"tools": [{"name": name} for name in TOOLS]}
        elif method == "tools/call":
            params = req.get("params", {})
            fn = TOOLS.get(params.get("name"))
            result = fn(**params.get("arguments", {})) if fn else {"error": "Unknown tool"}
        else:
            result = {"ok": True}
        sys.stdout.write(json.dumps({"jsonrpc": "2.0", "id": req_id, "result": result}) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()

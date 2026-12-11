import re
import time
import uuid
from typing import Any
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.a2a import A2AHandoffRequest, handoff_to_support_agent
from app.ai.llm import call_llm
from app.ai.rag import answer_policy_question
from app.ai.safety import check_prompt_injection, redact_pii
from app.logging_config import get_logger
from app.models import Booking, BookingStatus, Event, Seat, SeatStatus
from app.services.redis_client import acquire_seat_hold

logger = get_logger("seatsync.ai.agent")

# In-memory conversation memory & pending human-in-the-loop refund approvals
_CONVERSATION_MEMORY: dict[str, list[dict[str, str]]] = {}
_PENDING_REFUNDS: dict[str, dict[str, Any]] = {}


class AgentResponse(BaseModel):
    thread_id: str
    reply: str
    citations: list[str] = []
    requires_human_approval: bool = False
    approval_id: str | None = None
    a2a_ticket_id: str | None = None
    trace: dict[str, Any] = {}


async def run_booking_agent(
    db: Session,
    user_id: int,
    message: str,
    thread_id: str | None = None,
) -> AgentResponse:
    start = time.perf_counter()
    tid = thread_id or f"thread-{user_id}-{uuid.uuid4().hex[:8]}"
    history = _CONVERSATION_MEMORY.setdefault(tid, [])

    safety = check_prompt_injection(message)
    if not safety.safe:
        return AgentResponse(
            thread_id=tid,
            reply=f"Request blocked by safety guardrails: {safety.reason}",
            trace={"latency_ms": round((time.perf_counter() - start) * 1000, 2), "blocked": True},
        )

    history.append({"role": "user", "content": redact_pii(message)})
    lowered = message.lower()

    # 1. Refund / cancellation -> Human-in-the-loop pause
    if "refund" in lowered or "cancel" in lowered:
        match = re.search(r"(?:booking\s*#?|id\s*)(\d+)", lowered)
        booking_id = int(match.group(1)) if match else None
        if booking_id is None:
            latest = db.scalar(
                select(Booking)
                .where(Booking.user_id == user_id, Booking.status == BookingStatus.CONFIRMED)
                .order_by(Booking.id.desc())
            )
            booking_id = latest.id if latest else None

        if booking_id is None:
            reply = "I couldn't find an active confirmed booking to refund."
            history.append({"role": "assistant", "content": reply})
            return AgentResponse(thread_id=tid, reply=reply)

        approval_id = f"apr-{uuid.uuid4().hex[:8]}"
        _PENDING_REFUNDS[approval_id] = {
            "booking_id": booking_id,
            "user_id": user_id,
            "thread_id": tid,
            "status": "pending",
        }
        reply = (
            f"I've paused before processing the refund for **Booking #{booking_id}**. "
            f"Human approval is required (`approval_id: {approval_id}`). "
            "An organiser or support reviewer can approve it via `/ai/approve-refund`."
        )
        history.append({"role": "assistant", "content": reply})
        return AgentResponse(
            thread_id=tid,
            reply=reply,
            requires_human_approval=True,
            approval_id=approval_id,
            trace={"latency_ms": round((time.perf_counter() - start) * 1000, 2)},
        )

    # 2. Escalation / A2A handoff to Support Agent
    if "human" in lowered or "support" in lowered or "agent" in lowered or "complaint" in lowered:
        handoff = handoff_to_support_agent(
            A2AHandoffRequest(
                user_id=user_id,
                thread_id=tid,
                reason="Customer requested support escalation",
                context_summary=message[:200],
            )
        )
        history.append({"role": "assistant", "content": handoff.message})
        return AgentResponse(
            thread_id=tid,
            reply=handoff.message,
            a2a_ticket_id=handoff.ticket_id,
            trace={"latency_ms": round((time.perf_counter() - start) * 1000, 2)},
        )

    # 3. Policy / FAQ / RAG question
    if any(k in lowered for k in ["policy", "wheelchair", "food", "doors", "vip", "faq"]):
        rag = answer_policy_question(message)
        history.append({"role": "assistant", "content": rag.answer})
        return AgentResponse(
            thread_id=tid,
            reply=rag.answer,
            citations=rag.citations,
            trace={"latency_ms": round((time.perf_counter() - start) * 1000, 2), "rag_refused": rag.refused},
        )

    # 4. Plain-language seat hold
    if "hold" in lowered or "book" in lowered or "seat" in lowered:
        events = list(db.scalars(select(Event).order_by(Event.starts_at)))
        if not events:
            reply = "There are no upcoming events available right now."
            history.append({"role": "assistant", "content": reply})
            return AgentResponse(thread_id=tid, reply=reply)

        target_event = events[0]
        seat = db.scalar(
            select(Seat)
            .where(Seat.event_id == target_event.id, Seat.status == SeatStatus.AVAILABLE)
            .order_by(Seat.id)
        )
        if not seat:
            reply = f"All seats for **{target_event.title}** are currently booked."
            history.append({"role": "assistant", "content": reply})
            return AgentResponse(thread_id=tid, reply=reply)

        acquired, ttl = acquire_seat_hold(target_event.id, seat.id, user_id)
        if acquired:
            reply = (
                f"I've placed a 10-minute hold on seat **{seat.seat_label}** ({seat.section}, "
                f"${float(seat.price):.2f}) for **{target_event.title}** (expires in {ttl}s). "
                f"You can complete checkout using `seat_id={seat.id}`."
            )
        else:
            reply = f"Seat {seat.seat_label} is currently held by another user. Please try again."
        history.append({"role": "assistant", "content": reply})
        return AgentResponse(
            thread_id=tid,
            reply=reply,
            trace={"latency_ms": round((time.perf_counter() - start) * 1000, 2)},
        )

    # 5. Event search / general chat
    if "event" in lowered or "movie" in lowered or "show" in lowered or "list" in lowered:
        events = list(db.scalars(select(Event).order_by(Event.starts_at)))
        if not events:
            reply = "No events are currently scheduled."
        else:
            lines = [f"- **{e.title}** ({e.category}) — ${float(e.base_price):.2f}" for e in events[:5]]
            reply = "Here are the upcoming events:\n" + "\n".join(lines)
        history.append({"role": "assistant", "content": reply})
        return AgentResponse(
            thread_id=tid,
            reply=reply,
            trace={"latency_ms": round((time.perf_counter() - start) * 1000, 2)},
        )

    llm_resp = await call_llm(history[-6:])
    history.append({"role": "assistant", "content": llm_resp.content})
    return AgentResponse(
        thread_id=tid,
        reply=llm_resp.content,
        trace=llm_resp.trace.model_dump(),
    )


def approve_pending_refund(db: Session, approval_id: str, approved: bool) -> dict[str, Any]:
    item = _PENDING_REFUNDS.get(approval_id)
    if not item:
        return {"found": False, "detail": "Approval ID not found"}
    if item["status"] != "pending":
        return {"found": True, "status": item["status"], "detail": "Already processed"}

    if not approved:
        item["status"] = "rejected"
        return {"found": True, "status": "rejected", "booking_id": item["booking_id"]}

    booking = db.get(Booking, item["booking_id"])
    if booking and booking.status != BookingStatus.CANCELLED:
        seat = db.scalar(select(Seat).where(Seat.id == booking.seat_id).with_for_update())
        if seat:
            seat.status = SeatStatus.AVAILABLE
        booking.status = BookingStatus.CANCELLED
        db.commit()

    item["status"] = "approved"
    return {"found": True, "status": "approved", "booking_id": item["booking_id"]}

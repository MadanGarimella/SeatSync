from pydantic import BaseModel


class A2AHandoffRequest(BaseModel):
    from_agent: str = "booking-agent"
    to_agent: str = "support-agent"
    user_id: int
    thread_id: str
    reason: str
    context_summary: str


class A2AHandoffResponse(BaseModel):
    handled_by: str = "support-agent"
    ticket_id: str
    message: str


def handoff_to_support_agent(req: A2AHandoffRequest) -> A2AHandoffResponse:
    """Agent-to-Agent (A2A) handoff from the Booking Agent to the Support Agent."""
    ticket_id = f"SUP-{req.user_id}-{abs(hash(req.thread_id)) % 10000:04d}"
    return A2AHandoffResponse(
        handled_by=req.to_agent,
        ticket_id=ticket_id,
        message=(
            f"Support Agent received handoff ({ticket_id}) for: {req.reason}. "
            "A specialist will follow up with you shortly."
        ),
    )

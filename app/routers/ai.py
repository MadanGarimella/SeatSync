from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.ai.agent import AgentResponse, approve_pending_refund, run_booking_agent
from app.ai.rag import RAGAnswer, answer_policy_question
from app.database import get_db
from app.models import User
from app.services.auth import get_current_user

router = APIRouter(prefix="/ai", tags=["ai-copilot"])


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=2000)
    thread_id: str | None = None


class RefundApprovalRequest(BaseModel):
    approval_id: str
    approved: bool = True


@router.post("/chat", response_model=AgentResponse)
async def chat_with_copilot(
    payload: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return await run_booking_agent(
        db=db,
        user_id=current_user.id,
        message=payload.message,
        thread_id=payload.thread_id,
    )


@router.post("/approve-refund")
def approve_refund(
    payload: RefundApprovalRequest,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    res = approve_pending_refund(db=db, approval_id=payload.approval_id, approved=payload.approved)
    if not res.get("found"):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=res["detail"])
    return res


@router.get("/policy-qa", response_model=RAGAnswer)
def policy_qa(query: str):
    return answer_policy_question(query)

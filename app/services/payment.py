import asyncio
import uuid
import httpx

from app.logging_config import get_logger

logger = get_logger("seatsync.payment")


class PaymentError(Exception):
    pass


async def process_payment(
    amount: float,
    idempotency_key: str,
    timeout_seconds: float = 3.0,
    max_retries: int = 2,
) -> str:
    """
    Simulate an async payment-provider call with explicit timeouts,
    retries, and idempotency key forwarding.
    """
    last_exc: Exception | None = None
    for attempt in range(1, max_retries + 2):
        try:
            async with httpx.AsyncClient(timeout=timeout_seconds) as client:
                # In production this posts to Stripe/Razorpay with Idempotency-Key header.
                # Here we simulate an async network hop cleanly.
                _ = client
                await asyncio.sleep(0.02)
            payment_ref = f"pay_{uuid.uuid5(uuid.NAMESPACE_DNS, idempotency_key).hex[:16]}"
            logger.info(
                "payment_succeeded",
                payment_reference=payment_ref,
                amount=amount,
                attempt=attempt,
            )
            return payment_ref
        except (httpx.TimeoutException, httpx.RequestError) as exc:
            last_exc = exc
            logger.warning("payment_retry", attempt=attempt, error=str(exc))
            await asyncio.sleep(0.1 * attempt)

    raise PaymentError(f"Payment failed after retries: {last_exc}")

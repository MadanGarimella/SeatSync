from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.logging_config import get_logger
from app.models import Booking, BookingStatus, Event, Seat, SeatStatus, User
from app.schemas.schemas import BookingOut, CheckoutRequest, OrganiserBookRequest, SeatHoldOut
from app.services.auth import get_current_user, require_organiser
from app.services.payment import PaymentError, process_payment
from app.services.redis_client import acquire_seat_hold, get_seat_holder, release_seat_hold

router = APIRouter(prefix="/bookings", tags=["bookings"])
logger = get_logger("seatsync.bookings")


@router.post("/hold/{seat_id}", response_model=SeatHoldOut)
def hold_seat(
    seat_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    seat = db.get(Seat, seat_id)
    if not seat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Seat not found")
    event = db.get(Event, seat.event_id)
    if event and event.bookings_closed:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Bookings are closed for this event")
    if seat.status == SeatStatus.BOOKED:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Seat is already booked")

    acquired, ttl = acquire_seat_hold(seat.event_id, seat.id, current_user.id)
    if not acquired:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Seat is currently held by another user (expires in {ttl}s)",
        )

    logger.info("seat_held", seat_id=seat.id, event_id=seat.event_id, user_id=current_user.id, ttl=ttl)
    return SeatHoldOut(
        seat_id=seat.id,
        event_id=seat.event_id,
        held_by_user_id=current_user.id,
        ttl_seconds=ttl,
    )


@router.post("/checkout", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
async def checkout(
    payload: CheckoutRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    # Idempotency check: return existing booking if key was already processed
    existing = db.scalar(select(Booking).where(Booking.idempotency_key == payload.idempotency_key))
    if existing:
        if existing.user_id != current_user.id:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Idempotency key conflict")
        return existing

    # Row-level lock on seat to prevent double-booking under simultaneous requests
    seat = db.scalar(select(Seat).where(Seat.id == payload.seat_id).with_for_update())
    if not seat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Seat not found")
    event = db.get(Event, seat.event_id)
    if event and event.bookings_closed:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Bookings are closed for this event")
    if seat.status == SeatStatus.BOOKED:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Seat is already booked")

    holder = get_seat_holder(seat.event_id, seat.id)
    if holder is not None and holder != current_user.id:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Seat is held by another user")

    try:
        payment_ref = await process_payment(float(seat.price), payload.idempotency_key)
    except PaymentError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc))

    seat.status = SeatStatus.BOOKED
    booking = Booking(
        user_id=current_user.id,
        event_id=seat.event_id,
        seat_id=seat.id,
        status=BookingStatus.CONFIRMED,
        amount_paid=float(seat.price),
        idempotency_key=payload.idempotency_key,
        payment_reference=payment_ref,
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)

    release_seat_hold(seat.event_id, seat.id)
    logger.info("booking_confirmed", booking_id=booking.id, seat_id=seat.id, user_id=current_user.id)
    return booking


@router.post("/{booking_id}/cancel", response_model=BookingOut)
def cancel_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    booking = db.get(Booking, booking_id)
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    event = db.get(Event, booking.event_id)
    is_organiser = event is not None and event.organiser_id == current_user.id
    if booking.user_id != current_user.id and not is_organiser:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your booking")
    if booking.status == BookingStatus.CANCELLED:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Booking already cancelled")

    seat = db.scalar(select(Seat).where(Seat.id == booking.seat_id).with_for_update())
    if seat:
        seat.status = SeatStatus.AVAILABLE
    booking.status = BookingStatus.CANCELLED
    db.commit()
    db.refresh(booking)
    logger.info("booking_cancelled", booking_id=booking.id, seat_id=booking.seat_id, user_id=current_user.id)
    return booking


@router.post("/organiser-book", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
def organiser_book_for_customer(
    payload: OrganiserBookRequest,
    db: Session = Depends(get_db),
    organiser: User = Depends(require_organiser),
):
    seat = db.scalar(select(Seat).where(Seat.id == payload.seat_id).with_for_update())
    if not seat:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Seat not found")
    event = db.get(Event, seat.event_id)
    if not event or event.organiser_id != organiser.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your event")
    if event.bookings_closed:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Bookings are closed for this event")
    if seat.status == SeatStatus.BOOKED:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Seat is already booked")

    customer = db.scalar(select(User).where(User.email == payload.customer_email))
    if not customer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Customer email not found")

    seat.status = SeatStatus.BOOKED
    booking = Booking(
        user_id=customer.id,
        event_id=seat.event_id,
        seat_id=seat.id,
        status=BookingStatus.CONFIRMED,
        amount_paid=float(seat.price),
        idempotency_key=f"org-{organiser.id}-{seat.id}-{customer.id}",
        payment_reference=f"org_desk_{seat.id}",
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    release_seat_hold(seat.event_id, seat.id)
    return booking


@router.get("/me", response_model=list[BookingOut])
def my_bookings(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return list(
        db.scalars(select(Booking).where(Booking.user_id == current_user.id).order_by(Booking.id.desc()))
    )

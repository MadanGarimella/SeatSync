import string
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Booking, BookingStatus, Event, Seat, SeatStatus, User, Venue
from app.schemas.schemas import EventCreate, EventOut, OrganiserBookingOut, OrganiserSalesOut, SeatOut
from app.services.auth import get_current_user, require_organiser
from app.services.redis_client import get_seat_holder

router = APIRouter(prefix="/events", tags=["events"])


@router.post("", response_model=EventOut, status_code=status.HTTP_201_CREATED)
def create_event(
    payload: EventCreate,
    db: Session = Depends(get_db),
    organiser: User = Depends(require_organiser),
):
    venue = db.get(Venue, payload.venue_id)
    if not venue:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Venue not found")

    event = Event(
        title=payload.title,
        description=payload.description,
        category=payload.category,
        starts_at=payload.starts_at,
        base_price=payload.base_price,
        venue_id=payload.venue_id,
        organiser_id=organiser.id,
    )
    db.add(event)
    db.flush()

    seats: list[Seat] = []
    if payload.categories:
        row_offset = 0
        for cat in payload.categories:
            for r_idx in range(cat.rows):
                row_letter = string.ascii_uppercase[(row_offset + r_idx) % 26]
                for s_num in range(1, cat.seats_per_row + 1):
                    seats.append(
                        Seat(
                            event_id=event.id,
                            seat_label=f"{row_letter}{s_num}",
                            section=cat.name,
                            price=round(cat.price, 2),
                            status=SeatStatus.AVAILABLE,
                        )
                    )
            row_offset += cat.rows
    else:
        for r_idx in range(payload.rows):
            row_letter = string.ascii_uppercase[r_idx]
            section = "VIP" if r_idx == 0 else "Standard"
            price = float(payload.base_price) * (1.5 if r_idx == 0 else 1.0)
            for s_num in range(1, payload.seats_per_row + 1):
                seats.append(
                    Seat(
                        event_id=event.id,
                        seat_label=f"{row_letter}{s_num}",
                        section=section,
                        price=round(price, 2),
                        status=SeatStatus.AVAILABLE,
                    )
                )
    db.add_all(seats)
    db.commit()
    db.refresh(event)
    return event


@router.get("", response_model=list[EventOut])
def list_events(db: Session = Depends(get_db)):
    return list(db.scalars(select(Event).order_by(Event.starts_at)))


@router.get("/{event_id}", response_model=EventOut)
def get_event(event_id: int, db: Session = Depends(get_db)):
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")
    return event


@router.get("/{event_id}/seats", response_model=list[SeatOut])
def get_event_seats(
    event_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")

    seats = list(db.scalars(select(Seat).where(Seat.event_id == event_id).order_by(Seat.id)))
    result: list[SeatOut] = []
    for seat in seats:
        holder = get_seat_holder(event_id, seat.id)
        result.append(
            SeatOut(
                id=seat.id,
                event_id=seat.event_id,
                seat_label=seat.seat_label,
                section=seat.section,
                price=float(seat.price),
                status=seat.status,
                is_held=holder is not None,
                held_by_current_user=(holder == current_user.id),
            )
        )
    return result


@router.get("/organiser/mine", response_model=list[EventOut])
def list_my_events(
    db: Session = Depends(get_db),
    organiser: User = Depends(require_organiser),
):
    return list(
        db.scalars(select(Event).where(Event.organiser_id == organiser.id).order_by(Event.starts_at))
    )


@router.get("/{event_id}/bookings", response_model=list[OrganiserBookingOut])
def get_event_bookings(
    event_id: int,
    db: Session = Depends(get_db),
    organiser: User = Depends(require_organiser),
):
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")
    if event.organiser_id != organiser.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your event")

    bookings = list(
        db.scalars(select(Booking).where(Booking.event_id == event_id).order_by(Booking.id.desc()))
    )
    out: list[OrganiserBookingOut] = []
    for b in bookings:
        user = db.get(User, b.user_id)
        seat = db.get(Seat, b.seat_id)
        out.append(
            OrganiserBookingOut(
                booking_id=b.id,
                customer_name=user.full_name if user else "Unknown",
                customer_email=user.email if user else "unknown",
                seat_id=b.seat_id,
                seat_label=seat.seat_label if seat else str(b.seat_id),
                section=seat.section if seat else "Standard",
                amount_paid=float(b.amount_paid),
                status=b.status,
                created_at=b.created_at,
            )
        )
    return out


@router.post("/{event_id}/close-bookings", response_model=EventOut)
def close_event_bookings(
    event_id: int,
    db: Session = Depends(get_db),
    organiser: User = Depends(require_organiser),
):
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")
    if event.organiser_id != organiser.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your event")
    event.bookings_closed = True
    db.commit()
    db.refresh(event)
    return event


@router.get("/{event_id}/sales", response_model=OrganiserSalesOut)
def get_organiser_sales(
    event_id: int,
    db: Session = Depends(get_db),
    organiser: User = Depends(require_organiser),
):
    event = db.get(Event, event_id)
    if not event:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")
    if event.organiser_id != organiser.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your event")

    seats = list(db.scalars(select(Seat).where(Seat.event_id == event_id)))
    booked_seats = sum(1 for s in seats if s.status == SeatStatus.BOOKED)
    confirmed_bookings = list(
        db.scalars(
            select(Booking).where(
                Booking.event_id == event_id,
                Booking.status == BookingStatus.CONFIRMED,
            )
        )
    )
    total_revenue = sum(float(b.amount_paid) for b in confirmed_bookings)
    return OrganiserSalesOut(
        event_id=event.id,
        event_title=event.title,
        total_seats=len(seats),
        booked_seats=booked_seats,
        available_seats=len(seats) - booked_seats,
        total_revenue=round(total_revenue, 2),
    )

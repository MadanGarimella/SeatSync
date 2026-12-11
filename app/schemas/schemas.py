from datetime import datetime
from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.models import BookingStatus, SeatStatus, UserRole


class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=255)
    password: str = Field(min_length=6, max_length=128)
    role: UserRole = UserRole.CUSTOMER


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    email: EmailStr
    full_name: str
    role: UserRole
    created_at: datetime


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class VenueCreate(BaseModel):
    name: str = Field(min_length=2, max_length=255)
    city: str = Field(min_length=2, max_length=120)
    address: str = Field(min_length=4)
    capacity: int = Field(gt=0, le=100000)


class VenueOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    city: str
    address: str
    capacity: int
    created_at: datetime


class SeatCategoryConfig(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    rows: int = Field(ge=1, le=26)
    seats_per_row: int = Field(ge=1, le=50)
    price: float = Field(gt=0)


class EventCreate(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    description: str = ""
    category: str = "movie"
    starts_at: datetime
    base_price: float = Field(gt=0)
    venue_id: int
    rows: int = Field(default=3, ge=1, le=26)
    seats_per_row: int = Field(default=5, ge=1, le=50)
    categories: list[SeatCategoryConfig] | None = None


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    title: str
    description: str
    category: str
    starts_at: datetime
    base_price: float
    venue_id: int
    organiser_id: int
    bookings_closed: bool = False
    created_at: datetime


class SeatOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    event_id: int
    seat_label: str
    section: str
    price: float
    status: SeatStatus
    held_by_current_user: bool = False
    is_held: bool = False


class SeatHoldOut(BaseModel):
    seat_id: int
    event_id: int
    held_by_user_id: int
    ttl_seconds: int


class CheckoutRequest(BaseModel):
    seat_id: int
    idempotency_key: str = Field(min_length=4, max_length=128)


class BookingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int
    event_id: int
    seat_id: int
    status: BookingStatus
    amount_paid: float
    idempotency_key: str
    payment_reference: str
    created_at: datetime


class OrganiserBookingOut(BaseModel):
    booking_id: int
    customer_name: str
    customer_email: str
    seat_id: int
    seat_label: str
    section: str
    amount_paid: float
    status: BookingStatus
    created_at: datetime


class OrganiserBookRequest(BaseModel):
    seat_id: int
    customer_email: EmailStr


class OrganiserSalesOut(BaseModel):
    event_id: int
    event_title: str
    total_seats: int
    booked_seats: int
    available_seats: int
    total_revenue: float

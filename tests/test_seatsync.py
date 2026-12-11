from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def _signup_and_login(email: str, role: str = "customer") -> str:
    res = client.post(
        "/auth/signup",
        json={"email": email, "full_name": "Test User", "password": "password123", "role": role},
    )
    assert res.status_code == 201
    login = client.post("/auth/login", data={"username": email, "password": "password123"})
    assert login.status_code == 200
    return login.json()["access_token"]


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_full_booking_flow_prevent_double_booking_and_idempotency():
    org_token = _signup_and_login("org@seatsync.io", role="organiser")
    cust1_token = _signup_and_login("c1@seatsync.io", role="customer")
    cust2_token = _signup_and_login("c2@seatsync.io", role="customer")

    # Create venue
    v_res = client.post(
        "/venues",
        json={"name": "Grand Cinema", "city": "Hyderabad", "address": "123 Main Rd", "capacity": 100},
        headers={"Authorization": f"Bearer {org_token}"},
    )
    assert v_res.status_code == 201
    venue_id = v_res.json()["id"]

    # Create event
    starts_at = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    e_res = client.post(
        "/events",
        json={
            "title": "Interstellar IMAX",
            "description": "70mm Screening",
            "category": "movie",
            "starts_at": starts_at,
            "base_price": 20.0,
            "venue_id": venue_id,
            "rows": 2,
            "seats_per_row": 2,
        },
        headers={"Authorization": f"Bearer {org_token}"},
    )
    assert e_res.status_code == 201
    event_id = e_res.json()["id"]

    # List seats
    seats_res = client.get(
        f"/events/{event_id}/seats",
        headers={"Authorization": f"Bearer {cust1_token}"},
    )
    assert seats_res.status_code == 200
    seats = seats_res.json()
    assert len(seats) == 4
    seat_id = seats[0]["id"]

    # Customer 1 holds seat
    hold1 = client.post(
        f"/bookings/hold/{seat_id}",
        headers={"Authorization": f"Bearer {cust1_token}"},
    )
    assert hold1.status_code == 200
    assert hold1.json()["ttl_seconds"] == 600

    # Customer 2 cannot hold the same seat
    hold2 = client.post(
        f"/bookings/hold/{seat_id}",
        headers={"Authorization": f"Bearer {cust2_token}"},
    )
    assert hold2.status_code == 409

    # Customer 1 checks out with idempotency key
    idem_key = "checkout-key-001"
    co1 = client.post(
        "/bookings/checkout",
        json={"seat_id": seat_id, "idempotency_key": idem_key},
        headers={"Authorization": f"Bearer {cust1_token}"},
    )
    assert co1.status_code == 201
    booking_id = co1.json()["id"]

    # Retrying with same idempotency key returns same booking
    co_retry = client.post(
        "/bookings/checkout",
        json={"seat_id": seat_id, "idempotency_key": idem_key},
        headers={"Authorization": f"Bearer {cust1_token}"},
    )
    assert co_retry.status_code == 201
    assert co_retry.json()["id"] == booking_id

    # Customer 2 cannot book the already booked seat
    co2 = client.post(
        "/bookings/checkout",
        json={"seat_id": seat_id, "idempotency_key": "checkout-key-002"},
        headers={"Authorization": f"Bearer {cust2_token}"},
    )
    assert co2.status_code == 409

    # Organiser sales view
    sales = client.get(
        f"/events/{event_id}/sales",
        headers={"Authorization": f"Bearer {org_token}"},
    )
    assert sales.status_code == 200
    assert sales.json()["booked_seats"] == 1
    assert sales.json()["total_revenue"] == 30.0  # VIP row 1.5x base_price

    # Cancel booking frees the seat
    cancel = client.post(
        f"/bookings/{booking_id}/cancel",
        headers={"Authorization": f"Bearer {cust1_token}"},
    )
    assert cancel.status_code == 200
    assert cancel.json()["status"] == "cancelled"

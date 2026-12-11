# SeatSync Venue Policies & FAQs

## Refund & Cancellation Policy
- **Standard Tickets:** Full refunds are available up to 24 hours before the event start time.
- **Within 24 Hours:** Cancellations within 24 hours of the event are eligible for a 50% credit voucher, subject to human support approval.
- **VIP Tickets:** VIP tickets are non-refundable within 48 hours of the event, unless the event is cancelled by the organiser.
- **Organiser Cancellations:** If an event is cancelled or rescheduled, 100% of the ticket price is automatically refunded within 5–7 business days.

## Seat Holds & Checkout
- Seats placed on hold are reserved for **10 minutes (600 seconds)** using Redis TTL.
- If checkout is not completed within 10 minutes, the hold expires automatically and the seat becomes available to other users.
- All checkouts use idempotency keys to prevent duplicate charges.

## Venue Rules & Accessibility
- Doors open **45 minutes** before the scheduled start time.
- Outside food and beverages are not permitted inside the auditorium.
- Wheelchair-accessible seating is available in Row A and Row B; contact support for companion seating.

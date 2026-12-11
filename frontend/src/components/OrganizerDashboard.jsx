import { useEffect, useState } from "react";
import { api } from "../api";

export default function OrganizerDashboard({ notify }) {
  const [tab, setTab] = useState("events"); // "events" | "publish"
  const [myEvents, setMyEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [eventBookings, setEventBookings] = useState([]);
  const [eventSeats, setEventSeats] = useState([]);
  const [sales, setSales] = useState(null);

  // Publish Event Form state
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [category, setCategory] = useState("movie");
  const [description, setDescription] = useState("");
  const [venueName, setVenueName] = useState("");
  const [venueCity, setVenueCity] = useState("");
  const [venueAddress, setVenueAddress] = useState("");
  const [categories, setCategories] = useState([
    { name: "VIP", rows: 1, seats_per_row: 5, price: 40 },
    { name: "Standard", rows: 2, seats_per_row: 5, price: 20 },
  ]);

  // Organizer desk booking state
  const [customerEmail, setCustomerEmail] = useState("");
  const [deskSeatId, setDeskSeatId] = useState("");

  const loadMyEvents = async () => {
    try {
      const data = await api("/events/organiser/mine");
      setMyEvents(data);
    } catch (err) {
      notify(err.message);
    }
  };

  useEffect(() => {
    loadMyEvents();
  }, []);

  const inspectEvent = async (ev) => {
    setSelectedEvent(ev);
    try {
      const [bks, sts, sls] = await Promise.all([
        api(`/events/${ev.id}/bookings`),
        api(`/events/${ev.id}/seats`),
        api(`/events/${ev.id}/sales`),
      ]);
      setEventBookings(bks);
      setEventSeats(sts);
      setSales(sls);
      const firstAvail = sts.find((s) => s.status === "available");
      setDeskSeatId(firstAvail ? String(firstAvail.id) : "");
    } catch (err) {
      notify(err.message);
    }
  };

  const addCategoryRow = () => {
    setCategories([...categories, { name: "Balcony", rows: 1, seats_per_row: 5, price: 15 }]);
  };

  const updateCategory = (idx, field, value) => {
    setCategories(
      categories.map((c, i) => (i === idx ? { ...c, [field]: field === "name" ? value : Number(value) } : c))
    );
  };

  const removeCategory = (idx) => {
    if (categories.length <= 1) return;
    setCategories(categories.filter((_, i) => i !== idx));
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    try {
      const totalSeats = categories.reduce((acc, c) => acc + c.rows * c.seats_per_row, 0);
      const venue = await api("/venues", {
        method: "POST",
        json: {
          name: venueName.trim(),
          city: venueCity.trim(),
          address: venueAddress.trim(),
          capacity: Math.max(totalSeats, 10),
        },
      });
      await api("/events", {
        method: "POST",
        json: {
          title: title.trim(),
          description: description.trim(),
          category,
          starts_at: new Date(startsAt).toISOString(),
          base_price: Math.min(...categories.map((c) => c.price)),
          venue_id: venue.id,
          categories,
        },
      });
      notify("Event published!");
      setTitle("");
      setDescription("");
      setVenueName("");
      setVenueCity("");
      setVenueAddress("");
      setTab("events");
      await loadMyEvents();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleEndBookings = async (eventId) => {
    try {
      const updated = await api(`/events/${eventId}/close-bookings`, { method: "POST" });
      notify("Bookings closed for this event.");
      setSelectedEvent(updated);
      await loadMyEvents();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleOrganiserBook = async (e) => {
    e.preventDefault();
    if (!deskSeatId) return notify("No available seats.");
    try {
      await api("/bookings/organiser-book", {
        method: "POST",
        json: { seat_id: Number(deskSeatId), customer_email: customerEmail.trim() },
      });
      notify("Booked seat for customer!");
      setCustomerEmail("");
      await inspectEvent(selectedEvent);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleCancelBooking = async (bookingId) => {
    try {
      await api(`/bookings/${bookingId}/cancel`, { method: "POST" });
      notify(`Booking #${bookingId} cancelled.`);
      await inspectEvent(selectedEvent);
    } catch (err) {
      notify(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-zinc-100">Organizer Dashboard</h2>
          <p className="text-sm text-zinc-400">Publish events, manage seat categories, and handle customer bookings.</p>
        </div>
        <div className="flex gap-2 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
          <button
            onClick={() => setTab("events")}
            className={`rounded-md px-4 py-2 text-sm font-semibold ${
              tab === "events" ? "bg-amber-500 text-zinc-950" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            My Published Events
          </button>
          <button
            onClick={() => setTab("publish")}
            className={`rounded-md px-4 py-2 text-sm font-semibold ${
              tab === "publish" ? "bg-amber-500 text-zinc-950" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            + Publish New Event
          </button>
        </div>
      </div>

      {tab === "publish" ? (
        <form onSubmit={handlePublish} className="rounded-xl border border-zinc-800 bg-zinc-900 p-6">
          <h3 className="mb-4 text-lg font-bold text-zinc-100">Event Details</h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">Event Name</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Interstellar IMAX"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">Date &amp; Time</label>
              <input
                type="datetime-local"
                required
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              >
                <option value="movie">Movie</option>
                <option value="concert">Concert</option>
                <option value="comedy">Comedy</option>
                <option value="conference">Conference</option>
                <option value="sports">Sports</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">Description</label>
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short event summary"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">Venue Name</label>
              <input
                required
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="e.g. Grand IMAX"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">City</label>
              <input
                required
                value={venueCity}
                onChange={(e) => setVenueCity(e.target.value)}
                placeholder="e.g. Hyderabad"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold uppercase text-zinc-400">Venue Address</label>
              <input
                required
                value={venueAddress}
                onChange={(e) => setVenueAddress(e.target.value)}
                placeholder="Full street address"
                className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-6 border-t border-zinc-800 pt-5">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-sm font-bold text-zinc-100">Seat Categories &amp; Pricing</h4>
              <button
                type="button"
                onClick={addCategoryRow}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-zinc-500"
              >
                + Add Category
              </button>
            </div>
            <div className="flex flex-col gap-3">
              {categories.map((cat, idx) => (
                <div key={idx} className="grid grid-cols-2 gap-3 rounded-lg border border-zinc-800 bg-zinc-950 p-3 md:grid-cols-5">
                  <input
                    value={cat.name}
                    onChange={(e) => updateCategory(idx, "name", e.target.value)}
                    placeholder="Category"
                    className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm text-zinc-100"
                  />
                  <input
                    type="number"
                    min="1"
                    max="26"
                    value={cat.rows}
                    onChange={(e) => updateCategory(idx, "rows", e.target.value)}
                    placeholder="Rows"
                    className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm text-zinc-100"
                  />
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={cat.seats_per_row}
                    onChange={(e) => updateCategory(idx, "seats_per_row", e.target.value)}
                    placeholder="Seats/Row"
                    className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm text-zinc-100"
                  />
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={cat.price}
                    onChange={(e) => updateCategory(idx, "price", e.target.value)}
                    placeholder="Price ($)"
                    className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-sm text-zinc-100"
                  />
                  <button
                    type="button"
                    onClick={() => removeCategory(idx)}
                    className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs font-semibold text-zinc-300 hover:border-red-500"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="mt-6 rounded-lg bg-amber-500 px-6 py-2.5 text-sm font-bold text-zinc-950 hover:bg-amber-400"
          >
            Publish Event
          </button>
        </form>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.4fr]">
          <div className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-5">
            <h3 className="text-base font-bold text-zinc-100">Published Events</h3>
            {!myEvents.length ? (
              <p className="text-sm text-zinc-400">No events published yet. Click "+ Publish New Event".</p>
            ) : (
              myEvents.map((ev) => (
                <button
                  key={ev.id}
                  onClick={() => inspectEvent(ev)}
                  className={`rounded-lg border p-3.5 text-left transition-colors ${
                    selectedEvent?.id === ev.id
                      ? "border-amber-500 bg-zinc-800"
                      : "border-zinc-800 bg-zinc-950 hover:border-zinc-600"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-zinc-100">{ev.title}</span>
                    {ev.bookings_closed && (
                      <span className="rounded bg-red-950 px-2 py-0.5 font-mono text-[11px] text-red-300">
                        CLOSED
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-zinc-400">
                    {ev.category} · {new Date(ev.starts_at).toLocaleString()}
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="flex flex-col gap-5 rounded-xl border border-zinc-800 bg-zinc-900 p-5">
            {!selectedEvent ? (
              <p className="text-sm text-zinc-400">Select an event to view bookings, sales, and controls.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-4">
                  <div>
                    <h3 className="text-lg font-bold text-zinc-100">{selectedEvent.title}</h3>
                    {sales && (
                      <p className="font-mono text-xs text-zinc-400">
                        Booked: {sales.booked_seats}/{sales.total_seats} · Revenue: ${sales.total_revenue.toFixed(2)}
                      </p>
                    )}
                  </div>
                  {!selectedEvent.bookings_closed && (
                    <button
                      onClick={() => handleEndBookings(selectedEvent.id)}
                      className="rounded-lg border border-red-500/60 bg-red-950/40 px-3.5 py-1.5 text-xs font-semibold text-red-300 hover:bg-red-900/50"
                    >
                      End Bookings
                    </button>
                  )}
                </div>

                {!selectedEvent.bookings_closed && (
                  <form onSubmit={handleOrganiserBook} className="flex flex-wrap items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-950 p-3">
                    <input
                      type="email"
                      required
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="Customer email"
                      className="flex-1 rounded border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-100"
                    />
                    <select
                      value={deskSeatId}
                      onChange={(e) => setDeskSeatId(e.target.value)}
                      className="rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
                    >
                      {eventSeats
                        .filter((s) => s.status === "available")
                        .map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.seat_label} ({s.section} - ${s.price})
                          </option>
                        ))}
                    </select>
                    <button
                      type="submit"
                      className="rounded bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                    >
                      Book for Customer
                    </button>
                  </form>
                )}

                <div>
                  <h4 className="mb-2 text-sm font-bold text-zinc-100">Customer Bookings</h4>
                  {!eventBookings.length ? (
                    <p className="text-xs text-zinc-400">No bookings for this event yet.</p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {eventBookings.map((b) => (
                        <div
                          key={b.booking_id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-zinc-100">{b.customer_name}</span>{" "}
                            <span className="text-zinc-400">({b.customer_email})</span>
                            <div className="mt-0.5 font-mono text-zinc-400">
                              Seat {b.seat_label} · {b.section} · ${b.amount_paid.toFixed(2)} ·{" "}
                              <span className={b.status === "confirmed" ? "text-emerald-400" : "text-zinc-500"}>
                                {b.status}
                              </span>
                            </div>
                          </div>
                          {b.status === "confirmed" && (
                            <button
                              onClick={() => handleCancelBooking(b.booking_id)}
                              className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:border-red-500"
                            >
                              Cancel Booking
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

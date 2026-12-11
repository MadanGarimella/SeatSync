import { useState } from "react";
import CopilotChat from "./CopilotChat";

export default function CustomerDashboard({
  events,
  selectedEvent,
  seats,
  heldSeat,
  holdSecondsLeft,
  bookings,
  messages,
  pendingApprovalId,
  onRefresh,
  onSelectEvent,
  onHoldSeat,
  onCheckout,
  onCancelBooking,
  onSendMessage,
  onApproveRefund,
}) {
  const [tab, setTab] = useState("discover"); // "discover" | "bookings"
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const formatTime = (sec) => {
    const m = Math.floor(sec / 60);
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  };

  const filteredEvents = events.filter((ev) => {
    const matchesSearch = ev.title.toLowerCase().includes(search.toLowerCase());
    const matchesCat = categoryFilter === "all" || ev.category === categoryFilter;
    return matchesSearch && matchesCat;
  });

  // Group seats by section
  const sections = seats.reduce((acc, seat) => {
    if (!acc[seat.section]) acc[seat.section] = [];
    acc[seat.section].push(seat);
    return acc;
  }, {});

  return (
    <div className="mx-auto max-w-7xl px-6 py-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-zinc-100">Explore &amp; Book Events</h2>
          <p className="text-sm text-zinc-400">Pick your seats with 10-minute holds or ask the AI Copilot.</p>
        </div>
        <div className="flex gap-2 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
          <button
            onClick={() => setTab("discover")}
            className={`rounded-md px-4 py-2 text-sm font-semibold ${
              tab === "discover" ? "bg-amber-500 text-zinc-950" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Discover Events
          </button>
          <button
            onClick={() => setTab("bookings")}
            className={`rounded-md px-4 py-2 text-sm font-semibold ${
              tab === "bookings" ? "bg-amber-500 text-zinc-950" : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            My Bookings ({bookings.filter((b) => b.status === "confirmed").length})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.35fr_1fr]">
        {tab === "bookings" ? (
          <section className="rounded-xl border border-zinc-800 bg-zinc-900 p-5">
            <h3 className="mb-4 text-base font-bold text-zinc-100">My Bookings</h3>
            {!bookings.length ? (
              <p className="text-sm text-zinc-400">You haven&apos;t booked any tickets yet.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {bookings.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950 p-4"
                  >
                    <div>
                      <div className="font-semibold text-zinc-100">
                        Booking #{b.id} · Event #{b.event_id}
                      </div>
                      <div className="mt-1 font-mono text-xs text-zinc-400">
                        Seat ID {b.seat_id} · ${Number(b.amount_paid).toFixed(2)} ·{" "}
                        <span className={b.status === "confirmed" ? "text-emerald-400" : "text-zinc-500"}>
                          {b.status.toUpperCase()}
                        </span>
                      </div>
                    </div>
                    {b.status === "confirmed" && (
                      <button
                        onClick={() => onCancelBooking(b.id)}
                        className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-red-500"
                      >
                        Cancel Booking
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="flex flex-col gap-5 rounded-xl border border-zinc-800 bg-zinc-900 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search events..."
                className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
              />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
              >
                <option value="all">All Categories</option>
                <option value="movie">Movie</option>
                <option value="concert">Concert</option>
                <option value="comedy">Comedy</option>
                <option value="conference">Conference</option>
                <option value="sports">Sports</option>
              </select>
              <button
                onClick={onRefresh}
                className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-zinc-500"
              >
                Refresh
              </button>
            </div>

            {!filteredEvents.length ? (
              <p className="text-sm text-zinc-400">No matching events found.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {filteredEvents.map((ev) => {
                  const active = selectedEvent?.id === ev.id;
                  return (
                    <button
                      key={ev.id}
                      onClick={() => onSelectEvent(ev)}
                      className={`rounded-lg border p-4 text-left transition-colors ${
                        active
                          ? "border-amber-500 bg-zinc-800"
                          : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-600"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-zinc-100">{ev.title}</span>
                        {ev.bookings_closed && (
                          <span className="rounded bg-red-950 px-2 py-0.5 font-mono text-[10px] text-red-300">
                            CLOSED
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-zinc-400">
                        {ev.category} · From ${Number(ev.base_price).toFixed(2)}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-zinc-500">
                        {new Date(ev.starts_at).toLocaleString()}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {selectedEvent && (
              <div className="border-t border-zinc-800 pt-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-zinc-100">{selectedEvent.title} — Seat Map</h3>
                  {holdSecondsLeft > 0 && (
                    <span className="font-mono text-xs text-amber-400">
                      Hold expires in {formatTime(holdSecondsLeft)}
                    </span>
                  )}
                </div>

                <div className="mb-4 rounded bg-zinc-950 py-1.5 text-center font-mono text-[11px] tracking-widest text-zinc-500">
                  STAGE / SCREEN
                </div>

                {selectedEvent.bookings_closed ? (
                  <p className="rounded-lg border border-red-900/50 bg-red-950/30 p-3 text-xs text-red-300">
                    Bookings have been closed by the organiser for this event.
                  </p>
                ) : (
                  <>
                    <div className="mb-4 flex flex-col gap-4">
                      {Object.entries(sections).map(([sectionName, sectionSeats]) => (
                        <div key={sectionName}>
                          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                            {sectionName} (${Number(sectionSeats[0]?.price || 0).toFixed(2)})
                          </div>
                          <div className="grid grid-cols-5 gap-2">
                            {sectionSeats.map((seat) => {
                              const isBooked = seat.status === "booked";
                              const isHeld = seat.is_held;
                              return (
                                <button
                                  key={seat.id}
                                  disabled={isBooked}
                                  onClick={() => onHoldSeat(seat)}
                                  className={`rounded-lg border px-2 py-2 font-mono text-xs transition-colors ${
                                    isBooked
                                      ? "cursor-not-allowed border-zinc-800 bg-zinc-950 text-zinc-600"
                                      : isHeld
                                      ? "border-amber-500 bg-amber-950/50 text-amber-300"
                                      : "border-zinc-700 bg-zinc-800 text-zinc-100 hover:border-amber-400"
                                  }`}
                                >
                                  {seat.seat_label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 py-2.5">
                      <span className="text-xs text-zinc-300">
                        {heldSeat
                          ? `Held ${heldSeat.seat_label} (${heldSeat.section}, $${Number(heldSeat.price).toFixed(2)})`
                          : "Click an available seat to hold it for 10 minutes."}
                      </span>
                      {heldSeat && (
                        <button
                          onClick={onCheckout}
                          className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-zinc-950 hover:bg-amber-400"
                        >
                          Complete Checkout
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </section>
        )}

        <CopilotChat
          messages={messages}
          pendingApprovalId={pendingApprovalId}
          onSendMessage={onSendMessage}
          onApproveRefund={onApproveRefund}
        />
      </div>
    </div>
  );
}

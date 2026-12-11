export default function BookingPanel({
  user,
  events,
  selectedEvent,
  seats,
  heldSeat,
  holdSecondsLeft,
  bookings,
  onRefresh,
  onSeedDemo,
  onSelectEvent,
  onHoldSeat,
  onCheckout,
  onCancelBooking,
}) {
  const formatTime = (sec) => {
    const m = Math.floor(sec / 60);
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  };

  return (
    <section className="flex flex-col gap-6 rounded-xl border border-zinc-800 bg-zinc-900 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-zinc-100">Events &amp; Seat Map</h2>
        <div className="flex items-center gap-2">
          <button
            onClick={onRefresh}
            className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-zinc-500"
          >
            Refresh
          </button>
          {user?.role === "organiser" && (
            <button
              onClick={onSeedDemo}
              className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
            >
              + Seed Demo Event
            </button>
          )}
        </div>
      </div>

      {!events.length ? (
        <p className="text-sm text-zinc-400">
          {user ? "No events yet. Organisers can click + Seed Demo Event." : "Log in or click Refresh to load events."}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {events.map((ev) => {
            const active = selectedEvent?.id === ev.id;
            return (
              <button
                key={ev.id}
                onClick={() => onSelectEvent(ev)}
                className={`rounded-lg border p-3.5 text-left transition-colors ${
                  active
                    ? "border-amber-500 bg-zinc-800"
                    : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-600"
                }`}
              >
                <div className="font-semibold text-zinc-100">{ev.title}</div>
                <div className="mt-1 text-xs text-zinc-400">
                  {ev.category} · ${Number(ev.base_price).toFixed(2)}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {selectedEvent && (
        <div className="border-t border-zinc-800 pt-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-100">{selectedEvent.title}</h3>
            {holdSecondsLeft > 0 && (
              <span className="font-mono text-xs text-amber-400">
                Hold expires in {formatTime(holdSecondsLeft)}
              </span>
            )}
          </div>

          <div className="mb-3 rounded bg-zinc-950 py-1.5 text-center font-mono text-[11px] tracking-widest text-zinc-500">
            STAGE / SCREEN
          </div>

          <div className="mb-4 grid grid-cols-5 gap-2">
            {seats.map((seat) => {
              const isBooked = seat.status === "booked";
              const isHeld = seat.is_held;
              return (
                <button
                  key={seat.id}
                  disabled={isBooked}
                  onClick={() => onHoldSeat(seat)}
                  className={`rounded-lg border px-2 py-2.5 font-mono text-xs transition-colors ${
                    isBooked
                      ? "cursor-not-allowed border-zinc-800 bg-zinc-950 text-zinc-600"
                      : isHeld
                      ? "border-amber-500 bg-amber-950/50 text-amber-300"
                      : "border-zinc-700 bg-zinc-800 text-zinc-100 hover:border-amber-400"
                  }`}
                >
                  <div className="font-semibold">{seat.seat_label}</div>
                  <div className="text-[11px] text-zinc-400">${seat.price}</div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800 bg-zinc-950/60 px-3.5 py-2.5">
            <span className="text-xs text-zinc-300">
              {heldSeat
                ? `Held seat ${heldSeat.seat_label} ($${Number(heldSeat.price).toFixed(2)})`
                : "Click an available seat to hold it for 10 minutes."}
            </span>
            {heldSeat && (
              <button
                onClick={onCheckout}
                className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
              >
                Complete Checkout
              </button>
            )}
          </div>
        </div>
      )}

      <div className="border-t border-zinc-800 pt-5">
        <h3 className="mb-3 text-sm font-semibold text-zinc-100">My Bookings</h3>
        {!bookings.length ? (
          <p className="text-xs text-zinc-400">No bookings yet.</p>
        ) : (
          <div className="flex flex-col gap-2">
            {bookings.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-950/60 px-3.5 py-2.5 text-xs"
              >
                <span className="text-zinc-200">
                  Booking #{b.id} · Seat {b.seat_id} · ${Number(b.amount_paid).toFixed(2)}{" "}
                  <span className={b.status === "confirmed" ? "text-emerald-400" : "text-zinc-500"}>
                    ({b.status})
                  </span>
                </span>
                {b.status === "confirmed" && (
                  <button
                    onClick={() => onCancelBooking(b.id)}
                    className="rounded border border-zinc-700 bg-zinc-800 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:border-zinc-500"
                  >
                    Cancel
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

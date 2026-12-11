import { useEffect, useState } from "react";
import { api, getToken, setToken } from "./api";
import Navbar from "./components/Navbar";
import BookingPanel from "./components/BookingPanel";
import CopilotChat from "./components/CopilotChat";

export default function App() {
  const [user, setUser] = useState(null);
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [seats, setSeats] = useState([]);
  const [heldSeat, setHeldSeat] = useState(null);
  const [holdSecondsLeft, setHoldSecondsLeft] = useState(0);
  const [bookings, setBookings] = useState([]);
  const [toast, setToast] = useState("");
  const [threadId, setThreadId] = useState(null);
  const [pendingApprovalId, setPendingApprovalId] = useState(null);
  const [messages, setMessages] = useState([
    {
      role: "bot",
      text: "Ask me to list events, hold a seat in plain language, answer venue policy questions with citations, or request a refund.",
    },
  ]);

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(""), 3200);
  };

  useEffect(() => {
    if (holdSecondsLeft <= 0) return;
    const id = setInterval(() => {
      setHoldSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [holdSecondsLeft]);

  const loadEvents = async () => {
    try {
      const data = await api("/events");
      setEvents(data);
    } catch (err) {
      notify(err.message);
    }
  };

  const loadBookings = async () => {
    if (!getToken()) return;
    try {
      const data = await api("/bookings/me");
      setBookings(data);
    } catch (err) {
      notify(err.message);
    }
  };

  const loadSeats = async (eventId) => {
    const data = await api(`/events/${eventId}/seats`);
    setSeats(data);
  };

  const syncUser = async () => {
    if (!getToken()) return;
    try {
      const me = await api("/auth/me");
      setUser(me);
      await loadEvents();
      await loadBookings();
    } catch {
      setToken("");
      setUser(null);
    }
  };

  useEffect(() => {
    syncUser();
  }, []);

  const handleLogin = async (email, password) => {
    try {
      const body = new URLSearchParams({ username: email, password });
      const data = await api("/auth/login", { method: "POST", body });
      setToken(data.access_token);
      await syncUser();
      notify("Logged in!");
    } catch (err) {
      notify(err.message);
    }
  };

  const handleSignup = async (email, password, role) => {
    try {
      await api("/auth/signup", {
        method: "POST",
        json: { email, full_name: email.split("@")[0] || "User", password, role },
      });
      notify("Account created. Logging in...");
      await handleLogin(email, password);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleLogout = () => {
    setToken("");
    setUser(null);
    setSelectedEvent(null);
    setSeats([]);
    setBookings([]);
    setHeldSeat(null);
    setHoldSecondsLeft(0);
  };

  const handleSeedDemo = async () => {
    try {
      const venue = await api("/venues", {
        method: "POST",
        json: { name: "Grand IMAX", city: "Hyderabad", address: "100 Jubilee Hills", capacity: 120 },
      });
      const startsAt = new Date(Date.now() + 86400000 * 2).toISOString();
      await api("/events", {
        method: "POST",
        json: {
          title: "Interstellar IMAX",
          description: "70mm Screening",
          category: "movie",
          starts_at: startsAt,
          base_price: 20,
          venue_id: venue.id,
          rows: 3,
          seats_per_row: 5,
        },
      });
      notify("Demo event created!");
      await loadEvents();
    } catch (err) {
      notify(err.message);
    }
  };

  const handleSelectEvent = async (ev) => {
    if (!user) return notify("Please log in to view seats.");
    setSelectedEvent(ev);
    setHeldSeat(null);
    setHoldSecondsLeft(0);
    await loadSeats(ev.id);
  };

  const handleHoldSeat = async (seat) => {
    try {
      const res = await api(`/bookings/hold/${seat.id}`, { method: "POST" });
      setHeldSeat(seat);
      setHoldSecondsLeft(res.ttl_seconds);
      await loadSeats(selectedEvent.id);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleCheckout = async () => {
    if (!heldSeat) return;
    try {
      await api("/bookings/checkout", {
        method: "POST",
        json: { seat_id: heldSeat.id, idempotency_key: `ui-${Date.now()}-${heldSeat.id}` },
      });
      setHeldSeat(null);
      setHoldSecondsLeft(0);
      await loadSeats(selectedEvent.id);
      await loadBookings();
      notify("Booking confirmed!");
    } catch (err) {
      notify(err.message);
    }
  };

  const handleCancelBooking = async (id) => {
    try {
      await api(`/bookings/${id}/cancel`, { method: "POST" });
      notify(`Booking #${id} cancelled.`);
      await loadBookings();
      if (selectedEvent) await loadSeats(selectedEvent.id);
    } catch (err) {
      notify(err.message);
    }
  };

  const handleSendMessage = async (text) => {
    if (!user) return notify("Please log in to use the AI Copilot.");
    setMessages((prev) => [...prev, { role: "user", text }]);
    try {
      const res = await api("/ai/chat", {
        method: "POST",
        json: { message: text, thread_id: threadId },
      });
      setThreadId(res.thread_id);
      setMessages((prev) => [...prev, { role: "bot", text: res.reply }]);
      if (res.requires_human_approval && res.approval_id) {
        setPendingApprovalId(res.approval_id);
      }
      if (selectedEvent) await loadSeats(selectedEvent.id);
    } catch (err) {
      setMessages((prev) => [...prev, { role: "bot", text: `Error: ${err.message}` }]);
    }
  };

  const handleApproveRefund = async (approved) => {
    if (!pendingApprovalId) return;
    try {
      const res = await api("/ai/approve-refund", {
        method: "POST",
        json: { approval_id: pendingApprovalId, approved },
      });
      setPendingApprovalId(null);
      setMessages((prev) => [
        ...prev,
        { role: "bot", text: `Refund ${res.status} for Booking #${res.booking_id}.` },
      ]);
      await loadBookings();
      if (selectedEvent) await loadSeats(selectedEvent.id);
    } catch (err) {
      notify(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <Navbar user={user} onLogin={handleLogin} onSignup={handleSignup} onLogout={handleLogout} />

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 p-6 lg:grid-cols-[1.3fr_1fr]">
        <BookingPanel
          user={user}
          events={events}
          selectedEvent={selectedEvent}
          seats={seats}
          heldSeat={heldSeat}
          holdSecondsLeft={holdSecondsLeft}
          bookings={bookings}
          onRefresh={loadEvents}
          onSeedDemo={handleSeedDemo}
          onSelectEvent={handleSelectEvent}
          onHoldSeat={handleHoldSeat}
          onCheckout={handleCheckout}
          onCancelBooking={handleCancelBooking}
        />
        <CopilotChat
          messages={messages}
          pendingApprovalId={pendingApprovalId}
          onSendMessage={handleSendMessage}
          onApproveRefund={handleApproveRefund}
        />
      </main>

      {toast && (
        <div className="fixed bottom-5 right-5 rounded-lg border border-amber-500 bg-zinc-900 px-4 py-2.5 text-sm text-zinc-100 shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

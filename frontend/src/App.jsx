import { useEffect, useState } from "react";
import { api, getToken, setToken } from "./api";
import Navbar from "./components/Navbar";
import AuthPages from "./components/AuthPages";
import OrganizerDashboard from "./components/OrganizerDashboard";
import CustomerDashboard from "./components/CustomerDashboard";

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

  const handleSignup = async (fullName, email, password, role) => {
    try {
      await api("/auth/signup", {
        method: "POST",
        json: { email, full_name: fullName || email.split("@")[0], password, role },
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

  const handleSelectEvent = async (ev) => {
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
      <Navbar user={user} onLogout={handleLogout} />

      {!user ? (
        <AuthPages onLogin={handleLogin} onSignup={handleSignup} />
      ) : user.role === "organiser" ? (
        <OrganizerDashboard notify={notify} />
      ) : (
        <CustomerDashboard
          events={events}
          selectedEvent={selectedEvent}
          seats={seats}
          heldSeat={heldSeat}
          holdSecondsLeft={holdSecondsLeft}
          bookings={bookings}
          messages={messages}
          pendingApprovalId={pendingApprovalId}
          onRefresh={loadEvents}
          onSelectEvent={handleSelectEvent}
          onHoldSeat={handleHoldSeat}
          onCheckout={handleCheckout}
          onCancelBooking={handleCancelBooking}
          onSendMessage={handleSendMessage}
          onApproveRefund={handleApproveRefund}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 rounded-lg border border-amber-500 bg-zinc-900 px-4 py-2.5 text-sm text-zinc-100 shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

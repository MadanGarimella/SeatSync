import { useState } from "react";

export default function Navbar({ user, onLogin, onSignup, onLogout }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("customer");

  return (
    <header className="border-b border-zinc-800 bg-zinc-900/90 px-6 py-4">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-amber-500 font-mono text-sm font-bold text-zinc-950">
            SS
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-100">SeatSync</h1>
            <p className="text-xs text-zinc-400">Event Ticketing &amp; AI Booking Copilot</p>
          </div>
        </div>

        {!user ? (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-amber-500 focus:outline-none"
            >
              <option value="customer">Customer</option>
              <option value="organiser">Organiser</option>
            </select>
            <button
              onClick={() => onSignup(email, password, role)}
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-sm font-semibold text-zinc-100 hover:border-zinc-500"
            >
              Sign Up
            </button>
            <button
              onClick={() => onLogin(email, password)}
              className="rounded-lg bg-amber-500 px-3.5 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
            >
              Log In
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <span className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 font-mono text-xs text-zinc-200">
              {user.email} <span className="text-amber-400">({user.role})</span>
            </span>
            <button
              onClick={onLogout}
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-sm font-medium text-zinc-200 hover:border-zinc-500"
            >
              Log Out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}

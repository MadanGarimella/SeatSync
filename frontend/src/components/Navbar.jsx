export default function Navbar({ user, onLogout }) {
  return (
    <header className="border-b border-zinc-800 bg-zinc-900/90 px-6 py-4">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-amber-500 font-mono text-sm font-bold text-zinc-950">
            SS
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-zinc-100">SeatSync</h1>
            <p className="text-xs text-zinc-400">Event Ticketing &amp; AI Booking Copilot</p>
          </div>
        </div>

        {user && (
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

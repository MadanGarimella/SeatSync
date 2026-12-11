import { useState } from "react";

export default function CopilotChat({
  messages,
  pendingApprovalId,
  onSendMessage,
  onApproveRefund,
}) {
  const [input, setInput] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    setInput("");
    onSendMessage(trimmed);
  };

  return (
    <section className="flex h-[calc(100vh-120px)] min-h-[540px] flex-col gap-4 rounded-xl border border-zinc-800 bg-zinc-900 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold text-zinc-100">AI Booking Copilot</h2>
        <span className="font-mono text-xs text-zinc-400">RAG + Agent + HITL</span>
      </div>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto rounded-lg border border-zinc-800 bg-zinc-950 p-4">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`max-w-[88%] whitespace-pre-wrap rounded-lg px-3.5 py-2.5 text-sm ${
              m.role === "user"
                ? "self-end bg-amber-500 font-medium text-zinc-950"
                : "self-start border border-zinc-800 bg-zinc-900 text-zinc-100"
            }`}
          >
            {m.text}
          </div>
        ))}
      </div>

      {pendingApprovalId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/70 bg-amber-950/30 p-3.5">
          <div>
            <div className="text-sm font-semibold text-amber-300">Human Approval Required</div>
            <div className="font-mono text-xs text-zinc-400">Approval ID: {pendingApprovalId}</div>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => onApproveRefund(true)}
              className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
            >
              Approve Refund
            </button>
            <button
              onClick={() => onApproveRefund(false)}
              className="rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-zinc-500"
            >
              Reject
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g. Hold a seat for Interstellar, or What is the VIP refund policy?"
          className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3.5 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:border-amber-500 focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
        >
          Send
        </button>
      </form>
    </section>
  );
}

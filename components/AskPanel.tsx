"use client";
import { useRef, useState } from "react";
import { ArrowUp, Sparkles, ShieldCheck } from "lucide-react";
import { OrbVisual } from "./motion";

type Msg = { role: "user" | "ai"; text: string };

function Linkify({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s)]+|\b[PX]-T\d{3}\b)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="underline decoration-white/40 underline-offset-2">link</a> :
        /^[PX]-T\d{3}$/.test(p) ? <a key={i} href={`/trades/${p}`} className="font-medium text-lime underline-offset-2 hover:underline">{p}</a> : <span key={i}>{p}</span>,
      )}
    </>
  );
}

export function AskPanel({ quick, compact = false }: { quick: string[]; compact?: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    setMsgs((m) => [...m, { role: "user", text }]);
    setQ(""); setBusy(true);
    try {
      const r = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question: text }) });
      const j = await r.json();
      setMsgs((m) => [...m, { role: "ai", text: j.answer || "No answer." }]);
    } catch {
      setMsgs((m) => [...m, { role: "ai", text: "Ask Anchorline is unreachable right now. All numbers are on the dashboard." }]);
    } finally {
      setBusy(false);
      setTimeout(() => listRef.current?.scrollTo({ top: 1e6, behavior: "smooth" }), 30);
    }
  };
  return (
    <section className="ask-panel flex h-full min-h-[440px] flex-col p-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-[14px] font-medium"><Sparkles size={15} className="text-lime" />Ask Anchorline</div>
        <span className="flex items-center gap-1 rounded-full border border-white/15 px-2 py-0.5 text-[10.5px] text-white/70"><ShieldCheck size={11} />read-only</span>
      </div>
      {msgs.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 py-2">
          {!compact && <OrbVisual />}
          <div className="display text-center text-[22px] font-semibold leading-tight">How can I help today?</div>
          <p className="max-w-[260px] text-center text-[12px] text-white/60">Answers come only from the records — trades, sources, conditions, costs.</p>
        </div>
      ) : (
        <div ref={listRef} className="my-3 flex-1 space-y-2.5 overflow-y-auto pr-1 text-[13px] leading-relaxed" aria-live="polite">
          {msgs.map((m, i) => (
            <div key={i} className={m.role === "user" ? "ml-8 rounded-2xl rounded-br-md bg-white/10 px-3 py-2" : "mr-4 rounded-2xl rounded-bl-md border border-white/10 bg-black/40 px-3 py-2"}>
              {m.role === "ai" && <span className="mr-1.5 rounded bg-[#5b3df5]/30 px-1 text-[9.5px] font-bold tracking-wider text-[#c9c0ff]">AI</span>}
              {m.role === "ai" ? <Linkify text={m.text} /> : m.text}
            </div>
          ))}
          {busy && <div className="mr-4 w-24 rounded-2xl border border-white/10 bg-black/40 px-3 py-2 text-white/60">thinking…</div>}
        </div>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2">
        {quick.slice(0, 2).map((x) => (
          <button key={x} onClick={() => ask(x)} className="rounded-2xl border border-white/12 bg-white/[0.06] p-3 text-left text-[12px] leading-snug text-white/85 hover:bg-white/10">{x}</button>
        ))}
      </div>
      <form className="mt-3 flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] p-1.5 pl-4" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} placeholder="Ask about a trade, source or result…" aria-label="Question"
          className="flex-1 border-0 bg-transparent p-0 text-[13px] text-white placeholder:text-white/45 focus:outline-none" style={{ border: 0, background: "transparent" }} />
        <button type="submit" disabled={busy || !q.trim()} aria-label="Send" className="flex h-8 w-8 items-center justify-center rounded-full bg-lime text-black disabled:opacity-40"><ArrowUp size={16} /></button>
      </form>
    </section>
  );
}

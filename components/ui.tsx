import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, children, title, action, sub }: { className?: string; children: ReactNode; title?: ReactNode; action?: ReactNode; sub?: ReactNode }) {
  return (
    <section className={cn("card card-pad", className)}>
      {(title || action) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="display text-[19px] font-semibold">{title}</h2>}
            {sub && <p className="mt-0.5 text-[12.5px] text-muted">{sub}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHead({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="display text-[34px] font-semibold leading-[1.05] md:text-[42px]">{title}</h1>
        {sub && <p className="mt-2 max-w-3xl text-[14px] text-muted">{sub}</p>}
      </div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </div>
  );
}

export function Chip({ children, className, tone }: { children: ReactNode; className?: string; tone?: "good" | "bad" | "warn" | "lime" | "dark" | "violet" }) {
  const t =
    tone === "good" ? "border-good/30 bg-good/10 text-good" :
    tone === "bad" ? "border-bad/30 bg-bad/10 text-bad" :
    tone === "warn" ? "border-warn/30 bg-warn/10 text-warn" :
    tone === "lime" ? "border-lime/60 bg-limesoft text-limeink" :
    tone === "violet" ? "border-violet/30 bg-violet/10 text-violet" :
    tone === "dark" ? "border-black bg-black text-white dark:border-white/20" : "";
  return <span className={cn("chip", t, className)}>{children}</span>;
}

export function Stat({ label, value, sub, className, valueClass }: { label: ReactNode; value: ReactNode; sub?: ReactNode; className?: string; valueClass?: string }) {
  return (
    <div className={cn("rounded-2xl border border-line bg-card2 p-4", className)}>
      <div className="text-[12px] text-muted">{label}</div>
      <div className={cn("display tnum mt-1 text-[24px] font-semibold", valueClass)}>{value}</div>
      {sub && <div className="mt-0.5 text-[12px] text-muted">{sub}</div>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line p-8 text-center">
      <div className="font-medium">{title}</div>
      {children && <div className="mx-auto mt-1 max-w-lg text-[13px] text-muted">{children}</div>}
    </div>
  );
}

export function TrustBar({ value }: { value: number | null | undefined }) {
  const v = Math.max(0, Math.min(1, value ?? 0));
  const filled = Math.round(v * 10);
  return (
    <span className="inline-flex items-center gap-1.5" title={`trust ${(v * 100).toFixed(0)}%`}>
      <span className="inline-flex gap-[2px]">
        {Array.from({ length: 10 }).map((_, i) => (
          <span key={i} className={cn("h-3 w-[5px] rounded-[2px]", i < filled ? (v >= 0.65 ? "bg-[#7fb800]" : v >= 0.45 ? "bg-violet" : "bg-bad") : "bg-line")} />
        ))}
      </span>
      <span className="tnum text-[11.5px] text-muted">{(v * 100).toFixed(0)}</span>
    </span>
  );
}

export function TickerMark({ ticker }: { ticker: string }) {
  const hue = [...ticker].reduce((s, c) => s + c.charCodeAt(0), 0) % 360;
  return (
    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ background: `hsl(${hue} 55% 38%)` }}>
      {ticker.slice(0, 3)}
    </span>
  );
}

export function ErrorBox({ what, error }: { what: string; error: unknown }) {
  return (
    <div className="rounded-2xl border border-bad/30 bg-bad/5 p-4 text-[13px]">
      <div className="font-medium text-bad">Could not load {what}</div>
      <div className="mt-1 text-muted">{(error as Error)?.message?.slice(0, 300) ?? String(error)}</div>
    </div>
  );
}

export function AiLabel() { return <span className="ai-label">AI</span>; }

export function A({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  const ext = /^https?:/.test(href);
  return ext ? <a href={href} target="_blank" rel="noopener noreferrer" className={cn("link", className)}>{children}</a> : <Link href={href} className={cn("link", className)}>{children}</Link>;
}

export function Delta({ v, d = 2, suffix = "%" }: { v: number | null | undefined; d?: number; suffix?: string }) {
  if (v === null || v === undefined || Number.isNaN(v)) return <span className="text-muted">—</span>;
  return <span className={cn("tnum", v > 0 ? "text-good" : v < 0 ? "text-bad" : "text-muted")}>{v > 0 ? "▲" : v < 0 ? "▼" : "•"} {Math.abs(v).toFixed(d)}{suffix}</span>;
}

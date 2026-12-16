import type { ReactNode } from "react";
import Link from "next/link";
import { desc } from "drizzle-orm";
import { AlertTriangle } from "lucide-react";
import { Sidebar, MobileNav, ThemeToggle, BookSwitcher, CommandPalette, LocalTime, type PaletteItem } from "@/components/chrome";
import { quickHealth } from "@/lib/health";
import { selectedBook } from "@/lib/view";
import { db, schema } from "@/lib/db/client";
import { familyToken, REP_FAMILY } from "@/lib/seed";
import { MODEL_ID } from "@/lib/ai/client";
import { senderAddress, env } from "@/lib/env";
import { getBooks } from "@/lib/store";
import { etDate } from "@/lib/time";

export const dynamic = "force-dynamic";

async function paletteItems(): Promise<PaletteItem[]> {
  try {
    const trades = await db().select({ id: schema.trades.id, ticker: schema.trades.ticker, headline: schema.trades.newsHeadline }).from(schema.trades).orderBy(desc(schema.trades.createdAt)).limit(200);
    const sources = await db().select({ key: schema.sources.key }).from(schema.sources).limit(200);
    const tickers = [...new Set(trades.map((t) => t.ticker))];
    return [
      ...trades.map((t) => ({ label: t.id, hint: `${t.ticker} · ${(t.headline ?? "").slice(0, 60)}`, href: `/trades/${t.id}`, group: "Trades" })),
      ...tickers.map((t) => ({ label: t, href: `/trades?q=${t}`, group: "Tickers" })),
      ...sources.map((s) => ({ label: s.key, href: `/sources#${encodeURIComponent(s.key)}`, group: "Sources" })),
      { label: "Week 0 · Practice", href: "/weeks#X-0", group: "Weeks" },
      { label: "Week 1 · Pilot", href: "/weeks#P-1", group: "Weeks" },
    ];
  } catch { return []; }
}

export default async function DashLayout({ children }: { children: ReactNode }) {
  const [health, book, items, books] = await Promise.all([
    quickHealth(),
    selectedBook(),
    paletteItems(),
    getBooks().catch(() => []),
  ]);
  const familyHref = `/family/${REP_FAMILY}?k=${familyToken(REP_FAMILY)}`;
  const p = books.find((b) => b.id === "P");
  const practiceBanner = book === "X";
  const pilotStarted = p ? etDate() >= p.startDate : false;
  return (
    <div className="flex min-h-screen">
      <Sidebar familyHref={familyHref} />
      <div className="min-w-0 flex-1 pb-24 lg:pb-0">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/85 px-4 py-3 backdrop-blur md:px-8">
          <div className="flex flex-wrap items-center gap-3">
            <CommandPalette items={items} />
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <span className="chip border-black bg-black font-semibold tracking-wide text-lime dark:border-white/20">PAPER ACCOUNT</span>
              <BookSwitcher book={book} />
              <ThemeToggle />
              <span className="hidden text-[12px] text-muted md:inline">Last tick <LocalTime at={health.lastTickAt ? new Date(health.lastTickAt).toISOString() : null} /></span>
            </div>
          </div>
        </header>
        {!health.ok && (
          <div className="mx-4 mt-4 flex items-start gap-2 rounded-2xl border border-bad/30 bg-bad/10 px-4 py-3 text-[13px] text-bad md:mx-8" role="alert">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <div><b>System health: </b>{health.red.join(" · ")} — <Link href="/health" className="underline">details</Link></div>
          </div>
        )}
        {health.amber.length > 0 && (
          <div className="mx-4 mt-4 flex items-start gap-2 rounded-2xl border border-warn/30 bg-warn/10 px-4 py-2.5 text-[13px] text-warn md:mx-8" role="status">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />
            <div>{health.amber.join(" · ")} — <Link href="/health" className="underline">details</Link></div>
          </div>
        )}
        {practiceBanner && (
          <div className="mx-4 mt-4 rounded-2xl border border-warn/30 bg-warn/10 px-4 py-2.5 text-[13px] text-warn md:mx-8">
            <b>Practice — not the graded account.</b> {pilotStarted ? "The Pilot book is live; switch to Pilot in the top bar." : `The Pilot book starts ${p ? p.startDate : "17 Dec"} at the US open (8:00 pm IST).`}
          </div>
        )}
        <main className="px-4 py-6 md:px-8 md:py-8">{children}</main>
        <footer className="mx-4 mb-6 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-4 text-[11.5px] text-muted md:mx-8">
          <span className="font-semibold text-ink">PAPER ACCOUNT</span>
          <span>Data as of <LocalTime at={health.lastTickAt ? new Date(health.lastTickAt).toISOString() : null} /></span>
          <span>Model {MODEL_ID}</span>
          <span>Sender {senderAddress() || env("GMAIL_ADDRESS") || "not configured"}</span>
          <span>Not investment advice.</span>
          <a href="/audit" className="underline-offset-2 hover:underline">Audit trail</a>
        </footer>
      </div>
      <MobileNav familyHref={familyHref} />
    </div>
  );
}

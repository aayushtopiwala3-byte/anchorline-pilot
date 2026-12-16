import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { bookSummary, readiness, weeks, positionsSnap } from "@/lib/metrics";
import { db, schema } from "@/lib/db/client";
import { latestFx } from "@/lib/store";
import { selectedBook, bookName } from "@/lib/view";
import { Card, Chip, ErrorBox } from "@/components/ui";
import { WeekBars } from "@/components/charts";
import { AnimatedNumber, Title } from "@/components/motion";
import { usd, usdSigned, pct, pctSigned, inr } from "@/lib/fmt";

export const dynamic = "force-dynamic";

function Meter({ label, value, limit, unit = "%", invert = false }: { label: string; value: number; limit: number; unit?: string; invert?: boolean }) {
  const ratio = Math.max(0, Math.min(1, value / limit));
  const bad = invert ? value < limit : value > limit;
  return (
    <div>
      <div className="flex justify-between text-[13px]"><span>{label}</span><span className="tnum">{value.toFixed(1)}{unit} <span className="text-muted">/ {invert ? "min" : "limit"} {limit}{unit}</span></span></div>
      <div className="mt-1.5 h-2 rounded-full bg-line"><div className={`h-full rounded-full ${bad ? "bg-bad" : ratio > 0.8 && !invert ? "bg-warn" : "bg-[#7fb800]"}`} style={{ width: `${(invert ? Math.min(1, value / 100) : ratio) * 100}%` }} /></div>
    </div>
  );
}

export default async function OwnerPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const book = await selectedBook(sp.book);
  let data;
  try { data = await Promise.all([bookSummary(book), readiness(), weeks(), latestFx(), positionsSnap(book), db().select().from(schema.shadows).where(eq(schema.shadows.kind, "anand")).orderBy(desc(schema.shadows.date)).limit(10)]); }
  catch (e) { return <ErrorBox what="the owner view" error={e} />; }
  const [s, ready, wk, fx, pos, anand] = data;
  const sorted = [...s.completed].sort((a, b) => (b.pnlUsd ?? 0) - (a.pnlUsd ?? 0));
  const best = sorted[0], worst = sorted[sorted.length - 1];
  const bars = wk.map((x) => ({ label: x.label.replace(" · ", " "), pnl: Math.round(x.pnl), practice: x.bookId === "X", inProgress: x.inProgress }));
  const largest = Math.max(0, ...(pos?.positions ?? []).map((p) => p.weightPct));
  return (
    <div className="space-y-5">
      <Title text="Owner view" className="display text-[38px] font-semibold md:text-[46px]" />
      <p className="-mt-3 text-[13.5px] text-muted">Mr Anand&apos;s one-screen summary · {bookName(book)} book · paper money</p>
      <section className="hero p-7">
        <div className="grid gap-6 md:grid-cols-3">
          <div><div className="text-[13px] text-white/60">Equity</div><div className="display tnum text-[40px] font-semibold"><AnimatedNumber value={s.equity} text={usd(s.equity)} prefix="$" /></div><div className="text-[13px] text-white/60">{inr(s.equity * fx.rate)}</div></div>
          <div><div className="text-[13px] text-white/60">Return since start</div><div className={`display tnum text-[40px] font-semibold ${s.pnl < 0 ? "text-[#ff8a8e]" : "text-lime"}`}>{pctSigned(s.pnlPct)}</div><div className="text-[13px] text-white/60">{usdSigned(s.pnl)}</div></div>
          <div><div className="text-[13px] text-white/60">vs S&amp;P 500</div><div className="display tnum text-[40px] font-semibold">{pctSigned(s.excess)}</div><div className="text-[13px] text-white/60">S&amp;P 500 {pctSigned(s.spyRet)} over the same period</div></div>
        </div>
      </section>
      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <Card title="Ready for real money?" action={<Chip tone={ready.verdict === "PASS" ? "good" : "warn"} className="px-3 py-1 text-[14px] font-semibold">{ready.verdict}</Chip>} sub="Pilot book only. Rules, not opinion.">
          <ul className="space-y-2">
            {ready.checks.map((c) => <li key={c.name} className="flex items-start gap-2.5 text-[13.5px]"><span className={c.na ? "text-muted" : c.pass ? "text-good" : "text-bad"}>{c.na ? "—" : c.pass ? "✓" : "✗"}</span><div><div className="font-medium">{c.name}</div><div className="text-[12.5px] text-muted">{c.detail}</div></div></li>)}
          </ul>
          <p className="mt-3 text-[12px] italic text-muted">{ready.footnote}</p>
        </Card>
        <Card title="Risk meter">
          <div className="space-y-4">
            <Meter label="Largest position" value={largest} limit={s.cfg.position_limit_pct} />
            <Meter label="Cash" value={s.cashPct} limit={s.cfg.cash_floor_pct} invert />
            <Meter label="Max drawdown" value={s.maxDrawdownPct} limit={s.cfg.readiness_max_drawdown_pct} />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-3 text-[13px]">
            <div className="rounded-2xl bg-card2 p-3"><div className="text-muted">Best trade</div>{best ? <Link className="link font-medium" href={`/trades/${best.id}`}>{best.id} {best.ticker} {usdSigned(best.pnlUsd)}</Link> : "—"}</div>
            <div className="rounded-2xl bg-card2 p-3"><div className="text-muted">Worst trade</div>{worst && worst !== best ? <Link className="link font-medium" href={`/trades/${worst.id}`}>{worst.id} {worst.ticker} {usdSigned(worst.pnlUsd)}</Link> : "—"}</div>
          </div>
        </Card>
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="lime-card p-5"><h2 className="display mb-2 text-[19px] font-semibold text-[#1c2600] dark:text-limeink">Weekly P&amp;L</h2><div className="text-[#3d5200] dark:text-limeink"><WeekBars data={bars} /></div></section>
        <Card title="Anand mode" sub="If 100% of the money had gone into each day's single top-scored idea — never executed, shown for comparison only">
          {anand.length === 0 ? <div className="text-[13px] text-muted">No daily picks yet. The top-scored signal of each trading day is frozen at 3 pm ET.</div> : (
            <table className="tbl-plain">
              <thead><tr><th>Day</th><th>Pick</th><th>Score</th><th>Return</th><th>vs S&amp;P</th></tr></thead>
              <tbody>{anand.map((a) => <tr key={a.id}><td>{a.date}</td><td className="font-medium">{a.ticker}</td><td className="tnum">{a.score?.toFixed(0)}</td><td className="tnum">{pctSigned(a.returnPct)}</td><td className="tnum">{pctSigned(a.excess)}</td></tr>)}</tbody>
            </table>
          )}
          <div className="mt-2 text-[12px] text-muted">Compounded across the pilot: {pctSigned(wk.filter((w) => w.bookId === book).reduce((acc, w) => acc * (1 + (w.anandRet ?? 0) / 100), 1) * 100 - 100)} vs the real book {pctSigned(s.pnlPct)} — concentration is why the rules cap a position at {pct(s.cfg.position_limit_pct, 0)}.</div>
        </Card>
      </div>
    </div>
  );
}

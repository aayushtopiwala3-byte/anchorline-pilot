import Link from "next/link";
import { ArrowUpRight, Clock, ShieldCheck, Mail } from "lucide-react";
import { bookSummary, currentWeek, positionsSnap, readiness, latestConfigChange, pipelineCounts } from "@/lib/metrics";
import { selectedBook, bookName } from "@/lib/view";
import { latestFx } from "@/lib/store";
import { Card, Chip, TrustBar, TickerMark, ErrorBox, A, Empty } from "@/components/ui";
import { AskPanel } from "@/components/AskPanel";
import { Donut, WeekBars } from "@/components/charts";
import { AnimatedNumber, Title, Spot } from "@/components/motion";
import { usd, usdSigned, pct, pctSigned, inr, countdown, shortText } from "@/lib/fmt";
import { sectorExposure } from "@/lib/rules/gates";
import { aiFailures } from "@/lib/health";
import { fmtIst, fmtShortDay } from "@/lib/time";

export const dynamic = "force-dynamic";

/** Browser tab shows only the selected book ("Pilot overview" / "Practice overview"). */
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const book = await selectedBook((await searchParams).book);
  return { title: `${bookName(book)} overview · Anchorline` };
}

export default async function Overview({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const book = await selectedBook(sp.book);
  let data;
  try {
    const [s, wk, pos, ready, cfgChange, fx, counts] = await Promise.all([
      bookSummary(book), currentWeek(book), positionsSnap(book), readiness().catch(() => null), latestConfigChange().catch(() => null), latestFx(), pipelineCounts(24).catch(() => null),
    ]);
    data = { s, wk, pos, ready, cfgChange, fx, counts };
  } catch (e) {
    return <ErrorBox what="the overview (database)" error={e} />;
  }
  const { s, wk, pos, ready, cfgChange, fx, counts } = data;
  const w = wk.week;
  const name = bookName(book);
  const aiNote = await aiFailures().catch(() => null);
  const target = 20;
  const pace = w && w.daysElapsed > 0 ? (s.completedCount / Math.max(1, (w.daysElapsed))) : 0;

  const donut = [
    { name: "Cash", value: Math.max(0, pos?.cash ?? s.cash) },
    ...(pos?.positions ?? []).map((p) => ({ name: p.symbol, value: Math.max(0, p.marketValue) })),
  ];
  const bars = wk.all.map((x) => ({ label: x.label.replace(" · ", " "), pnl: Math.round(x.pnl), practice: x.bookId === "X", inProgress: x.inProgress }));

  const live = s.live;
  const next = live.filter((t) => t.sellBy).sort((a, b) => +new Date(a.sellBy!) - +new Date(b.sellBy!))[0];
  const posBy = new Map((pos?.positions ?? []).map((p) => [p.symbol, p]));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Title text={`${name} overview`} className="display text-[36px] font-semibold leading-none md:text-[46px]" />
          <p className="mt-2 text-[13.5px] text-muted">Autonomous news-driven trading on a $100,000 Alpaca paper account · every position opened because of a specific news event and sold within {s.cfg.max_hold_trading_days} trading days.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {w && <Link href="/weeks" className="chip px-3 py-1.5 text-[12.5px]">{w.label} · {fmtShortDay(w.start)}–{fmtShortDay(w.end)} ▾</Link>}
          {ready && <Chip tone={ready.verdict === "PASS" ? "good" : "warn"} className="px-3 py-1.5">Ready for real money? <b>{ready.verdict}</b></Chip>}
          {aiNote && aiNote.level !== "none" && aiNote.hour.failed > 0 && <Link href="/health" className="chip px-3 py-1.5 text-[12px] text-muted" title="Information, not a fault: the rules reader decided these calls. Details on Health.">AI fell back to rules for {aiNote.hour.failed} call{aiNote.hour.failed === 1 ? "" : "s"} in the last hour</Link>}
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {/* HERO */}
          <section className="hero p-6 md:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="text-[13px] text-white/60">This week</div>
                <div className="display mt-1 text-[24px] font-semibold">{w ? `${w.label} · ${w.inProgress ? `day ${w.daysElapsed} of ${w.days.length}` : w.started ? "complete" : "not started"}` : "Waiting for the first trading day"}</div>
              </div>
              <div className="text-right text-[12px] text-white/60">
                <div>Equity</div>
                <div className="display tnum text-[22px] font-semibold text-white"><AnimatedNumber value={s.equity} text={usd(s.equity)} prefix="$" /></div>
                <div>{inr(s.equity * fx.rate)} at ₹{fx.rate.toFixed(2)}</div>
              </div>
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              <Spot className="hero-tile">
                <div className="p-4 sm:p-0">
                  <div className="text-[12px] text-white/60">Week P&amp;L</div>
                  <div className={`display tnum mt-1 text-[28px] font-semibold ${w && w.pnl < 0 ? "text-[#ff8a8e]" : "text-lime"}`}><AnimatedNumber value={w?.pnl ?? 0} text={usdSigned(w?.pnl ?? 0)} prefix={(w?.pnl ?? 0) >= 0 ? "+$" : "$"} /></div>
                  <div className="text-[12px] text-white/60">{pctSigned(w?.pnlPct ?? 0)} · since start {pctSigned(s.pnlPct)}</div>
                </div>
              </Spot>
              <Spot className="hero-tile">
                <div className="p-4 sm:p-0">
                  <div className="text-[12px] text-white/60">vs S&amp;P 500</div>
                  <div className="display tnum mt-1 text-[28px] font-semibold">{w?.excess === null || w?.excess === undefined ? "—" : pctSigned(w.excess)}</div>
                  <div className="text-[12px] text-white/60">S&amp;P 500 this week {pctSigned(w?.spyRet ?? null)}</div>
                </div>
              </Spot>
              <Spot className="hero-tile">
                <div className="p-4 sm:p-0">
                  <div className="text-[12px] text-white/60">Completed trades</div>
                  <div className="display tnum mt-1 text-[28px] font-semibold"><AnimatedNumber value={s.completedCount} text={String(s.completedCount)} /> <span className="text-[16px] text-white/50">/ {target}</span></div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-lime" style={{ width: `${Math.min(100, (s.completedCount / target) * 100)}%` }} /></div>
                  <div className="mt-1 text-[12px] text-white/60">{s.live.length} open · pace {pace.toFixed(1)}/day · quality over quantity</div>
                </div>
              </Spot>
            </div>
          </section>

          {/* COMPLIANCE */}
          <section className="card card-pad">
            <div className="mb-3 flex items-center justify-between"><h2 className="display flex items-center gap-2 text-[18px] font-semibold"><ShieldCheck size={18} /> Compliance board</h2><span className="text-[12px] text-muted">live from the account, every tick</span></div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
              {[
                { l: "Largest position", v: pct(Math.max(s.maxWeightPct, ...(pos?.positions ?? []).map((p) => p.weightPct), 0), 1), ok: true, sub: `limit ${s.cfg.position_limit_pct}%` },
                (() => { const top = sectorExposure((pos?.positions ?? []).map((p) => ({ sector: p.sector ?? null, value: p.marketValue })), pos?.equity ?? s.equity)[0];
                  return { l: "Largest sector", v: top ? pct(top.pct, 1) : "—", ok: !top || (top.pct <= s.cfg.max_sector_pct && top.count <= s.cfg.max_positions_per_sector), sub: top ? `${top.sector} · ${top.count} of max ${s.cfg.max_positions_per_sector} · limit ${s.cfg.max_sector_pct}%` : `limits ${s.cfg.max_positions_per_sector} positions / ${s.cfg.max_sector_pct}% per sector` }; })(),
                { l: "Lowest cash", v: pct(s.minCashPct, 1), ok: s.minCashPct >= 0, sub: `now ${pct(s.cashPct, 1)} · never below 0` },
                { l: "Oldest hold", v: `day ${s.oldestHoldDay} of ${s.maxHoldDays}`, ok: s.oldestHoldDay <= s.maxHoldDays, sub: "sold by the sell-by time" },
                { l: "Trades without a link", v: String(s.tradesWithoutLink), ok: s.tradesWithoutLink === 0, sub: "link checked before entry" },
                { l: "Rule breaches", v: String(s.breaches.length), ok: s.breaches.length === 0, sub: s.breaches[0] ?? "none" },
              ].map((c) => (
                <div key={c.l} className="rounded-2xl border border-line bg-card2 p-3.5">
                  <div className="flex items-center justify-between text-[12px] text-muted">{c.l}<span className={`h-2 w-2 rounded-full ${c.ok ? "bg-good" : "bg-bad"}`} /></div>
                  <div className="display tnum mt-1 text-[21px] font-semibold">{c.v}</div>
                  <div className="truncate text-[11.5px] text-muted" title={c.sub}>{c.sub}</div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <AskPanel quick={["Why did we make our last trade?", "Which sources do we trust most right now?"]} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Where the money is" sub={`Cash vs each position · ${pos ? `as of ${fmtIst(pos.at)}` : "no account snapshot yet"}`}>
          <div className="grid items-center gap-4 sm:grid-cols-[1fr_180px]">
            <Donut data={donut} center={usd(pos?.equity ?? s.equity)} centerSub="equity" />
            <ul className="space-y-2 text-[13px]">
              {donut.map((d, i) => (
                <li key={d.name} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: d.name === "Cash" ? "var(--border)" : ["#c6f432", "#5b3df5", "#0f6b4a", "#8a7bff", "#9bd11f", "#2f2a6b", "#d9f77a", "#3a1fe0", "#6bbf8a", "#b3a8ff"][i % 10] }} />{d.name}</span>
                  <span className="tnum text-muted">{pct((d.value / Math.max(1, pos?.equity ?? s.equity)) * 100, 1)}</span>
                </li>
              ))}
            </ul>
          </div>
        </Card>
        <section className="lime-card p-5">
          <div className="mb-2 flex items-start justify-between">
            <div><h2 className="display text-[19px] font-semibold text-[#1c2600] dark:text-limeink">Week on week</h2><p className="text-[12.5px] text-[#3d5200]/80 dark:text-limeink/70">P&amp;L per week · hatched = practice (different account) · lighter = in progress</p></div>
            <Link href="/weeks" className="flex h-9 w-9 items-center justify-center rounded-full bg-black text-lime"><ArrowUpRight size={16} /></Link>
          </div>
          <div className="text-[#3d5200] dark:text-limeink">{bars.length ? <WeekBars data={bars} /> : <Empty title="No weeks yet">Week 0 begins with the Practice book.</Empty>}</div>
        </section>
      </div>

      <Card title="Open positions" sub={next ? <span className="inline-flex items-center gap-1"><Clock size={12} /> Next scheduled action: time-stop {next.ticker} at {fmtIst(next.sellBy)} ({countdown(next.sellBy)})</span> : "No open positions — the system waits for a qualifying news event."}
        action={<Link href="/trades" className="chip">All trades →</Link>}>
        {live.length === 0 ? (
          <Empty title="Nothing open right now">{counts ? `Last 24 h: read ${counts.items} items, clustered ${counts.events} events, scored ${counts.scored}; best score ${counts.best.toFixed(0)} (bar is ${s.cfg.entry_threshold_half}).` : "Waiting for the first scheduler tick."}</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl min-w-[860px]">
              <thead><tr><th>Name</th><th>Sector</th><th>Event</th><th>Score</th><th>Source trust</th><th>P&amp;L</th><th>Weight</th><th>Sell-by</th><th></th></tr></thead>
              <tbody>
                {live.map((t) => {
                  const p = posBy.get(t.ticker);
                  return (
                    <tr key={t.id}>
                      <td><div className="flex items-center gap-2.5"><TickerMark ticker={t.ticker} /><div><div className="font-medium">{t.ticker}</div><div className="max-w-[180px] truncate text-[12px] text-muted">{t.company ?? t.id}</div></div></div></td>
                      <td className="text-muted">{t.sector ?? "—"}</td>
                      <td className="max-w-[220px]"><A href={t.newsUrl ?? "#"}>{(t.newsHeadline ?? "").slice(0, 70)}</A><div className="text-[11.5px] text-muted">{t.id} · {t.sourceKey}</div></td>
                      <td className="tnum font-medium">{t.score?.toFixed(0)}</td>
                      <td><TrustBar value={t.trustAtEntry} /></td>
                      <td className={`tnum ${p && p.unrealizedPl < 0 ? "text-bad" : "text-good"}`}>{p ? `${usdSigned(p.unrealizedPl)} (${pctSigned(p.unrealizedPlPct)})` : t.status === "closing" ? "closing" : "—"}</td>
                      <td className="tnum">{p ? pct(p.weightPct, 1) : pct(t.sizePct, 1)}</td>
                      <td className="tnum whitespace-nowrap">{countdown(t.sellBy)}<div className="text-[11.5px] text-muted">{fmtIst(t.sellBy)}</div></td>
                      <td><Link href={`/trades/${t.id}`} className="chip">Why →</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4 text-[12.5px]">
          <Chip tone={s.breaches.length ? "bad" : "good"}>breaches {s.breaches.length}</Chip>
          <Chip>largest {pct(Math.max(0, ...(pos?.positions ?? []).map((p) => p.weightPct)), 1)}</Chip>
          <Chip>cash {pct(s.cashPct, 1)}</Chip>
          <Chip>oldest hold day {s.oldestHoldDay}/{s.maxHoldDays}</Chip>
          <Chip tone={s.tradesWithoutLink ? "bad" : "good"}>links working {s.tradesWithoutLink ? "✗" : "✓"}</Chip>
          {ready && <Link href="/owner"><Chip tone={ready.verdict === "PASS" ? "good" : "warn"}>readiness: {ready.verdict}</Chip></Link>}
          {cfgChange ? (
            <Link href="/conditions" className="ml-auto"><Chip tone="violet"><Mail size={12} /> conditions v{cfgChange.version}: {shortText(cfgChange.summary ?? "", 60)} · ack {cfgChange.ackStatus}</Chip></Link>
          ) : <span className="ml-auto text-muted">Conditions v1 (defaults) — change only by Karthik&apos;s email</span>}
        </div>
      </Card>
    </div>
  );
}

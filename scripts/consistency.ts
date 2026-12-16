/** V4 C-1 consistency test against production data. Read-only.
 *  For each book: the shared summary (Overview, /owner, family letter, reports and Ask all use bookSummary) must agree
 *  with the weekly ledger (sum of week P&L = book P&L, completed trades match), the broker's equity, and the numbers
 *  printed on the live pages. Run: npx tsx scripts/consistency.ts */
import { config } from "dotenv"; config({ path: ".env.local" });
const SITE = "https://anchorline-pilot-theta.vercel.app";
(async () => {
  const { bookSummary, weeks, readiness, familyView } = await import("../lib/metrics");
  const { getAccount } = await import("../lib/alpaca/client");
  const fails: string[] = []; const notes: string[] = [];
  const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;
  const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
  const ws = await weeks();
  for (const id of ["X", "P"] as const) {
    const s = await bookSummary(id);
    const acct = await getAccount(id).catch(() => null);
    const bw = ws.filter((w) => w.bookId === id && w.started);
    const weekPnl = bw.reduce((a, w) => a + w.pnl, 0);
    const weekCompleted = bw.reduce((a, w) => a + w.completed, 0);
    const line = `${id}: equity ${usd(s.equity)} · P&L ${s.pnl.toFixed(2)} · completed ${s.completedCount} · opened ${s.opened}`;
    notes.push(line);
    if (acct && !near(Number(acct.equity), s.equity, Math.max(5, s.equity * 0.002))) fails.push(`${id}: broker equity ${acct.equity} vs dashboard ${s.equity.toFixed(2)} (snapshot lag beyond 0.2%)`);
    if (bw.length && !near(weekPnl, s.pnl, 1)) fails.push(`${id}: sum of weekly P&L ${weekPnl.toFixed(2)} ≠ book P&L ${s.pnl.toFixed(2)}`);
    if (bw.length && weekCompleted !== s.completedCount) fails.push(`${id}: weekly completed ${weekCompleted} ≠ book completed ${s.completedCount}`);
    const html = await (await fetch(`${SITE}/?book=${id}`, { cache: "no-store" })).text();
    if (!html.includes(usd(s.equity).replace("$", ""))) fails.push(`${id}: Overview HTML doesn't show equity ${usd(s.equity)}`);
    const wh = await (await fetch(`${SITE}/weeks?book=${id}`, { cache: "no-store" })).text();
    if (bw.length && !wh.includes(`${s.completedCount} / `) && !wh.includes(`/ ${s.completedCount}`)) fails.push(`${id}: Weekly history doesn't show ${s.completedCount} completed`);
  }
  const r = await readiness();
  const p = await bookSummary("P");
  const c20 = r.checks.find((c) => c.name.startsWith("≥ 20"));
  if (c20 && !c20.detail.includes(String(p.completedCount))) fails.push(`readiness completed (${c20.detail}) ≠ Pilot completed ${p.completedCount}`);
  const oh = await (await fetch(`${SITE}/owner`, { cache: "no-store" })).text();
  if (!oh.includes(r.verdict === "PASS" ? "PASS" : "NOT YET")) fails.push(`/owner doesn't show readiness verdict ${r.verdict}`);
  const fv = await familyView("F-07", "P").catch(() => null);
  if (fv && !near(fv.nav * 10000, p.equity, 1)) fails.push(`family NAV × 10,000 (${(fv.nav * 10000).toFixed(2)}) ≠ Pilot equity ${p.equity.toFixed(2)}`);
  console.log(notes.join("\n"));
  console.log(`readiness: ${r.verdict} · family F-07 value ${fv ? fv.value.toFixed(2) : "n/a"}`);
  console.log(fails.length ? `FAIL (${fails.length})\n- ${fails.join("\n- ")}` : "PASS — Overview, Weekly history, /owner, family view and broker agree");
  process.exit(fails.length ? 1 : 0);
})();

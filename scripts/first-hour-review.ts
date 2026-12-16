/** V4 first-hour review (16 Dec PRACTICE session). Read-only: database reads + HTTP GETs of the site's own trade pages
 *  and each trade's news link. Prints Markdown for FIRST_HOUR_REVIEW_16DEC.md. Run: npx tsx scripts/first-hour-review.ts [sinceISO] */
import { config } from "dotenv"; config({ path: ".env.local" });
const SITE = "https://anchorline-pilot-theta.vercel.app";
(async () => {
  const { db, schema } = await import("../lib/db/client");
  const { and, eq, gte, desc, inArray, sql } = await import("drizzle-orm");
  const since = new Date(process.argv[2] || "2026-12-16T14:30:00Z"); // 8:00 pm IST
  const ist = (d: Date | string | null) => d ? new Date(d).toLocaleString("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) + " IST" : "—";
  const code = async (u: string) => {
    try { const r = await fetch(u, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(10000), headers: { "User-Agent": "AnchorlinePilot/1.0 (+review)" } }); return r.status; }
    catch (e) { return `error ${(e as Error).message.slice(0, 40)}`; }
  };
  const out: string[] = [];
  const trades = await db().select().from(schema.trades).where(and(eq(schema.trades.bookId, "X"), gte(schema.trades.entrySubmittedAt, since))).orderBy(schema.trades.seq);
  out.push(`## PRACTICE trades placed since ${ist(since)} (${trades.length})`, "");
  if (!trades.length) out.push("None.");
  else {
    out.push("| Trade | Ticker | Score · band | Horizon | Entry | Stop | Target | Sell by | Debate | Status | Reason page | News link |", "|---|---|---|---|---|---|---|---|---|---|---|---|");
    for (const t of trades) {
      const sig = t.signalId ? (await db().select().from(schema.signals).where(eq(schema.signals.id, t.signalId)))[0] : null;
      const ctx = (sig?.context ?? {}) as { url?: string; debate?: { status: string; outcome: { note: string } } | null };
      const id = `X-T${String(t.seq).padStart(3, "0")}`;
      const page = await code(`${SITE}/trades/${id}`);
      const link = ctx.url ? await code(ctx.url) : "no url";
      const entry = t.entryPrice ? `$${t.entryPrice.toFixed(2)} × ${t.qty} (${t.sizePct?.toFixed(2)}%)` : `limit $${t.limitPrice?.toFixed(2)} (pending)`;
      out.push(`| ${id} | ${t.ticker} | ${t.score?.toFixed(1) ?? "—"} · ${t.band} | ${t.horizon ?? "—"} | ${entry} ${ist(t.entryTime ?? t.entrySubmittedAt)} | ${t.stopPrice ? `$${t.stopPrice.toFixed(2)}` : "—"} | ${t.targetPrice ? `$${t.targetPrice.toFixed(2)}` : "—"} | ${ist(t.sellBy)} | ${ctx.debate ? `${ctx.debate.status}: ${ctx.debate.outcome.note}` : "not run"} | ${t.status}${t.exitRule ? ` (${t.exitRule})` : ""} | ${page} | ${link} |`);
    }
  }
  const nm = await db().select().from(schema.signals)
    .where(and(gte(schema.signals.at, since), inArray(schema.signals.decision, ["near_miss", "rejected"]), sql`${schema.signals.score} IS NOT NULL`))
    .orderBy(desc(schema.signals.score)).limit(10);
  out.push("", `## Top 10 near-misses since ${ist(since)}`, "", "| Ticker | Score | Stopped by | Detail |", "|---|---|---|---|");
  for (const s of nm) out.push(`| ${s.ticker} | ${s.score?.toFixed(1)} | ${s.rejectRule ?? "—"} | ${(s.rejectDetail ?? "").replace(/\|/g, "/").slice(0, 140)} |`);
  if (!nm.length) out.push("| — | — | — | none |");
  const ticks = await db().select().from(schema.ticks).where(gte(schema.ticks.startedAt, since)).orderBy(schema.ticks.startedAt);
  const gaps: string[] = [];
  for (let i = 1; i < ticks.length; i++) {
    const g = (new Date(ticks[i].startedAt!).getTime() - new Date(ticks[i - 1].startedAt!).getTime()) / 60000;
    if (g > 2.5) gaps.push(`${ist(ticks[i - 1].startedAt)} → ${ist(ticks[i].startedAt)} (${g.toFixed(1)} min)`);
  }
  const errTicks = ticks.filter((t) => t.status !== "ok");
  const stepErr = await db().select().from(schema.tickSteps).where(and(gte(schema.tickSteps.at, since), eq(schema.tickSteps.status, "error"))).limit(30);
  const failedOrders = await db().select().from(schema.orders).where(and(eq(schema.orders.bookId, "X"), gte(schema.orders.submittedAt, since), inArray(schema.orders.status, ["rejected", "failed", "expired"])));
  const recon = (await db().select().from(schema.kv).where(eq(schema.kv.key, "recon:X")))[0]?.value as { orphans?: { symbol: string }[] } | undefined;
  const pilotOrders = await db().select({ c: sql<number>`count(*)` }).from(schema.orders).where(eq(schema.orders.bookId, "P"));
  out.push("", "## Errors, failed orders, missed ticks, reconciliation", "",
    `- Ticks since ${ist(since)}: ${ticks.length}; not ok: ${errTicks.length}${errTicks.length ? ` (${errTicks.slice(0, 5).map((t) => `#${t.id} ${t.status}`).join(", ")})` : ""}`,
    `- Gaps over 2.5 min between ticks: ${gaps.length ? gaps.join("; ") : "none"}`,
    `- Step errors: ${stepErr.length ? stepErr.map((e) => `${e.step}: ${(e.error ?? "").slice(0, 80)}`).slice(0, 8).join("; ") : "none"}`,
    `- Failed / rejected / expired PRACTICE orders: ${failedOrders.length ? failedOrders.map((o) => `${o.clientOrderId} ${o.status}`).join(", ") : "none"}`,
    `- Reconciliation (PRACTICE): ${recon?.orphans?.length ? `orphans ${recon.orphans.map((o) => o.symbol).join(", ")}` : "no orphan positions"}`,
    `- PILOT orders in our records: ${pilotOrders[0]?.c ?? 0}`);
  console.log(out.join("\n"));
  process.exit(0);
})();

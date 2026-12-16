/** V4 B-4 verification: re-score the last 24 h of scored signals with the insider and attention feeds on.
 *  Read-only for trading: only the feeds' own kv caches are written. Run: npx tsx scripts/feeds-replay.ts */
import { config } from "dotenv"; config({ path: ".env.local" });
(async () => {
  const { db, schema } = await import("../lib/db/client");
  const { and, gte, isNotNull, desc } = await import("drizzle-orm");
  const { insiderBuying } = await import("../lib/sources/insider");
  const { attention } = await import("../lib/sources/attention");
  const { maxAvailable } = await import("../lib/rules/score");
  const since = new Date(Date.now() - 24 * 3600_000);
  const sigs = await db().select().from(schema.signals).where(and(gte(schema.signals.at, since), isNotNull(schema.signals.score))).orderBy(desc(schema.signals.score));
  const tickers = [...new Set(sigs.map((s) => s.ticker))];
  const ins: Record<string, Awaited<ReturnType<typeof insiderBuying>>> = {}; const att: Record<string, Awaited<ReturnType<typeof attention>>> = {};
  for (const t of tickers) {
    const ctx = (sigs.find((s) => s.ticker === t)!.context ?? {}) as { company?: string };
    ins[t] = await insiderBuying(t); att[t] = ctx.company ? await attention(t, ctx.company) : null;
  }
  const insOk = tickers.filter((t) => ins[t]); const attOk = tickers.filter((t) => att[t]);
  console.log(`tickers ${tickers.length} · insider lookups ok ${insOk.length} (buys ${insOk.filter((t) => ins[t]!.buy).length}) · attention ok ${attOk.length} (spikes ${attOk.filter((t) => att[t]!.spike).length})`);
  for (const t of insOk.filter((t) => ins[t]!.buy)) console.log("  insider buy", t, JSON.stringify(ins[t]!.evidence));
  for (const t of attOk.filter((t) => att[t]!.spike)) console.log("  attention spike", t, att[t]!.title, att[t]!.yesterday, "vs median", att[t]!.median30);
  // re-score: raw = stored raw + feed points; max = 92 + points of the feeds available for that ticker
  let before = 0, after = 0; const changed: string[] = [];
  for (const s of sigs) {
    const c = s.components as { raw?: number; total: number } | null; if (!c) continue;
    const raw = c.raw ?? (c.total * 92) / 100;
    const i = ins[s.ticker], a = att[s.ticker];
    const add = (i?.buy ? 5 : 0) + (a?.spike ? 3 : 0);
    const max = maxAvailable({ insider: !!i, attention: !!a });
    const n = Math.min(100, ((raw + add) / max) * 100);
    if (c.total >= 60) before++; if (n >= 60) after++;
    if (Math.abs(n - c.total) >= 0.05 && (n >= 55 || c.total >= 55)) changed.push(`${s.ticker} ${c.total.toFixed(1)} → ${n.toFixed(1)}`);
  }
  console.log(`signals ${sigs.length} · at/above 60: ${before} before → ${after} with feeds on`);
  console.log("  near the bar:", changed.slice(0, 15).join(" · "));
  process.exit(0);
})();

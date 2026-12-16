/** 16 Dec fix: re-map trades placed from the 16 Dec open with the corrected Finnhub industry → sector map.
 *  For each trade whose sector changes: new sector + ETF, the new ETF's price at the trade's own entry (1-min bar),
 *  and, if closed, its exit price and recomputed excess/verdict. Then re-check R-16 on each book's open positions.
 *  Run: npx tsx scripts/remap-sectors.ts [--apply] */
import { config } from "dotenv"; config({ path: ".env.local" });
(async () => {
  const apply = process.argv.includes("--apply");
  const { db, schema } = await import("../lib/db/client");
  const { gte, eq, and, inArray } = await import("drizzle-orm");
  const { sectorOf, sectorEtf } = await import("../lib/sectors");
  const { profile } = await import("../lib/sources/context");
  const { barsRange } = await import("../lib/alpaca/data");
  const { sectorExposure } = await import("../lib/rules/gates");
  const { audit } = await import("../lib/store");
  const trades = await db().select().from(schema.trades).where(gte(schema.trades.entrySubmittedAt, new Date("2026-12-16T14:00:00Z")));
  const priceAt = async (sym: string, at: Date | null) => {
    if (!at) return null;
    const start = new Date(at.getTime() - 60000).toISOString(), end = new Date(at.getTime() + 120000).toISOString();
    const b = (await barsRange([sym], start, end, "1Min"))[sym] ?? [];
    return b.length ? b[0].c : null;
  };
  for (const t of trades) {
    const ind = (await profile(t.ticker))?.finnhubIndustry ?? null;
    const sector = sectorOf(ind), etf = sectorEtf(sector);
    if (sector === t.sector) { console.log(`${t.id} ${t.ticker}: ${ind} → ${sector} (unchanged)`); continue; }
    const secEntry = await priceAt(etf, t.entryTime);
    const upd: Record<string, unknown> = { sector, sectorEtf: etf, sectorEntry: secEntry };
    if (t.status === "closed" && t.exitTime && secEntry) {
      const secExit = await priceAt(etf, t.exitTime);
      if (secExit) {
        const secRet = (secExit / secEntry - 1) * 100;
        const excess = (t.pnlPct ?? 0) - secRet;
        Object.assign(upd, { sectorExit: secExit, sectorReturn: +secRet.toFixed(3), excess: +excess.toFixed(3), verdict: excess > 0 ? "right" : "wrong" });
      }
    }
    console.log(`${t.id} ${t.ticker}: ${ind} → ${t.sector}/${t.sectorEtf} ⇒ ${sector}/${etf}`, JSON.stringify(upd));
    if (apply) {
      await db().update(schema.trades).set(upd).where(eq(schema.trades.id, t.id));
      await audit("operator", "sector_remap", { tradeId: t.id, from: t.sector, to: sector, industry: ind, reason: "biotech matched 'technology' before 'health' in the sector map" });
    }
  }
  for (const b of ["P", "X"] as const) {
    const open = await db().select().from(schema.trades).where(and(eq(schema.trades.bookId, b), inArray(schema.trades.status, ["open", "pending_entry"])));
    const equity = 100000;
    const ex = sectorExposure(open.map((t) => ({ sector: t.sector, value: (t.entryPrice ?? t.limitPrice ?? 0) * (t.qty ?? 0) })), equity);
    console.log(`R-16 ${b}: ` + ex.map((e) => `${e.sector} ${e.count} pos ${e.pct.toFixed(1)}% ${e.count <= 3 && e.pct <= 30 ? "ok" : "OVER"}`).join(" · "));
  }
  process.exit(0);
})();

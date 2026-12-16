/** Read-only: every order in a book's Alpaca paper account vs the trades in our records (/trades).
 *  Run: npx tsx scripts/match-orders.ts P */
import { config } from "dotenv"; config({ path: ".env.local" });
(async () => {
  const book = (process.argv[2] || "P") as "P" | "X";
  const { listOrders, getPositions } = await import("../lib/alpaca/client");
  const { db, schema } = await import("../lib/db/client");
  const { eq } = await import("drizzle-orm");
  const orders = await listOrders(book, { status: "all", nested: "true", limit: "500", direction: "asc" });
  const trades = await db().select().from(schema.trades).where(eq(schema.trades.bookId, book));
  const byId = new Map(trades.map((t) => [t.entryClientId, t]));
  let bad = 0;
  console.log(`| Alpaca order (client id) | Symbol | Qty | Status | Fill | Legs | Our trade | Our status | Match |`);
  console.log(`|---|---|---|---|---|---|---|---|---|`);
  for (const o of orders) {
    const t = byId.get(o.client_order_id);
    const legs = (o.legs || []).map((l) => `${l.type} ${l.status}${l.filled_avg_price ? ` @${Number(l.filled_avg_price).toFixed(2)}` : ""}`).join("; ");
    const ok = !!t && t.ticker === o.symbol && (o.status === "filled" ? Number(o.filled_qty) === t.qty && Math.abs(Number(o.filled_avg_price) - (t.entryPrice ?? 0)) < 0.01 : t.status === "entry_cancelled" || t.status === "pending_entry");
    if (!ok) bad++;
    console.log(`| ${o.client_order_id} | ${o.symbol} | ${o.qty} | ${o.status} | ${o.filled_avg_price ? `${o.filled_qty} @ $${Number(o.filled_avg_price).toFixed(2)}` : "—"} | ${legs || "—"} | ${t?.id ?? "NONE"} | ${t?.status ?? "—"} | ${ok ? "yes" : "NO"} |`);
  }
  const ids = new Set(orders.map((o) => o.client_order_id));
  const missing = trades.filter((t) => !ids.has(t.entryClientId ?? ""));
  const pos = await getPositions(book);
  const openTrades = trades.filter((t) => t.status === "open" || t.status === "closing");
  console.log(`\nAlpaca parent orders: ${orders.length} · our trades: ${trades.length} · trades with no Alpaca order: ${missing.length ? missing.map((t) => t.id).join(", ") : "none"} · mismatches: ${bad}`);
  console.log(`Alpaca positions: ${pos.map((p) => `${p.symbol} ${p.qty}`).join(", ") || "none"} · our open trades: ${openTrades.map((t) => `${t.ticker} ${t.qty}`).join(", ") || "none"}`);
  process.exit(0);
})();

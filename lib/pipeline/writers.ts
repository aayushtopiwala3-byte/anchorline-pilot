// Reason (§6.4) and lesson (§6.5) writers. AI phrases; numbers come from code; post-check or template.
import { eq } from "drizzle-orm";
import { db, schema } from "../db/client";
import { generateText, numbersGrounded } from "../ai/client";
import { REASON_SYSTEM, LESSON_SYSTEM } from "../ai/prompts";
import { EVENT_LABEL } from "../rules/read";
import { fmtEt } from "../time";

export function reasonFacts(t: typeof schema.trades.$inferSelect, sig: typeof schema.signals.$inferSelect | null) {
  const comp = (sig?.components || {}) as { trust?: number; event?: number; corroboration?: number; confirmation?: number; freshness?: number; penalties?: number };
  const ctx = (sig?.context || {}) as { read?: { event_type?: string; materiality?: number }; publisher?: string; channel?: string; movePct?: number | null };
  const et = ctx.read?.event_type ? EVENT_LABEL[ctx.read.event_type] ?? ctx.read.event_type : "news event";
  return [
    `Ticker: ${t.ticker} (${t.company ?? ""})`,
    `Event: ${et}, materiality ${ctx.read?.materiality ?? "n/a"} of 5`,
    `Headline: ${t.newsHeadline}`,
    `Source: ${t.sourceKey} with trust ${(t.trustAtEntry ?? 0).toFixed(2)}`,
    `Quote: "${t.newsQuote ?? ""}"`,
    `Score: ${(t.score ?? 0).toFixed(1)} of 100 (trust ${comp.trust ?? 0}, event ${comp.event ?? 0}, corroboration ${comp.corroboration ?? 0}, confirmation ${comp.confirmation ?? 0}, freshness ${comp.freshness ?? 0}, penalties ${comp.penalties ?? 0})`,
    `Band: ${t.band} size ${(t.sizePct ?? 0).toFixed(2)}% of portfolio`,
    `Stop: ${(t.stopPct ?? 0).toFixed(2)}% below entry; target ${((t.stopPct ?? 0) * 2).toFixed(2)}% above; must sell by ${fmtEt(t.sellBy)}`,
  ].join("\n");
}

export function templateReason(t: typeof schema.trades.$inferSelect) {
  return `Bought ${t.ticker} because of "${t.newsHeadline}" (${t.sourceKey}). The signal scored ${(t.score ?? 0).toFixed(1)}/100, enough for a ${t.band}-size position of ${(t.sizePct ?? 0).toFixed(2)}% of the portfolio. Risk is capped by a stop ${(t.stopPct ?? 0).toFixed(2)}% below entry held at the broker, and the position must be sold by ${fmtEt(t.sellBy)}.`;
}

export async function writeReason(tradeId: string) {
  const t = (await db().select().from(schema.trades).where(eq(schema.trades.id, tradeId)))[0];
  if (!t || t.reasonText) return;
  const sig = t.signalId ? (await db().select().from(schema.signals).where(eq(schema.signals.id, t.signalId)))[0] : null;
  const facts = reasonFacts(t, sig);
  const r = await generateText("reason_writer", REASON_SYSTEM, facts);
  const ok = r.ok && r.text && numbersGrounded(r.text, facts);
  await db().update(schema.trades).set({ reasonText: ok ? r.text : templateReason(t), reasonMode: ok ? "ai" : "template" }).where(eq(schema.trades.id, tradeId));
}

export async function writeLesson(tradeId: string, trustLine: string) {
  const t = (await db().select().from(schema.trades).where(eq(schema.trades.id, tradeId)))[0];
  if (!t) return;
  const facts = [
    `Ticker ${t.ticker}; return ${(t.pnlPct ?? 0).toFixed(2)}%; benchmark ${t.sectorEtf && t.sectorReturn !== null ? `${t.sectorEtf} ${(t.sectorReturn ?? 0).toFixed(2)}%` : `SPY ${(t.spyReturn ?? 0).toFixed(2)}%`}`,
    `Excess ${(t.excess ?? 0).toFixed(2)}%; verdict ${t.verdict}; exit rule ${t.exitRule}`,
    `Source ${t.sourceKey}; ${trustLine}`,
  ].join("\n");
  const r = await generateText("lesson_writer", LESSON_SYSTEM, facts);
  const ok = r.ok && r.text && numbersGrounded(r.text, facts);
  const tmpl = `${t.ticker} returned ${(t.pnlPct ?? 0).toFixed(2)}% against a benchmark move, an excess of ${(t.excess ?? 0).toFixed(2)}% (${t.verdict}). ${trustLine}.`;
  await db().update(schema.trades).set({ lessonText: ok ? r.text : tmpl }).where(eq(schema.trades.id, tradeId));
}

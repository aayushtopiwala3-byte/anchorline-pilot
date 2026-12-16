// P1-6: entry gates as pure functions, used by the live order path (lib/pipeline/books.ts, signals.ts) AND by the
// golden set on /selftest — so the self-test exercises the deployed logic, not a re-statement of it.

/** R-13: a halt that is still on, resumed within `windowMin`, or started within `windowMin` blocks the entry. */
export function haltBlocks<H extends { code: string | null; haltedAt: Date; resumedAt: Date | null }>(halts: H[], now: Date, windowMin = 30): H | null {
  return haltBlocksImpl(halts, now, windowMin) as H | null;
}
function haltBlocksImpl(halts: { code: string | null; haltedAt: Date; resumedAt: Date | null }[], now: Date, windowMin = 30) {
  const since = new Date(now.getTime() - windowMin * 60000);
  return halts.find((h) => !h.resumedAt || h.resumedAt > since || h.haltedAt > since) ?? null;
}
/** R-13 proxy when the halt feed is unavailable: no trade print for > 5 min, more than 10 min after the open. */
export function staleQuoteBlocks(minutesSinceLastTrade: number | null, minutesSinceOpen: number) {
  return minutesSinceLastTrade !== null && minutesSinceOpen > 10 && minutesSinceLastTrade > 5;
}

/** R-14: an earnings report between today and the sell-by blocks an unrelated catalyst; the earnings news itself
 *  (earnings beat / guidance raise) is allowed. */
export function earningsBlocks(earn: { date: string; hour?: string | null }[], today: string, sellByDate: string, eventType: string) {
  if (["earnings_beat", "guidance_raise"].includes(eventType)) return null;
  return earn.find((e) => (e.date > today && e.date < sellByDate) || (e.date === sellByDate && e.hour === "bmo") || (e.date === today && e.hour === "amc")) ?? null;
}

/** Band after downgrades (R-S1 single source, probation, rumour, risk-off, second opinion disagrees → half). */
export function bandAfterDowngrades(band: "full" | "half" | "none", downgrades: string[]) {
  return band === "full" && downgrades.length ? "half" : band;
}

/** G-18 book isolation. */
export const BOOK_KEY_ENV = { X: ["ALPACA_PRACTICE_KEY_ID", "ALPACA_PRACTICE_SECRET_KEY"], P: ["ALPACA_PILOT_KEY_ID", "ALPACA_PILOT_SECRET_KEY"] } as const;
/** Entries need two different broker accounts; identical numbers in both key pairs stop all entries. */
export function accountsDistinct(practice: string | null | undefined, pilot: string | null | undefined) {
  return !(practice && pilot && practice === pilot);
}
/** A book places orders only between its start date and its end date (ET calendar dates). */
export function bookPhaseFor(today: string, startDate: string, endDate: string) {
  return today < startDate ? "before" : today > endDate ? "after" : "active";
}

/** R-01b: Alpaca paper account numbers start with "PA". Anything else is treated as a live account → halt the book. */
export function isPaperAccountNumber(n: string | null | undefined) {
  return typeof n === "string" && /^PA/.test(n.trim());
}

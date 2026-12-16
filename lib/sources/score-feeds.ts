import { sql } from "drizzle-orm";
import { db } from "../db/client";
import { flags } from "../store";

/** V4 B-4 — the two optional score feeds, as shown on Health and Sources. Off → their points leave the maximum (P0-5). */
export type ScoreFeedRow = { key: string; name: string; flag: string; on: boolean; points: number; what: string; lookups: number; hits: number; status: string };

export async function scoreFeeds(): Promise<ScoreFeedRow[]> {
  const f = await flags().catch(() => ({} as Record<string, boolean>));
  const r = await db().execute(sql`SELECT
      count(*) FILTER (WHERE key LIKE 'insider3:%') AS ins, count(*) FILTER (WHERE key LIKE 'insider3:%' AND value->>'buy' = 'true') AS buys,
      count(*) FILTER (WHERE key LIKE 'wiki3:views:%') AS att, count(*) FILTER (WHERE key LIKE 'wiki3:views:%' AND value->>'spike' = 'true') AS spikes
    FROM kv`).catch(() => ({ rows: [] as unknown[] }));
  const c = (r.rows?.[0] ?? {}) as Record<string, string>;
  const row = (key: string, name: string, flag: string, points: number, what: string, lookups: number, hits: number): ScoreFeedRow => {
    const on = !!f[flag];
    return { key, name, flag, on, points, what, lookups, hits, status: on ? `ON — counts ${points} points` : "deferred — feed off; scores rescaled" };
  };
  return [
    row("insider", "SEC Form 4 insider buying", "insider_feed_enabled", 5, "Open-market buy (code P) ≥ 100 sh and ≥ $10k by an officer or director in the last 30 days → +5 corroboration", Number(c.ins ?? 0), Number(c.buys ?? 0)),
    row("attention", "Wikipedia pageviews (attention)", "attention_feed_enabled", 3, "Yesterday's views of the company article ≥ 2× the 30-day median (median ≥ 50) → +3 confirmation", Number(c.att ?? 0), Number(c.spikes ?? 0)),
  ];
}

// AI resilience (16 Dec): quota, timeouts and outages must never stop trading, lose a Karthik email, or look like a
// breakdown. Pure parts first (rate admission, Retry-After parsing, the fallback path runner, banner level) so the
// tests and /selftest can drive them without a network; the database-backed rate window is at the end.

/** Priority per AI purpose, highest first. 1–3 are needed to trade or to obey Karthik; 4+ can be skipped. */
export const PRIORITY: Record<string, number> = {
  email_interpreter: 1, event_read: 2, reason_writer: 3, second_opinion: 4, debate_bull: 5, debate_bear: 5,
  lesson_writer: 6, report_summary: 6, family_letter: 6, ask: 7,
};
export const priorityOf = (purpose: string) => PRIORITY[purpose] ?? 6;
export const SKIP_LABEL = "skipped to save quota";
export const UNAVAILABLE_LABEL = "AI check unavailable — rules decided";

/** Shared token bucket decision. `used` = primary-model calls in the last 60 s across all instances.
 *  Under 80% of the limit everyone goes; from 80% only priorities 1–3 go (headroom for email, reads, reasons);
 *  at the limit 1–3 wait in the queue and the rest are skipped (not failed). */
export function admit(priority: number, used: number, limit: number): "go" | "wait" | "skip" {
  if (used < limit) return priority >= 4 && used >= Math.floor(limit * 0.8) ? "skip" : "go";
  return priority <= 3 ? "wait" : "skip";
}

/** Seconds to wait from a 429: Retry-After header text or Gemini's RetryInfo "retryDelay":"23s". */
export function parseRetryAfter(err: string): number | null {
  const m = err.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/) ?? err.match(/retry[- ]after["':\s]+(\d+(?:\.\d+)?)/i) ?? err.match(/retry in (\d+(?:\.\d+)?)\s*s/i);
  return m ? Number(m[1]) : null;
}
/** Per-minute limit named in a 429 body ("quotaValue":"10"), if any. */
export function parseQuotaLimit(err: string): number | null {
  const m = err.match(/"quotaValue"\s*:\s*"?(\d+)"?/);
  return m && /PerMinute|per_minute|perminute/i.test(err) ? Number(m[1]) : m ? Number(m[1]) : null;
}
/** The bucket size: 80% of the key's per-minute limit when a 429 has told us, else the configured value (default 10). */
export function bucketSize(learned: number | null, configured: number) {
  return learned && learned > 0 ? Math.max(1, Math.floor(learned * 0.8)) : configured;
}

export type FailKind = "quota" | "timeout" | "schema" | "other";
export function kindOf(err: string): FailKind {
  const e = err.toLowerCase();
  if (/^schema:/.test(e)) return "schema";
  if (/abort|timed? ?out|timeout|deadline/.test(e)) return "timeout";
  if (/429|quota|resource_exhausted|rate.?limit|"code":503|high demand|overloaded|unavailable/.test(e)) return "quota";
  return "other";
}

/** Which way a call ended. primary = first try; retry_after = after honouring Retry-After; fallback_model = the
 *  flash-lite id (separate quota); short_prompt = timeout retry with a shorter prompt; schema_retry = retried with
 *  the validation error; rules_only = AI gave up, the caller's rules path decides; skipped = never sent (quota). */
export type AiPath = "primary" | "retry_after" | "fallback_model" | "short_prompt" | "schema_retry" | "retry" | "rules_only" | "skipped" | "cache";
export type AttemptOpts = { model: string; short: boolean; lastErr: string | null };
export type Outcome<T> = { ok: true; value: T; path: AiPath; model: string; tries: number } | { ok: false; error: string; path: "rules_only"; kind: FailKind; tries: number };

/** The fallback ladder. `attempt` throws on any failure; schema problems must throw an Error whose message starts
 *  with "schema:". On 429: honour Retry-After (if it fits in maxWaitMs) and retry once, then the fallback model once,
 *  then rules-only. On timeout: one retry with a shorter prompt, then rules-only. Schema: one retry with the error. */
export async function runLadder<T>(attempt: (o: AttemptOpts) => Promise<T>, cfg: { primary: string; fallback: string | null; maxWaitMs: number; sleep: (ms: number) => Promise<void>; startWithFallback?: boolean }): Promise<Outcome<T>> {
  let tries = 0;
  const go = async (o: AttemptOpts): Promise<{ v?: T; err?: string }> => {
    tries++;
    try { return { v: await attempt(o) }; } catch (e) { return { err: (e as Error).message || String(e) }; }
  };
  const first: AttemptOpts = { model: cfg.startWithFallback && cfg.fallback ? cfg.fallback : cfg.primary, short: false, lastErr: null };
  let r = await go(first);
  if (r.v !== undefined) return { ok: true, value: r.v, path: first.model === cfg.primary ? "primary" : "fallback_model", model: first.model, tries };
  let err = r.err!; let kind = kindOf(err);
  if (kind === "schema") {
    r = await go({ ...first, lastErr: err.replace(/^schema:\s*/, "") });
    if (r.v !== undefined) return { ok: true, value: r.v, path: "schema_retry", model: first.model, tries };
    err = r.err!; kind = kindOf(err);
    if (kind === "schema") return { ok: false, error: err, path: "rules_only", kind, tries };
  }
  if (kind === "timeout") {
    r = await go({ ...first, short: true });
    if (r.v !== undefined) return { ok: true, value: r.v, path: "short_prompt", model: first.model, tries };
    return { ok: false, error: r.err!, path: "rules_only", kind: kindOf(r.err!), tries };
  }
  if (kind === "quota") {
    if (first.model === cfg.primary) {
      const wait = (parseRetryAfter(err) ?? 2) * 1000;
      if (wait <= cfg.maxWaitMs) {
        await cfg.sleep(wait);
        r = await go(first);
        if (r.v !== undefined) return { ok: true, value: r.v, path: "retry_after", model: first.model, tries };
        err = r.err!;
      }
    }
    if (cfg.fallback && first.model !== cfg.fallback) {
      r = await go({ model: cfg.fallback, short: false, lastErr: null });
      if (r.v !== undefined) return { ok: true, value: r.v, path: "fallback_model", model: cfg.fallback, tries };
      err = r.err!;
    }
    return { ok: false, error: err, path: "rules_only", kind: "quota", tries };
  }
  // other (network etc.): one plain retry
  r = await go(first);
  if (r.v !== undefined) return { ok: true, value: r.v, path: "retry", model: first.model, tries };
  return { ok: false, error: r.err!, path: "rules_only", kind: kindOf(r.err!), tries };
}

/** Banner level for the AI. A fallback that worked is information (grey chip on Overview); amber only if the rules
 *  path ALSO failed or Karthik's email has waited for the interpreter > 15 min; red only if trading stopped. */
export function aiBannerLevel(s: { rate: number; total: number; rulesFailed: number; emailWaitingMin: number | null; tradingStopped: boolean }): "none" | "grey" | "amber" | "red" {
  if (s.tradingStopped) return "red";
  if (s.rulesFailed > 0 || (s.emailWaitingMin !== null && s.emailWaitingMin > 15)) return "amber";
  if (s.total >= 5 && s.rate > 0.05) return "grey";
  return "none";
}

/** Email fallback decision when the interpreter could not run: act on the regex reading only when it is confident
 *  (it found explicit changes, or the deterministic rule-break / non-Karthik overrides fired); otherwise hold new
 *  entries, acknowledge once, and retry the interpreter every tick. */
export function emailFallback(regex: { kind: string; confidence: number; changes: unknown[] }): "apply_regex" | "hold" {
  if (regex.kind === "rule_break_request" || regex.kind === "loosen_request_non_karthik") return "apply_regex";
  return regex.changes.length && regex.confidence >= 0.8 ? "apply_regex" : "hold";
}

// ---------------- database-backed shared window ----------------
const reserved = { n: 0 }; // calls this instance has started but not yet logged
export async function usedLastMinute(primaryModel: string): Promise<number> {
  const { db } = await import("../db/client");
  const { sql } = await import("drizzle-orm");
  const r = await db().execute(sql`SELECT COUNT(*)::int AS n FROM ai_calls WHERE at > now() - interval '60 seconds' AND cache_hit = false AND model = ${primaryModel} AND COALESCE(path,'') <> 'skipped'`);
  return Number((r.rows?.[0] as { n?: number })?.n ?? 0) + reserved.n;
}
export async function bucketLimit(): Promise<number> {
  const { kvGet } = await import("../store");
  const learned = (await kvGet<number>("ai:rpm_learned").catch(() => null))?.value ?? null;
  return bucketSize(learned, Number(process.env.GEMINI_RPM || 10));
}
export async function learnFromError(err: string) {
  const q = parseQuotaLimit(err);
  if (!q) return;
  const { kvSet } = await import("../store");
  await kvSet("ai:rpm_learned", q).catch(() => {});
}
/** Wait for a slot (priorities 1–3) or say skip. Returns "go", "skip", or "fallback" (waited the max, primary still
 *  full: go straight to the fallback model, which has its own quota). */
export async function acquire(purpose: string, primaryModel: string, maxWaitMs = 15000): Promise<"go" | "skip" | "fallback"> {
  const p = priorityOf(purpose);
  const limit = await bucketLimit();
  const t0 = Date.now();
  for (;;) {
    const d = admit(p, await usedLastMinute(primaryModel), limit);
    if (d === "go") { reserved.n++; return "go"; }
    if (d === "skip") return "skip";
    if (Date.now() - t0 >= maxWaitMs) return "fallback";
    await new Promise((r) => setTimeout(r, 2000));
  }
}
export function release() { reserved.n = Math.max(0, reserved.n - 1); }

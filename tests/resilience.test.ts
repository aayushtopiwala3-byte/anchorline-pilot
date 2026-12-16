import { describe, expect, it } from "vitest";
import { admit, parseRetryAfter, runLadder, aiBannerLevel, emailFallback, priorityOf, bucketSize, type AttemptOpts } from "@/lib/ai/resilience";
import { rulesRead } from "@/lib/rules/read";
import { regexParse, overrideKind } from "@/lib/inbox/process";

// A Gemini 429 body as the SDK surfaces it (RetryInfo + quota details).
const E429 = '{"error":{"code":429,"message":"You exceeded your current quota","status":"RESOURCE_EXHAUSTED","details":[{"@type":"type.googleapis.com/google.rpc.QuotaFailure","violations":[{"quotaMetric":"generativelanguage.googleapis.com/generate_content_free_tier_requests","quotaId":"GenerateRequestsPerMinutePerProjectPerModel-FreeTier","quotaValue":"10"}]},{"@type":"type.googleapis.com/google.rpc.RetryInfo","retryDelay":"31s"}]}}';
const E503 = '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}';
const noSleep = async () => {};
const cfg = { primary: "gemini-3.8-flash", fallback: "gemini-3.5-flash-lite", maxWaitMs: 12000, sleep: noSleep };

describe("rate limiter and priority queue", () => {
  it("priorities follow the brief: email 1, event read 2, reason 3 … Ask 7", () => {
    expect([priorityOf("email_interpreter"), priorityOf("event_read"), priorityOf("reason_writer"), priorityOf("second_opinion"), priorityOf("debate_bear"), priorityOf("lesson_writer"), priorityOf("ask")]).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it("under budget everyone goes; near the limit only 1–3; at the limit 1–3 wait and the rest are skipped", () => {
    expect(admit(7, 3, 10)).toBe("go");
    expect(admit(5, 8, 10)).toBe("skip");
    expect(admit(2, 8, 10)).toBe("go");
    expect(admit(1, 10, 10)).toBe("wait");
    expect(admit(4, 10, 10)).toBe("skip");
  });
  it("bucket sits below the key's limit when a 429 has told us, else the configured default", () => {
    expect(bucketSize(10, 10)).toBe(8);
    expect(bucketSize(null, 10)).toBe(10);
  });
  it("reads Retry-After from Gemini's RetryInfo", () => {
    expect(parseRetryAfter(E429)).toBe(31);
    expect(parseRetryAfter("Retry-After: 5")).toBe(5);
    expect(parseRetryAfter(E503)).toBeNull();
  });
});

describe("fallback ladder", () => {
  it("429 → honours a short Retry-After and retries once", async () => {
    let n = 0; const slept: number[] = [];
    const out = await runLadder(async () => { n++; if (n === 1) throw new Error('{"error":{"code":429,"details":[{"retryDelay":"3s"}]}}'); return "ok"; }, { ...cfg, sleep: async (ms) => { slept.push(ms); } });
    expect(out).toMatchObject({ ok: true, path: "retry_after" });
    expect(slept).toEqual([3000]);
  });
  it("429 with a long Retry-After → flash-lite once (separate quota), then rules-only", async () => {
    const models: string[] = [];
    const ok = await runLadder(async (o: AttemptOpts) => { models.push(o.model); if (o.model === cfg.primary) throw new Error(E429); return "lite"; }, cfg);
    expect(ok).toMatchObject({ ok: true, path: "fallback_model", model: "gemini-3.5-flash-lite" });
    const fail = await runLadder(async () => { throw new Error(E429); }, cfg);
    expect(fail).toMatchObject({ ok: false, path: "rules_only", kind: "quota" });
  });
  it("timeout → one retry with a shorter prompt, then rules-only", async () => {
    const seen: boolean[] = [];
    const out = await runLadder(async (o) => { seen.push(o.short); if (!o.short) throw new Error("The operation was aborted due to timeout"); return "short"; }, cfg);
    expect(out).toMatchObject({ ok: true, path: "short_prompt" });
    expect(seen).toEqual([false, true]);
    const fail = await runLadder(async () => { throw new Error("aborted: timeout"); }, cfg);
    expect(fail).toMatchObject({ ok: false, path: "rules_only", kind: "timeout", tries: 2 });
  });
});

// 429 storm: every AI call refused for 30 minutes (30 ticks). Trading must still decide by rules, quickly.
describe("429 storm (30 min) and 1-hour outage", () => {
  const headline = "Acme Corp announces $2.1 billion contract award from the U.S. Army";
  const decideOneTick = async (fail: string) => {
    const t0 = Date.now(); let sleptMs = 0;
    const ai = await runLadder(async () => { throw new Error(fail); }, { ...cfg, sleep: async (ms) => { sleptMs += ms; } });
    const read = ai.ok ? null : rulesRead({ channel: "press_release", headline, body: headline, tickers: ["ACME"] });
    return { ai, read, ms: Date.now() - t0, sleptMs };
  };
  it("429 storm: every tick falls back to rules and still produces a read; no tick waits on a long Retry-After", async () => {
    for (let tick = 0; tick < 30; tick++) {
      const r = await decideOneTick(E429);
      expect(r.ai).toMatchObject({ ok: false, path: "rules_only" });
      expect(r.read?.event_type).toBe("contract_win");
      expect(r.sleptMs).toBe(0); // 31 s Retry-After is longer than the 12 s we may wait inside a tick
    }
    // the fallbacks worked, so this is information (grey), not a warning
    expect(aiBannerLevel({ rate: 1, total: 120, rulesFailed: 0, emailWaitingMin: null, tradingStopped: false })).toBe("grey");
  });
  it("1-hour outage (503 high demand): same — rules decide, banner grey, never red", async () => {
    for (let tick = 0; tick < 60; tick++) {
      const r = await decideOneTick(E503);
      expect(r.ai.ok).toBe(false);
      expect(r.read).not.toBeNull();
    }
    expect(aiBannerLevel({ rate: 1, total: 240, rulesFailed: 0, emailWaitingMin: null, tradingStopped: false })).toBe("grey");
  });
  it("amber only when rules also fail or Karthik's email waits > 15 min; red only when trading stopped", () => {
    expect(aiBannerLevel({ rate: 1, total: 50, rulesFailed: 1, emailWaitingMin: null, tradingStopped: false })).toBe("amber");
    expect(aiBannerLevel({ rate: 0.5, total: 50, rulesFailed: 0, emailWaitingMin: 16, tradingStopped: false })).toBe("amber");
    expect(aiBannerLevel({ rate: 0.5, total: 50, rulesFailed: 0, emailWaitingMin: 10, tradingStopped: false })).toBe("grey");
    expect(aiBannerLevel({ rate: 0.5, total: 50, rulesFailed: 0, emailWaitingMin: null, tradingStopped: true })).toBe("red");
    expect(aiBannerLevel({ rate: 0.02, total: 50, rulesFailed: 0, emailWaitingMin: null, tradingStopped: false })).toBe("none");
  });
});

// Emails can never be lost. Simulates the inbox decision processOne makes on each tick (lib/inbox/process.ts):
// interpreter result → regex fallback → emailFallback → hold + one ack, or apply.
describe("Karthik's email during 30 minutes of 429s", () => {
  type State = { status: "new" | "awaiting_ai" | "processed"; acks: number; hold: boolean; applied: unknown[] | null; mode: string | null };
  const tick = (st: State, text: string, aiResult: { ok: true; changes: unknown[] } | { ok: false }) => {
    if (st.status === "processed") return st;
    if (aiResult.ok) return { ...st, status: "processed" as const, hold: false, applied: aiResult.changes, mode: "ai" };
    const parsed = regexParse(text); parsed.kind = overrideKind(parsed.kind, text);
    if (emailFallback(parsed) === "apply_regex") return { ...st, status: "processed" as const, hold: false, applied: parsed.changes, mode: "regex" };
    return { ...st, status: "awaiting_ai" as const, hold: true, acks: st.acks + (st.status === "new" ? 1 : 0) };
  };
  it("explicit numbers: applied at once by the regex reader (no hold, no waiting)", () => {
    const text = "Hi team, from today no single position above 8% of the portfolio. — Karthik";
    const st = tick({ status: "new", acks: 0, hold: false, applied: null, mode: null }, text, { ok: false });
    expect(st).toMatchObject({ status: "processed", hold: false, mode: "regex" });
    expect((st.applied as { param: string; value: number }[])[0]).toMatchObject({ param: "position_limit_pct", value: 8 });
  });
  it("vague wording: held + acknowledged once, entries held for 30 ticks, then applied and confirmed when the AI returns", () => {
    const text = "Hi, please be a little more careful for the rest of the week. — Karthik";
    let st: State = { status: "new", acks: 0, hold: false, applied: null, mode: null };
    for (let minute = 0; minute < 30; minute++) {
      st = tick(st, text, { ok: false });
      expect(st.status).toBe("awaiting_ai");
      expect(st.hold).toBe(true); // R-IH: no new entries; exits continue
    }
    expect(st.acks).toBe(1); // "received — holding new entries until parsed", sent once
    st = tick(st, text, { ok: true, changes: [{ param: "size_full_pct", op: "set", value: 4 }] });
    expect(st).toMatchObject({ status: "processed", hold: false, mode: "ai" });
    expect(st.applied).toHaveLength(1);
  });
});

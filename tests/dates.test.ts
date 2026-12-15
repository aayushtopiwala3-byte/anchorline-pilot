import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { normalizeChanges } from "@/lib/inbox/process";

const ch = (param: string, value: unknown, effective_from: string | null = null, quote = "q") => ({ param, op: "set" as const, value: value as never, applies_to_existing: null, effective_from, quote });

describe("email date normalisation (model output is never trusted for calendars)", () => {
  beforeAll(() => { vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-15T17:30:00Z")); }); // Tue 12:30 ET
  afterAll(() => vi.useRealTimers());

  it("moves a wrong-year pilot end date into the current year", async () => {
    const r = await normalizeChanges([ch("pilot_end_date", "2020-12-31")], "Extend the pilot to 31 December.");
    expect(r.changes[0].value).toBe("2026-12-31");
  });
  it("caps a close-out at 15 minutes before the close and fixes the year", async () => {
    const r = await normalizeChanges([ch("flatten_all_by", "2020-12-17T16:00:00-05:00")], "Close everything by Thursday's close.");
    expect(new Date(r.changes[0].value as string).toISOString()).toBe("2026-12-17T20:45:00.000Z");
  });
  it("drops a close-out time that is already past instead of flattening at once", async () => {
    const r = await normalizeChanges([ch("flatten_all_by", "2026-12-14T15:45:00-05:00")], "Close everything by Monday's close.");
    expect(r.changes.find((c) => c.param === "flatten_all_by")).toBeUndefined();
    expect(r.notes.join(" ")).toMatch(/already past/);
  });
  it("turns a future pause into a paused_from window and covers the named weekday", async () => {
    const r = await normalizeChanges([ch("trading_paused", true, "2026-12-16T05:00:00Z", "Pause all new trades tomorrow (Thursday)"), ch("paused_until", "2026-12-17T04:59:00Z", null, "Pause all new trades tomorrow (Thursday)")], "Pause all new trades tomorrow (Thursday).");
    const pause = r.changes.find((c) => c.param === "trading_paused")!;
    expect(pause.effective_from).toBeNull();
    const from = r.changes.find((c) => c.param === "paused_from")!.value as string;
    const until = r.changes.find((c) => c.param === "paused_until")!.value as string;
    expect(new Date(from).getTime()).toBeLessThanOrEqual(new Date("2026-12-17T05:00:00Z").getTime());
    expect(new Date(until).getTime()).toBeGreaterThanOrEqual(new Date("2026-12-18T04:58:00Z").getTime());
    expect(r.notes.join(" ")).toMatch(/confirm/);
  });
});

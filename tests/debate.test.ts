import { describe, it, expect, vi } from "vitest";
import { debateBand } from "../lib/rules/debate";

vi.mock("../lib/ai/client", () => ({
  ceilingHit: vi.fn(async () => false),
  generateJson: vi.fn(async (o: { purpose: string }) => {
    if (o.purpose === "debate_bull") return { ok: true, cost: 0, cached: false, data: { thesis: "Contract adds revenue.", catalyst_path: "re-rating", supporting_quote: "Acme signs a five-year supply contract" } };
    return { ok: true, cost: 0, cached: false, data: globalThis.__bear };
  }),
}));
declare global { var __bear: unknown }
const { runDebate } = await import("../lib/ai/debate");
const doc = { headline: "Acme signs a five-year supply contract", body: "Acme also announced a $50 million at-the-market offering of common stock.", ticker: "ACME", channel: "benzinga", publisher: null };

describe("B-2 debate rule", () => {
  it("any verified flag takes full → half", () => {
    expect(debateBand("full", { red_flags: ["already_priced_in"], verified: true }).band).toBe("half");
    expect(debateBand("full", { red_flags: ["dilution_or_offering"], verified: true }).band).toBe("half");
  });
  it("only dilution or guidance contradiction blocks a half-size trade", () => {
    expect(debateBand("half", { red_flags: ["dilution_or_offering"], verified: true })).toMatchObject({ band: "none", blockedBy: "dilution_or_offering" });
    expect(debateBand("half", { red_flags: ["guidance_contradiction"], verified: true }).band).toBe("none");
    expect(debateBand("half", { red_flags: ["litigation_or_regulatory"], verified: true }).band).toBe("half");
    expect(debateBand("half", { red_flags: ["already_priced_in", "low_quality_source"], verified: true }).band).toBe("half");
  });
  it("unverified or 'none' flags change nothing; the bull never upgrades", () => {
    expect(debateBand("half", { red_flags: ["dilution_or_offering"], verified: false })).toMatchObject({ band: "half", changed: false });
    expect(debateBand("full", { red_flags: ["none"], verified: true }).band).toBe("full");
    expect(debateBand("none", { red_flags: ["none"], verified: true }).band).toBe("none");
  });
});

describe("B-2 debate with mocked AI", () => {
  it("verified dilution quote → half-size trade blocked", async () => {
    globalThis.__bear = { thesis: "Dilution.", red_flags: ["dilution_or_offering"], invalidation_trigger: "offering withdrawn", supporting_quote: "Acme also announced a $50 million at-the-market offering of common stock." };
    const r = await runDebate(doc, "half");
    expect(r.bear?.verified).toBe(true);
    expect(r.outcome).toMatchObject({ band: "none", blockedBy: "dilution_or_offering" });
    expect(r.bull?.verified).toBe(true);
  });
  it("unverified dilution quote → ignored", async () => {
    globalThis.__bear = { thesis: "Dilution.", red_flags: ["dilution_or_offering"], invalidation_trigger: "x", supporting_quote: "Acme plans to sell 20 million new shares next week." };
    const r = await runDebate(doc, "half");
    expect(r.bear?.verified).toBe(false);
    expect(r.outcome).toMatchObject({ band: "half", changed: false });
  });
});

describe("B-2 debate schema", () => {
  it("a bear with nothing to quote (nulls) parses as empty, not a failure", async () => {
    const { BearSchema } = await import("../lib/ai/debate");
    const r = BearSchema.safeParse({ thesis: "No red flags.", red_flags: ["none"], invalidation_trigger: null, supporting_quote: null });
    expect(r.success && r.data.supporting_quote).toBe("");
  });
});

describe("B-2 tolerant schema (live failures 16 Dec)", () => {
  it("trims an over-long quote and thesis, drops unknown flags, never rejects", async () => {
    const { BearSchema } = await import("../lib/ai/debate");
    const r = BearSchema.safeParse({ thesis: Array(80).fill("w").join(" "), red_flags: ["dilution_or_offering", "made_up"], invalidation_trigger: null, supporting_quote: "q".repeat(900) });
    expect(r.success).toBe(true);
    if (r.success) { expect(r.data.supporting_quote.length).toBe(600); expect(r.data.thesis.split(" ").length).toBe(60); expect(r.data.red_flags).toEqual(["dilution_or_offering"]); }
  });
});


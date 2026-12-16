import { describe, it, expect } from "vitest";
import { runGolden } from "../lib/golden";

describe("rules golden set (§11.1, §11.2 pure parts)", () => {
  for (const r of runGolden()) {
    it(`${r.id} ${r.name}`, () => { expect(r.got).toBe(r.expected); });
  }
});

import { scoreSignal as scoreV2, NEAR_MISS_BAND, RULES_VERSION } from "../lib/rules/score";
describe("v2 scoring rules (P0-1)", () => {
  const base = { trust: 0.6, eventWeight: 0.9, materiality: 4, hasTierA: true, independentPublishers: 2, insiderBuy: false, movePct: 2, relVol: 3, attentionSpike: false, ageMinutes: 10, sincePrevClose: true, isRumour: false, earningsContradiction: false };
  it("risk-off no longer subtracts points (sizes are halved elsewhere)", () => {
    expect(RULES_VERSION).toBe(2);
    expect(scoreV2({ ...base, riskOff: true }).total).toBe(scoreV2({ ...base, riskOff: false }).total);
    expect(scoreV2({ ...base, riskOff: true }).penalties).toBe(0);
  });
  it("rumour and earnings contradiction penalties still apply", () => {
    expect(scoreV2({ ...base, riskOff: false, isRumour: true }).penalties).toBe(-20);
  });
  it("near-miss band is 15 points", () => { expect(NEAR_MISS_BAND).toBe(15); });
});

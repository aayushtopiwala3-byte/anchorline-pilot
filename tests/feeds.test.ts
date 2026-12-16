import { describe, it, expect } from "vitest";
import { parseForm4 } from "../lib/sources/insider";
import { attentionSpike, cleanCompanyName, COMPANY_DESC } from "../lib/sources/attention";
import { scoreSignal } from "../lib/rules/score";

const form4 = (code: string, dir: string, off: string, ad = "A") => `<ownershipDocument><reportingOwner><reportingOwnerId><rptOwnerName>Doe Jane</rptOwnerName></reportingOwnerId>
<reportingOwnerRelationship><isDirector>${dir}</isDirector><isOfficer>${off}</isOfficer><officerTitle>CFO</officerTitle></reportingOwnerRelationship></reportingOwner>
<nonDerivativeTable><nonDerivativeTransaction><transactionCoding><transactionCode>${code}</transactionCode></transactionCoding>
<transactionAmounts><transactionShares><value>1000</value></transactionShares><transactionPricePerShare><value>12.5</value></transactionPricePerShare>
<transactionAcquiredDisposedCode><value>${ad}</value></transactionAcquiredDisposedCode></transactionAmounts></nonDerivativeTransaction></nonDerivativeTable></ownershipDocument>`;

describe("B-4 insider feed (Form 4)", () => {
  it("open-market purchase by an officer counts", () => {
    expect(parseForm4(form4("P", "0", "1"))).toMatchObject({ buy: true, filer: "Doe Jane", role: "CFO", shares: 1000, price: 12.5 });
  });
  it("a sale, a grant, or a purchase by a non-officer doesn't", () => {
    expect(parseForm4(form4("S", "1", "0", "D")).buy).toBe(false);
    expect(parseForm4(form4("A", "1", "0")).buy).toBe(false);
    expect(parseForm4(form4("P", "0", "0")).buy).toBe(false);
  });
});

describe("B-4 attention feed (Wikipedia)", () => {
  it("spike when yesterday ≥ 2× the 30-day median", () => {
    expect(attentionSpike([...Array(30).fill(100), 250])).toMatchObject({ spike: true, median30: 100, ratio: 2.5 });
    expect(attentionSpike([...Array(30).fill(100), 150])?.spike).toBe(false);
    expect(attentionSpike([1, 2, 3])).toBeNull();
  });
  it("company names are cleaned for the title search", () => {
    expect(cleanCompanyName("Iridium Communications Inc. Common Stock")).toBe("Iridium Communications");
  });
});

describe("B-4 tightened after the 24 h replay", () => {
  it("reads the price when a footnote follows it", () => {
    const x = form4("P", "1", "0").replace("<value>12.5</value>", "<value>142.91</value> <footnoteId id=\"F2\"/>");
    expect(parseForm4(x).price).toBe(142.91);
  });
  it("token insider buys don't count (< 100 shares or < $10,000)", () => {
    const x = (sh: number, px: number) => form4("P", "1", "0").replace("<value>1000</value>", `<value>${sh}</value>`).replace("<value>12.5</value>", `<value>${px}</value>`);
    expect(parseForm4(x(43, 300)).buy).toBe(false);
    expect(parseForm4(x(500, 10)).buy).toBe(false);
    expect(parseForm4(x(1500, 20)).buy).toBe(true);
  });
  it("quiet pages are 'not enough data'; only company articles match", () => {
    expect(attentionSpike([...Array(30).fill(4), 11])).toBeNull();
    expect(COMPANY_DESC.test("American multinational mass media and entertainment conglomerate")).toBe(true);
    expect(COMPANY_DESC.test("American animator and film producer (1901–1966)")).toBe(false);
    expect(cleanCompanyName("The Walt Disney Company")).toBe("The Walt Disney Company");
  });
});

describe("B-4 on/off rescaling", () => {
  const base = { trust: 0.6, eventWeight: 0.8, materiality: 4, hasTierA: true, independentPublishers: 1, movePct: 3, relVol: 2.5, ageMinutes: 20, sincePrevClose: true, isRumour: false, riskOff: false, earningsContradiction: false };
  it("both feeds off → out of 92; both on and positive → out of 100 with +8 raw", () => {
    const off = scoreSignal({ ...base, insiderBuy: false, attentionSpike: false, feeds: { insider: false, attention: false } });
    const on = scoreSignal({ ...base, insiderBuy: true, attentionSpike: true, feeds: { insider: true, attention: true } });
    expect(on.raw! - off.raw!).toBe(8);
    expect(off.total).toBeCloseTo((off.raw! / 92) * 100, 1);
    expect(on.total).toBeCloseTo(on.raw!, 1);
  });
  it("feed on but nothing found → counts as 0 out of 100 (not rescaled)", () => {
    const r = scoreSignal({ ...base, insiderBuy: false, attentionSpike: false, feeds: { insider: true, attention: true } });
    expect(r.total).toBeCloseTo(r.raw!, 1);
  });
});

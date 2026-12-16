import { describe, it, expect } from "vitest";
import { GENESIS, rowHash, verifyRows, canonical, type ChainRow } from "../lib/audit-chain";

function chain(rows: ChainRow[]) {
  let prev = GENESIS;
  return rows.map((r) => { const h = rowHash(prev, r); const out = { ...r, prevHash: prev, entryHash: h }; prev = h; return out; });
}
const base: ChainRow[] = [1, 2, 3, 4].map((id) => ({ id, actor: "system", action: `a${id}`, detail: { n: id, nested: { b: 1, a: 2 } }, at: new Date(Date.UTC(2026, 11, 16, 12, id)) }));

describe("B-3 audit chain", () => {
  it("canonical JSON ignores key order", () => {
    expect(canonical({ b: 1, a: { d: 2, c: 3 } })).toBe(canonical({ a: { c: 3, d: 2 }, b: 1 }));
  });
  it("an untouched chain verifies from genesis", () => {
    expect(verifyRows(chain(base), GENESIS)).toEqual({ ok: true, n: 4, firstBadId: null });
  });
  it("editing one row's detail breaks verification at that row", () => {
    const c = chain(base);
    c[2] = { ...c[2], detail: { n: 999, nested: { a: 2, b: 1 } } };
    expect(verifyRows(c, GENESIS)).toMatchObject({ ok: false, firstBadId: 3 });
  });
  it("deleting a row breaks the link at the next row", () => {
    const c = chain(base); c.splice(1, 1);
    expect(verifyRows(c, GENESIS)).toMatchObject({ ok: false, firstBadId: 3 });
  });
});

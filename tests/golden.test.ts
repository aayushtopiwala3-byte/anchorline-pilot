import { describe, it, expect } from "vitest";
import { runGolden } from "../lib/golden";

describe("rules golden set (§11.1, §11.2 pure parts)", () => {
  for (const r of runGolden()) {
    it(`${r.id} ${r.name}`, () => { expect(r.got).toBe(r.expected); });
  }
});

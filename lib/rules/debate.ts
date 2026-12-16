/** V4 B-2 — Bull/Bear debate. The AI argues both sides; this rule decides. The bear can only take risk away
 *  (it needs a red flag backed by a quote we find in the source text); the bull can never force or upsize a trade. */
export const RED_FLAGS = ["already_priced_in", "dilution_or_offering", "litigation_or_regulatory", "guidance_contradiction", "low_quality_source", "none"] as const;
export type RedFlag = (typeof RED_FLAGS)[number];
/** Only these block a half-size trade outright; any other verified flag only takes full → half. */
export const BLOCKING_FLAGS: RedFlag[] = ["dilution_or_offering", "guidance_contradiction"];

export type DebateSide = { thesis: string; quote: string | null; verified: boolean };
export type BearSide = DebateSide & { red_flags: RedFlag[]; invalidation_trigger: string };
export type BullSide = DebateSide & { catalyst_path: string };
export type Band = "full" | "half" | "none";

export type DebateOutcome = {
  band: Band;
  changed: boolean;
  /** verified flags that counted (empty if the bear's quote wasn't found) */
  flags: RedFlag[];
  blockedBy: RedFlag | null;
  note: string;
};

/** Apply the bear's verified red flags to a band. Unverified evidence is ignored ("no evidence"). */
export function debateBand(band: Band, bear: Pick<BearSide, "red_flags" | "verified"> | null): DebateOutcome {
  const flags = bear && bear.verified ? bear.red_flags.filter((f) => f !== "none") : [];
  if (band === "none" || !flags.length) {
    return { band, changed: false, flags, blockedBy: null, note: !bear ? "no debate" : !bear.verified && bear.red_flags.some((f) => f !== "none") ? "bear quote not found in the source — ignored" : "no verified red flag" };
  }
  if (band === "full") return { band: "half", changed: true, flags, blockedBy: null, note: `bear red flag: ${flags.join(", ")} → full to half` };
  const blocking = flags.find((f) => BLOCKING_FLAGS.includes(f)) ?? null;
  if (blocking) return { band: "none", changed: true, flags, blockedBy: blocking, note: `bear red flag: ${blocking}` };
  return { band, changed: false, flags, blockedBy: null, note: `bear red flag: ${flags.join(", ")} — kept at half (only dilution or a guidance contradiction blocks)` };
}

// §9c learning maths. Pure and deterministic.

export function outcomeScore(excessPct: number) {
  // s = clamp(0.5 + excess / 8%, 0, 1); excess in percent units
  return Math.max(0, Math.min(1, 0.5 + excessPct / 8));
}
export function noiseWeight(excessPct: number) {
  return Math.abs(excessPct) < 0.5 ? 0.5 : 1;
}

export function updateBeta(a: number, b: number, s: number, w: number) {
  return { a: a + w * s, b: b + w * (1 - s) };
}

export type Status = "trusted" | "neutral" | "probation" | "red_flag";
export function statusFor(mean: number, n: number, consecutiveWrong: number): Status {
  if (mean < 0.35 || consecutiveWrong >= 3) return "red_flag";
  if (mean < 0.45) return "probation";
  if (mean >= 0.65 && n >= 3) return "trusted";
  return "neutral";
}
export const isWrong = (s: number) => s < 0.3;

export const STATUS_ICON: Record<string, string> = { trusted: "⭐", neutral: "⚪", probation: "🟠", red_flag: "🔴" };
export const STATUS_LABEL: Record<string, string> = { trusted: "Trusted", neutral: "Neutral", probation: "Probation", red_flag: "Red-flagged" };

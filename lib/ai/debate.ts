import { z } from "zod";
import { generateJson, ceilingHit } from "./client";
import { eventReaderUser } from "./prompts";
import { quoteFound } from "../rules/read";
import { RED_FLAGS, debateBand, type Band, type BearSide, type BullSide, type DebateOutcome } from "../rules/debate";

/** V4 B-2 — two strict-JSON Gemini calls; quotes are checked against the source text here, never trusted. */
// Over-long or missing fields are trimmed or blanked rather than rejected (an over-long answer failed twice even with the
// retry). A trimmed quote is still verified word for word against the source, so nothing gets looser.
const optText = (max: number) => z.string().nullish().transform((v) => (v ?? "").slice(0, max));
const thesisText = z.string().nullish().transform((v) => (v ?? "").split(/\s+/).filter(Boolean).slice(0, 60).join(" "));
const flagList = z.array(z.string()).nullish().transform((v) => (v ?? []).filter((f): f is (typeof RED_FLAGS)[number] => (RED_FLAGS as readonly string[]).includes(f)).slice(0, 5));

export const BullSchema = z.object({
  thesis: thesisText,
  catalyst_path: optText(400),
  supporting_quote: optText(600),
});
export const BearSchema = z.object({
  thesis: thesisText,
  red_flags: flagList,
  invalidation_trigger: optText(400),
  supporting_quote: optText(600),
});

export const DEBATE_V = "debate-v1";
const BULL_SYSTEM = `You argue the BULL case for buying the stock because of this news, from the text only.
Return JSON: thesis (at most 60 words), catalyst_path (how the news could lift the price over the next 1-3 trading days),
supporting_quote (one sentence copied EXACTLY, word for word, from the document that supports your thesis).
Do not invent facts or numbers. If nothing supports a bull case, say so in the thesis and quote the most relevant sentence.`;
const BEAR_SYSTEM = `You argue the BEAR case against buying the stock because of this news, from the text only.
Return JSON: thesis (at most 60 words), red_flags (array of: already_priced_in, dilution_or_offering, litigation_or_regulatory,
guidance_contradiction, low_quality_source, none), invalidation_trigger (what would prove the trade wrong),
supporting_quote (one sentence copied EXACTLY, word for word, from the document that shows the red flag).
Only list a red flag if the document itself shows it (e.g. a share offering, an ATM program, convertible notes, lowered or
contradicting guidance, a lawsuit or regulatory action). Otherwise return ["none"]. Do not speculate.`;

export type DebateResult = {
  status: "ran" | "skipped_ceiling" | "failed";
  bull: BullSide | null;
  bear: BearSide | null;
  outcome: DebateOutcome;
  cost: number;
};

export async function runDebate(input: { headline: string; body: string; ticker: string; channel: string; publisher: string | null }, band: Band): Promise<DebateResult> {
  const user = eventReaderUser({ headline: input.headline, body: input.body, tickers: [input.ticker], channel: input.channel, publisher: input.publisher });
  if (await ceilingHit("debate")) return { status: "skipped_ceiling", bull: null, bear: null, outcome: { ...debateBand(band, null), note: "debate skipped — AI cost ceiling reached (no downgrade)" }, cost: 0 };
  const text = `${input.headline}. ${input.body}`;
  const [b, r] = await Promise.all([
    generateJson({ purpose: "debate_bull", promptVersion: DEBATE_V, system: BULL_SYSTEM, user, schema: BullSchema, temperature: 0 }),
    generateJson({ purpose: "debate_bear", promptVersion: DEBATE_V, system: BEAR_SYSTEM, user, schema: BearSchema, temperature: 0 }),
  ]);
  const cost = b.cost + r.cost;
  const bull: BullSide | null = b.ok ? { thesis: b.data.thesis, catalyst_path: b.data.catalyst_path, quote: b.data.supporting_quote, verified: quoteFound(b.data.supporting_quote, text) } : null;
  const bear: BearSide | null = r.ok ? { thesis: r.data.thesis, red_flags: r.data.red_flags.length ? r.data.red_flags : ["none"], invalidation_trigger: r.data.invalidation_trigger, quote: r.data.supporting_quote, verified: quoteFound(r.data.supporting_quote, text) } : null;
  if (!bear) return { status: "failed", bull, bear, outcome: { ...debateBand(band, null), note: "AI check unavailable — rules decided (no downgrade)" }, cost };
  return { status: "ran", bull, bear, outcome: debateBand(band, bear), cost };
}

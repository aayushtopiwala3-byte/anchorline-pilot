import { Card, AiLabel } from "@/components/ui";

type Side = { thesis: string; quote: string | null; verified: boolean; catalyst_path?: string; red_flags?: string[]; invalidation_trigger?: string } | null;
export type DebateCtx = { status: "ran" | "skipped_ceiling" | "failed"; bull: Side; bear: Side; outcome: { band: string; changed: boolean; note: string; blockedBy: string | null } } | null | undefined;

/** V4 B-2: both sides of the AI debate, side by side. The rule outcome is shown under them. */
export function DebateCards({ debate }: { debate: DebateCtx }) {
  if (!debate) return null;
  const side = (title: string, s: Side, extra: React.ReactNode) => (
    <div className="rounded-xl border border-line p-3">
      <div className="mb-1 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-muted">{title} <AiLabel /></div>
      {!s ? <div className="text-[13px] text-muted">Not available.</div> : !s.verified ? (
        <div className="text-[13px] text-muted">No evidence — the quote wasn&apos;t found in the source text, so this side is ignored.<div className="mt-1 text-[12px]">{s.thesis}</div></div>
      ) : (
        <div className="grid gap-1.5 text-[13px]">
          <div>{s.thesis}</div>
          {extra}
          {s.quote && <blockquote className="border-l-2 border-line pl-2 text-[12px] text-muted">“{s.quote.slice(0, 300)}” · found in the source</blockquote>}
        </div>
      )}
    </div>
  );
  return (
    <Card title="Bull / Bear debate" sub="AI argues both sides; the rule decides. The bear can only reduce risk; the bull can never force a trade.">
      {debate.status !== "ran" ? <div className="text-[13px] text-muted">AI check unavailable — rules decided (no downgrade){debate.status === "skipped_ceiling" ? " · AI cost ceiling reached" : " · AI call failed or was skipped to save quota"}.</div> : (
        <div className="grid gap-3 md:grid-cols-2">
          {side("Bull", debate.bull, debate.bull?.catalyst_path ? <div className="text-[12px] text-muted">Path: {debate.bull.catalyst_path}</div> : null)}
          {side("Bear", debate.bear, <div className="text-[12px] text-muted">Red flags: {(debate.bear?.red_flags ?? []).join(", ") || "none"}{debate.bear?.invalidation_trigger ? ` · wrong if: ${debate.bear.invalidation_trigger}` : ""}</div>)}
        </div>
      )}
      <div className={`mt-2 text-[12.5px] ${debate.outcome.changed ? "text-warn" : "text-muted"}`}>Rule outcome (R-DB): {debate.status === "ran" ? debate.outcome.note : "no change — the band the rules gave stands"}</div>
    </Card>
  );
}

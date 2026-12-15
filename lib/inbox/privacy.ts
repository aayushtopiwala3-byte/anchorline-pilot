// The pilot mailbox may also receive unrelated personal mail. Anything shown publicly (dashboard Inbox, daily report
// to REPORT_TO) shows full details only for pilot-related mail; unrelated mail shows a masked sender and no content.
type Row = { authorised: boolean | null; rehearsal: boolean | null; kind: string | null; fromAddr: string | null; fromName: string | null; subject: string | null; latestText: string | null; actionSummary?: string | null };

const RELATED_KINDS = new Set(["spoof", "rule_break_request", "loosen_request_non_karthik", "condition_change", "condition_change_ambiguous", "question", "injection"]);
const RELATED_TEXT = /\b(karthik|anchorline|pilot|condition|position limit|portfolio|trading|paper account|squad_1)\b/i;

export function isPilotRelated(e: Row) {
  return !!e.authorised || !!e.rehearsal || RELATED_KINDS.has(e.kind || "") || RELATED_TEXT.test(`${e.fromName ?? ""} ${e.subject ?? ""} ${(e.latestText ?? "").slice(0, 2000)}`);
}

export function maskAddr(a: string | null) {
  const d = (a || "").split("@")[1];
  return d ? `•••@${d}` : "•••";
}

export function publicEmail<T extends Row>(e: T): T & { hidden: boolean } {
  if (isPilotRelated(e)) return { ...e, hidden: false };
  return { ...e, hidden: true, fromName: null, fromAddr: maskAddr(e.fromAddr), subject: "(unrelated email — content hidden for privacy)", latestText: "", actionSummary: "Not from the authorised address and not about the pilot. Not acted on; no reply." };
}

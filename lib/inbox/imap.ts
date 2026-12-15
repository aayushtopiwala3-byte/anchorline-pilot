// R3/R6: poll INBOX, [Gmail]/Spam (moved to Inbox) and [Gmail]/All Mail every 2 minutes; store before processing.
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { db, schema } from "../db/client";
import { env } from "../env";
import { kvGet, kvSet } from "../store";

export function stripQuoted(text: string) {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: string[] = [];
  for (const l of lines) {
    if (/^\s*>/.test(l)) continue;
    if (/^On .{5,200}wrote:\s*$/.test(l.trim())) break;
    if (/^-{2,}\s*(Original Message|Forwarded message)\s*-{2,}/i.test(l.trim())) break;
    if (/^From:\s.+/.test(l.trim()) && out.length > 0 && /^(Sent|Date):/m.test(lines.slice(lines.indexOf(l), lines.indexOf(l) + 4).join("\n"))) break;
    out.push(l);
  }
  return out.join("\n").trim();
}

export async function pollInbox(): Promise<{ stored: number; folders: Record<string, number>; error?: string }> {
  const user = env("GMAIL_ADDRESS"); const pass = env("GMAIL_APP_PASSWORD").replace(/\s+/g, "");
  if (!user || !pass) return { stored: 0, folders: {}, error: "Gmail not configured" };
  const client = new ImapFlow({ host: "imap.gmail.com", port: 993, secure: true, auth: { user, pass }, logger: false, socketTimeout: 20000 });
  const folders: Record<string, number> = {};
  let stored = 0;
  await client.connect();
  try {
    for (const folder of ["INBOX", "[Gmail]/Spam", "[Gmail]/All Mail"]) {
      let lock;
      try { lock = await client.getMailboxLock(folder); } catch { continue; }
      try {
        const since = new Date(Date.now() - 4 * 86400_000);
        const cursorKey = `imap:${folder}:uid`;
        const last = (await kvGet<number>(cursorKey))?.value ?? 0;
        const uids = (await client.search({ since }, { uid: true })) || [];
        const fresh = (uids as number[]).filter((u) => u > last).slice(-40);
        let maxUid = last;
        const toMove: number[] = [];
        for (const uid of fresh) {
          maxUid = Math.max(maxUid, uid);
          const msg = await client.fetchOne(String(uid), { source: true, uid: true }, { uid: true });
          if (!msg || !msg.source) continue;
          const p = await simpleParser(msg.source as Buffer);
          const from = p.from?.value?.[0];
          const fromAddr = (from?.address || "").toLowerCase();
          if (fromAddr === user.toLowerCase()) continue; // our own sent mail (All Mail)
          const messageId = p.messageId || `uid-${folder}-${uid}`;
          const text = p.text || (p.html ? String(p.html).replace(/<[^>]+>/g, " ") : "");
          const authRes = [p.headers.get("authentication-results"), p.headers.get("arc-authentication-results")].flat().filter(Boolean).map(String).join(" | ");
          const r = await db().insert(schema.emailsIn).values({
            messageId, fromAddr, fromName: from?.name || null, toAddr: (Array.isArray(p.to) ? p.to.map((x) => x.text).join(", ") : p.to?.text) || null,
            subject: p.subject || "(no subject)", receivedAt: p.date || new Date(), folder, authResults: authRes.slice(0, 2000),
            bodyText: text.slice(0, 20000), latestText: stripQuoted(text).slice(0, 8000), inReplyTo: p.inReplyTo || null,
            references: Array.isArray(p.references) ? p.references.join(" ") : p.references || null,
            attachments: (p.attachments || []).map((a) => a.filename || "attachment"),
            rehearsal: /\[REHEARSAL\]/i.test(p.subject || ""), status: "new",
          }).onConflictDoNothing().returning({ id: schema.emailsIn.id });
          if (r.length) { stored++; folders[folder] = (folders[folder] || 0) + 1; }
          if (folder === "[Gmail]/Spam" && (fromAddr === env("AUTHORIZED_SENDER").toLowerCase() || /karthik|anchorline|pilot/i.test(`${p.subject || ""} ${text.slice(0, 2000)}`))) toMove.push(uid); // only rescue pilot mail from spam
        }
        if (toMove.length) { try { await client.messageMove(toMove.join(","), "INBOX", { uid: true }); } catch { /* best effort */ } }
        await kvSet(cursorKey, maxUid);
      } finally { lock.release(); }
    }
  } finally { await client.logout().catch(() => {}); }
  return { stored, folders };
}

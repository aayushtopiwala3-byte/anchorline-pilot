import { aiBannerLevel } from "./ai/resilience";
import { scoreFeeds } from "./sources/score-feeds";
// R9 visible health. Anything failing turns it red and shows a banner on every page.
import { desc, eq, gte, sql, and, ne } from "drizzle-orm";
import { PERSONAL_STATUS, personalNote } from "./inbox/privacy";
import { db, schema } from "./db/client";
import { missingEnv } from "./env";
import { getBooks, kvGet } from "./store";
import { getSourceHealth } from "./sources/common";
import { CHANNELS } from "./sources/registry";
import { fmtIst } from "./time";
import { reportStatus } from "./report";
import { isPaperAccountNumber } from "./rules/gates";
import { minutesAgo, etDate } from "./time";
import { getCalendar } from "./alpaca/data";
import { isTradingDay } from "./calendar";

export type HealthItem = { name: string; ok: boolean; detail: string; severity?: "red" | "amber" };

export async function healthSnapshot() {
  const items: HealthItem[] = [];
  const missing = missingEnv();
  items.push({ name: "Environment", ok: missing.length === 0, detail: missing.length ? `missing: ${missing.join(", ")}` : "all required variables set", severity: "red" });
  // V4 B-4: the optional score feeds — shown so their state is never hidden
  try {
    for (const f of await scoreFeeds()) items.push({ name: `Score feed: ${f.name}`, ok: true, detail: `${f.status}${f.lookups ? ` · last check ${f.lookups} stocks, ${f.hits} ${f.key === "insider" ? "buys" : "spikes"}` : ""}`, severity: "amber" });
  } catch { /* informational only */ }
  let lastTickAt: Date | null = null; let bySrc: Record<string, Date> = {};
  try {
    const ticks = await db().select().from(schema.ticks).orderBy(desc(schema.ticks.startedAt)).limit(200);
    lastTickAt = ticks[0]?.startedAt ?? null;
    for (const t of ticks) if (t.src && !bySrc[t.src]) bySrc[t.src] = t.startedAt as Date;
    let marketDay = false;
    try { marketDay = isTradingDay(await getCalendar(), etDate()); } catch { /* ignore */ }
    const stale = minutesAgo(lastTickAt) > (marketDay ? 10 : 30);
    items.push({ name: "Scheduler", ok: !stale && !!lastTickAt, detail: lastTickAt ? `last tick ${Math.round(minutesAgo(lastTickAt))} min ago · ${Object.entries(bySrc).map(([k, v]) => `${k === "github" ? "github (backup — GitHub may delay scheduled runs)" : k}: ${Math.round(minutesAgo(v))}m`).join(" · ")}` : "no ticks yet — set up cron-job.org (README)", severity: "red" });
    const lastErr = ticks.find((t) => t.status === "error");
    items.push({ name: "Last tick status", ok: ticks[0]?.status !== "error", detail: `${ticks[0]?.status ?? "—"}${lastErr ? ` · last error tick #${lastErr.id} ${Math.round(minutesAgo(lastErr.startedAt))} min ago` : ""}`, severity: "amber" });
  } catch (e) { items.push({ name: "Database", ok: false, detail: (e as Error).message, severity: "red" }); bySrc = {}; }

  try {
    const books = await getBooks();
    for (const b of books) {
      items.push({ name: `Alpaca ${b.name} account`, ok: b.configOk !== false, detail: `${b.accountNumber ? `acct …${b.accountNumber.slice(-4)}` : "not connected yet"} · margin×1 / no-shorting ${b.configOk === null ? "unchecked" : b.configOk ? "verified" : "DRIFT"}${b.configCheckedAt ? ` (${Math.round(minutesAgo(b.configCheckedAt))}m ago)` : ""}${b.status === "halted" ? ` · HALTED: ${b.haltedReason}` : ""}`, severity: "red" });
      const recon = await kvGet<{ orphans: { symbol: string }[] }>(`recon:${b.id}`);
      if (recon?.value?.orphans?.length) items.push({ name: `Reconcile ${b.name}`, ok: false, detail: `positions without a trade: ${recon.value.orphans.map((o) => o.symbol).join(", ")}`, severity: "red" });
    }
    const p = books.find((b) => b.id === "P"); const x = books.find((b) => b.id === "X");
    for (const b of [x, p]) if (b?.accountNumber) items.push({ name: `${b.name}: paper account (R-01b)`, ok: isPaperAccountNumber(b.accountNumber), detail: isPaperAccountNumber(b.accountNumber) ? `account …${b.accountNumber.slice(-4)} starts with "PA"` : `account does not start with "PA" — book halted`, severity: "red" });
    if (p && x?.accountNumber && p.accountNumber) items.push({ name: "Books use different accounts", ok: p.accountNumber !== x.accountNumber, detail: p.accountNumber !== x.accountNumber ? "yes" : "SAME ACCOUNT — entries halted", severity: "red" });
    if (p && etDate() < p.startDate) {
      const c = await kvGet<{ clean: boolean; orders: number; positions: number }>("clean:P");
      items.push({ name: "Pilot account clean", ok: !!c?.value?.clean, detail: c ? `${c.value.orders} orders · ${c.value.positions} positions before ${p.startDate}` : "not checked yet", severity: "red" });
    }
  } catch (e) { items.push({ name: "Books", ok: false, detail: (e as Error).message, severity: "red" }); }

  try {
    const sh = await getSourceHealth();
    for (const c of CHANNELS) {
      if (c.dropped) { items.push({ name: `Source · ${c.label}`, ok: true, detail: `dropped: ${c.dropped}`, severity: "amber" }); continue; }
      const h = sh.find((x) => x.channel === c.channel);
      const threshold = c.channel === "nasdaq_halts" ? 99999 : c.role === "trade" ? 360 : 1440;
      const ok = !!h?.lastOkAt && minutesAgo(h.lastOkAt) < threshold;
      items.push({ name: `Source · ${c.label}`, ok: c.channel === "nasdaq_halts" ? true : ok, detail: h ? `${h.lastOkAt ? `ok ${Math.round(minutesAgo(h.lastOkAt))}m ago` : "never ok"} · last +${h.lastCount} · total ${h.itemsTotal}${h.lastError && (!h.lastOkAt || (h.lastErrorAt && h.lastErrorAt > h.lastOkAt)) ? ` · error: ${h.lastError.slice(0, 120)}` : ""}` : "not polled yet", severity: c.role === "trade" && ["benzinga", "sec_8k"].includes(c.channel) ? "red" : "amber" });
    }
  } catch { /* ignore */ }

  try {
    const since = new Date(Date.now() - 24 * 3600_000);
    const ai = await db().select({ total: sql<number>`count(*)`, failed: sql<number>`sum(case when ok then 0 else 1 end)` }).from(schema.aiCalls).where(gte(schema.aiCalls.at, since));
    const tot = Number(ai[0]?.total ?? 0), failed = Number(ai[0]?.failed ?? 0);
    items.push({ name: "AI calls (24 h)", ok: tot === 0 || failed / tot < 0.3, detail: `${tot} calls · ${failed} failed`, severity: "amber" });
    for (const r of await reportStatus()) {
      const lastOk = !r.last || r.last.status === "sent";
      items.push({ name: `Daily report · ${r.name}`, ok: lastOk, severity: "amber",
        detail: `${r.next ? `next ${fmtIst(r.next.due)} (for ${r.next.date})` : "no more reports due"} · to ${r.to.join(", ")} · from ${r.from}${r.last ? ` · last: "${r.last.subject}" — ${r.last.status}${r.last.at ? ` ${fmtIst(r.last.at)}` : ""}` : " · none sent yet"}` });
    }
    const fr = await aiFailures();
    const fmt = (b: Record<string, number>) => AI_REASONS.map((k) => `${AI_REASON_LABEL[k]} ${b[k] ?? 0}`).join(" · ");
    items.push({ name: "AI failures by reason", ok: !fr.amber, detail: `last hour: ${fr.hour.failed}/${fr.hour.total} fell back to rules (${(fr.hour.rate * 100).toFixed(1)}%) — ${fmt(fr.hour.by)} · skipped to save quota ${fr.hour.skipped} · paths ${Object.entries(fr.hour.paths).map(([k, v]) => `${k} ${v}`).join(", ") || "—"} · 24 h: ${fr.day.failed}/${fr.day.total} — ${fmt(fr.day.by)}`, severity: "amber" });
    const out = await db().select({ status: schema.emailsOut.status, c: sql<number>`count(*)` }).from(schema.emailsOut).groupBy(schema.emailsOut.status);
    const inn = await db().select({ c: sql<number>`count(*)` }).from(schema.emailsIn).where(ne(schema.emailsIn.status, PERSONAL_STATUS));
    const pers = await db().select({ c: sql<number>`count(*)` }).from(schema.emailsIn).where(eq(schema.emailsIn.status, PERSONAL_STATUS));
    const failedOut = Number(out.find((o) => o.status === "failed")?.c ?? 0);
    const pendingIn = await db().select({ c: sql<number>`count(*)` }).from(schema.emailsIn).where(and(eq(schema.emailsIn.status, "retry")));
    items.push({ name: "Email", ok: failedOut === 0 && Number(pendingIn[0]?.c ?? 0) === 0, detail: `in ${inn[0]?.c ?? 0} · out sent ${out.find((o) => o.status === "sent")?.c ?? 0} · failed ${failedOut} · retrying ${pendingIn[0]?.c ?? 0} · ${personalNote(Number(pers[0]?.c ?? 0))}`, severity: "amber" });
  } catch { /* ignore */ }
  try {
    // V4 B-3: tamper-evident audit chain (verified every tick, last 500 rows)
    const ac = (await kvGet<{ ok: boolean; n: number; total: number; unsealed: number; firstBadId: number | null; lastAt: string | null; checkedAt: string }>("audit_chain"))?.value;
    items.push({ name: "Audit chain", ok: !ac || ac.ok, severity: "red",
      detail: !ac ? "not verified yet" : ac.ok ? `Audit chain verified ✓ (${ac.total - ac.unsealed} entries${ac.lastAt ? `, last at ${fmtIst(new Date(ac.lastAt))}` : ""}; ${ac.unsealed} waiting to be sealed next tick)` : `BROKEN at row #${ac.firstBadId} — a sealed audit row was changed after it was written` });
  } catch { /* ignore */ }

  const red = items.filter((i) => !i.ok && i.severity !== "amber");
  return { ok: red.length === 0, items, red: red.map((r) => `${r.name}: ${r.detail}`), lastTickAt };
}

/** Cheap version for the banner on every page (3 queries). Full detail lives on /health. */
/** P1-3: AI call failures by reason, last hour and last 24 h. Amber when > 5% of the last hour's calls failed
 *  (at least 5 calls, so one failure overnight doesn't raise a banner). */
export const AI_REASONS = ["schema_invalid", "timeout", "quota", "other"] as const;
export const AI_REASON_LABEL: Record<string, string> = { schema_invalid: "schema invalid", timeout: "timeout", quota: "quota", other: "other" };
/** AI outcome per logical call (16 Dec). A call that fell back to rules is counted once ("rules_only"); calls skipped
 *  to save quota are counted apart and are never failures. Level follows lib/ai/resilience.ts aiBannerLevel. */
export async function aiFailures() {
  const r = await db().execute(sql`SELECT (at > now() - interval '1 hour') AS hr, failure_reason AS reason, ok, COALESCE(path,'') = 'skipped' AS sk,
      COALESCE(path,'') AS path, COUNT(*)::int AS n
    FROM ai_calls WHERE at > now() - interval '24 hours' AND cache_hit = false GROUP BY 1, 2, 3, 4, 5`);
  const rows = (r.rows ?? []) as { hr: boolean; reason: string | null; ok: boolean; sk: boolean; path: string; n: number }[];
  const agg = (hourOnly: boolean) => {
    const sel = rows.filter((x) => (!hourOnly || x.hr));
    const real = sel.filter((x) => !x.sk);
    const total = real.reduce((a, x) => a + x.n, 0); const by: Record<string, number> = {}; const paths: Record<string, number> = {};
    for (const x of real) { if (!x.ok) by[x.reason ?? "other"] = (by[x.reason ?? "other"] ?? 0) + x.n; paths[x.path || "legacy"] = (paths[x.path || "legacy"] ?? 0) + x.n; }
    const failed = Object.values(by).reduce((a, b) => a + b, 0);
    const skipped = sel.filter((x) => x.sk).reduce((a, x) => a + x.n, 0);
    return { total, failed, rate: total ? failed / total : 0, by, skipped, paths };
  };
  const hour = agg(true), day = agg(false);
  // did the rules path itself fail? (signals step errors in the last hour) · is Karthik's email waiting?
  const rf = await db().execute(sql`SELECT COUNT(*)::int AS n FROM tick_steps WHERE at > now() - interval '1 hour' AND status = 'error' AND step IN ('signals','inbox_process')`);
  const rulesFailed = Number((rf.rows?.[0] as { n?: number })?.n ?? 0);
  const hold = (await kvGet<{ since: string } | null>("inbox:hold").catch(() => null))?.value;
  const emailWaitingMin = hold ? minutesAgo(new Date(hold.since)) : null;
  const level = aiBannerLevel({ rate: hour.rate, total: hour.total, rulesFailed, emailWaitingMin, tradingStopped: false });
  return { hour, day, rulesFailed, emailWaitingMin, level, amber: level === "amber" };
}

export async function quickHealth() {
  const red: string[] = [];
  const amber: string[] = [];
  try {
    const f = await aiFailures();
    // a fallback that worked is information (grey chip on Overview), not a warning
    if (f.level === "amber") {
      if (f.rulesFailed) amber.push(`The rules fallback also failed ${f.rulesFailed}× in the last hour (AI unavailable for ${f.hour.failed} of ${f.hour.total} calls)`);
      if (f.emailWaitingMin !== null && f.emailWaitingMin > 15) amber.push(`Karthik's email has waited ${Math.round(f.emailWaitingMin)} min for the interpreter — new entries held, exits continue`);
    }
  } catch { /* ignore */ }
  const missing = missingEnv();
  if (missing.length) red.push(`Missing configuration: ${missing.join(", ")}`);
  let lastTickAt: Date | null = null;
  try {
    const t = await db().select().from(schema.ticks).orderBy(desc(schema.ticks.startedAt)).limit(1);
    lastTickAt = (t[0]?.startedAt as Date) ?? null;
    const books = await getBooks();
    for (const b of books) {
      if (b.status === "halted") red.push(`${b.name} book halted: ${b.haltedReason}`);
      if (b.configOk === false) red.push(`${b.name} account settings drifted (margin/shorting) — entries paused`);
    }
    const p = books.find((b) => b.id === "P"), x = books.find((b) => b.id === "X");
    if (p?.accountNumber && x?.accountNumber && p.accountNumber === x.accountNumber) red.push("Pilot and Practice use the same Alpaca account — entries halted");
    if (!lastTickAt) red.push("No scheduler ticks yet");
    else {
      const age = minutesAgo(lastTickAt);
      const et = new Date().toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", hour12: false });
      const marketish = !/Sat|Sun/.test(et) && (() => { const h = Number(et.split(", ")[1]); return h >= 9 && h < 16; })();
      if (age > (marketish ? 10 : 45)) red.push(`Scheduler stale: last tick ${Math.round(age)} min ago`);
    }
  } catch (e) { red.push(`Database unreachable: ${(e as Error).message.slice(0, 120)}`); }
  return { ok: red.length === 0, red, amber, lastTickAt };
}

/** V4 B-7: one place that says whether the PILOT book is ready for its first session. Built only from the checks
 *  above (no extra broker calls), so it can never disagree with them. */
export function pilotReadiness(items: HealthItem[], startDate: string | null) {
  const find = (pred: (n: string) => boolean) => items.find((i) => pred(i.name));
  const srcBad = items.filter((i) => i.name.startsWith("Source · ") && !i.ok).map((i) => i.name.replace("Source · ", ""));
  const rows: { label: string; ok: boolean; detail: string }[] = [];
  const add = (label: string, it: HealthItem | undefined, fallback = "not checked yet") => rows.push({ label, ok: !!it?.ok, detail: it?.detail ?? fallback });
  rows.push({ label: "Phase", ok: !!startDate, detail: startDate ? `starts ${startDate === etDate() ? "today" : startDate} at the US open, 8:00 pm IST` : "no start date" });
  add("Account clean before start", find((n) => n === "Pilot account clean"), etDate() >= (startDate ?? "") ? "started" : "not checked yet");
  if (startDate && etDate() >= startDate) rows[rows.length - 1] = { label: "Account clean before start", ok: true, detail: "book has started" };
  add("Margin ×1 / no shorting", find((n) => /^Alpaca (Pilot|PILOT)/i.test(n)));
  add("Paper account (PA prefix)", find((n) => /^(Pilot|PILOT): paper account/i.test(n)));
  add("Separate accounts", find((n) => n === "Books use different accounts"));
  add("Scheduler fresh", find((n) => n === "Scheduler"));
  rows.push({ label: "Sources healthy", ok: srcBad.length === 0, detail: srcBad.length ? `not ok: ${srcBad.join(", ")}` : "every feed ok" });
  add("AI failures < 5% (last hour)", find((n) => n === "AI failures by reason"));
  add("Audit chain verified", find((n) => n === "Audit chain"));
  return { ready: rows.every((r) => r.ok), rows };
}

import { asc, eq, inArray } from "drizzle-orm";
import { healthSnapshot, pilotReadiness } from "@/lib/health";
import { getBooks } from "@/lib/store";
import { lastTicks, pipelineCounts, bookSummary } from "@/lib/metrics";
import { db, schema } from "@/lib/db/client";
import { PageHead, Card, Chip, Stat, ErrorBox } from "@/components/ui";
import { fmtIst } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function HealthPage() {
  let data;
  try { data = await Promise.all([healthSnapshot(), lastTicks(25), pipelineCounts(24)]); } catch (e) { return <ErrorBox what="health" error={e} />; }
  const [h, ticks, counts] = data;
  const ids = ticks.map((t) => t.id);
  const steps = ids.length ? await db().select().from(schema.tickSteps).where(inArray(schema.tickSteps.tickId, ids.slice(0, 3))).orderBy(asc(schema.tickSteps.id)) : [];
  const last = ticks[0];
  const pb = (await getBooks()).find((b) => b.id === "P");
  const pr = pilotReadiness(h.items, pb?.startDate ?? null);
  // Book activity from the same shared summary the Overview, Weekly history and /owner use (one source of truth)
  const sums = await Promise.all((["P", "X"] as const).map((b) => bookSummary(b).catch(() => null)));
  return (
    <div className="space-y-5">
      <PageHead title="Health" sub="Real checks, not a status light: freshness of every feed, scheduler gaps, account settings, reconciliation, AI and email. Anything red shows a banner on every page." right={<Chip tone={h.ok ? "good" : "bad"} className="px-3 py-1.5">{h.ok ? "All critical checks pass" : `${h.red.length} critical issue(s)`}</Chip>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Items read (24 h)" value={counts.items} />
        <Stat label="Events clustered" value={counts.events} />
        <Stat label="Signals scored" value={counts.scored} />
        <Stat label="Candidates" value={counts.candidates} />
        <Stat label="Best score" value={counts.best.toFixed(0)} />
      </div>
      <Card title="Pilot readiness" sub="Everything the PILOT book needs before its first session — taken from the checks below" action={<Chip tone={pr.ready ? "good" : "bad"}>{pr.ready ? "Ready" : "Not ready"}</Chip>}>
        <ul className="grid gap-1.5 md:grid-cols-2">
          {pr.rows.map((r) => (
            <li key={r.label} className="flex items-start gap-2 text-[13px]"><span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${r.ok ? "bg-good" : "bg-bad"}`} /><div className="min-w-0"><b className="font-medium">{r.label}</b> <span className="break-words text-[12px] text-muted">· {r.detail}</span></div></li>
          ))}
        </ul>
      </Card>
      <Card title="Book activity" sub="All trades so far, from the shared book summary (same numbers as Overview and /trades). The tick table below shows only what one tick did.">
        <div className="grid gap-3 md:grid-cols-2">
          {sums.map((s) => s && (
            <div key={s.bookId} className="rounded-2xl bg-card2 p-3 text-[13px]">
              <div className="font-medium">{s.bookId === "P" ? "Pilot" : "Practice"}</div>
              <div className="text-muted">entries placed {s.trades.length} · filled {s.opened} · not filled {s.trades.filter((t) => t.status === "entry_cancelled").length} · open {s.live.length} · exits {s.completedCount}</div>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Checks">
        <ul className="divide-y divide-line">
          {h.items.map((i) => (
            <li key={i.name} className="flex items-start gap-3 py-2.5 text-[13.5px]">
              <span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${i.ok ? "bg-good" : i.severity === "amber" ? "bg-warn" : "bg-bad"}`} />
              <div className="min-w-0"><div className="font-medium">{i.name}</div><div className="break-words text-[12.5px] text-muted">{i.detail}</div></div>
            </li>
          ))}
        </ul>
      </Card>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Recent ticks" sub="One tick at a time (lease lock); cron-job.org every minute, GitHub Actions every 5 min as backup">
          <table className="tbl-plain">
            <thead><tr><th>#</th><th>Started</th><th>Source</th><th>Status</th><th>Duration</th></tr></thead>
            <tbody>{ticks.map((t) => <tr key={t.id}><td>{t.id}</td><td className="whitespace-nowrap">{fmtIst(t.startedAt)}</td><td>{t.src}</td><td><Chip tone={t.status === "ok" ? "good" : t.status === "error" ? "bad" : t.status === "skipped" ? undefined : "warn"}>{t.status}</Chip></td><td className="tnum">{t.finishedAt ? `${((+new Date(t.finishedAt) - +new Date(t.startedAt!)) / 1000).toFixed(1)} s` : "—"}</td></tr>)}</tbody>
          </table>
        </Card>
        <Card title={last ? `Steps of tick #${last.id}` : "Steps"} sub="Every step is timed and its error recorded. Entries/exits here are this one tick only — see Book activity for totals">
          <table className="tbl-plain">
            <thead><tr><th>Step</th><th>Status</th><th>ms</th><th>Detail</th></tr></thead>
            <tbody>{steps.filter((s) => s.tickId === last?.id).map((s) => <tr key={s.id}><td>{s.step}</td><td><Chip tone={s.status === "ok" ? "good" : s.status === "error" ? "bad" : undefined}>{s.status}</Chip></td><td className="tnum">{s.ms}</td><td className="max-w-[260px] break-words text-[11.5px] text-muted">{s.error ?? (s.detail ? JSON.stringify(s.detail).slice(0, 160) : "")}</td></tr>)}</tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}

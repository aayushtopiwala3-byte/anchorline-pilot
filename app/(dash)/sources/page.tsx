import Link from "next/link";
import { sourcesLedger } from "@/lib/metrics";
import { getSourceHealth } from "@/lib/sources/common";
import { CHANNELS, CONSIDERED_NOT_USED, mean } from "@/lib/sources/registry";
import { STATUS_ICON, STATUS_LABEL } from "@/lib/learning/trust";
import { PageHead, Card, Chip, TrustBar, Empty, ErrorBox } from "@/components/ui";
import { Spark } from "@/components/charts";
import { ago } from "@/lib/fmt";
import { fmtIst } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function SourcesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").toLowerCase(); const st = sp.status ?? ""; const sort = sp.sort ?? "n";
  let data;
  try { data = await Promise.all([sourcesLedger(), getSourceHealth()]); } catch (e) { return <ErrorBox what="the source ledger" error={e} />; }
  const [{ rows, hist }, health] = data;
  const histBy = new Map<string, number[]>();
  for (const h of [...hist].reverse()) { const k = h.sourceKey ?? ""; histBy.set(k, [...(histBy.get(k) ?? []), h.after ?? 0]); }
  const list = rows.filter((r) => (!q || r.key.toLowerCase().includes(q)) && (!st || r.status === st))
    .sort((a, b) => sort === "trust" ? mean(b) - mean(a) : sort === "seen" ? b.itemsSeen - a.itemsSeen : b.n - a.n || b.itemsSeen - a.itemsSeen);
  const changes = hist.filter((h) => h.statusBefore !== h.statusAfter || Math.abs((h.after ?? 0) - (h.before ?? 0)) > 0.02).slice(0, 15);
  return (
    <div className="space-y-5">
      <PageHead title="Sources" sub="The system chooses its sources and how far to trust each one, and learns from outcomes: every closed trade updates the trust of the source that triggered it (Beta model, priors by tier). Risk rules never change by themselves." />
      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <Card title="Trust ledger" sub="⭐ trusted · ⚪ neutral · 🟠 probation · 🔴 red-flagged (can only corroborate; shadow-tracked)">
          <form className="mb-3 flex flex-wrap gap-2" action="/sources">
            <input name="q" defaultValue={sp.q} placeholder="Search source" className="w-48" />
            <select name="status" defaultValue={st} aria-label="Status"><option value="">Status: all</option>{Object.keys(STATUS_LABEL).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
            <select name="sort" defaultValue={sort} aria-label="Sort"><option value="n">Sort: most outcomes</option><option value="trust">Sort: trust</option><option value="seen">Sort: items seen</option></select>
            <button className="chip bg-black px-3 py-1.5 text-white dark:bg-white dark:text-black">Apply</button>
            <Link href="/sources" className="chip px-3 py-1.5">Reset</Link>
          </form>
          {list.length === 0 ? <Empty title="No sources yet">Sources are created on the first scheduler tick (channels) and whenever a new publisher appears in a feed.</Empty> : (
            <div className="overflow-x-auto">
              <table className="tbl-plain min-w-[720px]">
                <thead><tr><th>Source</th><th>Tier</th><th>Status</th><th>Trust</th><th>Trend</th><th>W / L</th><th>Outcomes</th><th>Items seen</th></tr></thead>
                <tbody>
                  {list.slice(0, 150).map((r) => (
                    <tr key={r.key} id={r.key}>
                      <td><div className="font-medium">{r.publisher ?? r.channel}</div><div className="text-[11px] text-muted">{r.isChannel ? "channel" : r.channel}</div></td>
                      <td>{r.tier}</td>
                      <td className="whitespace-nowrap">{STATUS_ICON[r.status]} {STATUS_LABEL[r.status]}</td>
                      <td><TrustBar value={mean(r)} /></td>
                      <td><Spark values={histBy.get(r.key) ?? []} /></td>
                      <td className="tnum">{r.wins} / {r.losses}</td>
                      <td className="tnum">{r.n.toFixed(1)}</td>
                      <td className="tnum">{r.itemsSeen}<div className="text-[11px] text-muted">{ago(r.lastSeenAt)}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <div className="space-y-5">
          <Card title="What changed" sub="Trust moves caused by closed trades and shadow outcomes">
            {changes.length === 0 ? <div className="text-[13px] text-muted">No outcomes yet — trust starts at each tier&apos;s prior (A 0.67, B 0.57, C 0.40) and moves after the first closed trade.</div> : (
              <ul className="space-y-2 text-[13px]">
                {changes.map((h) => (
                  <li key={h.id} className="rounded-xl border border-line p-2.5">
                    <b>{h.sourceKey}</b> {((h.before ?? 0) * 100).toFixed(0)} → {((h.after ?? 0) * 100).toFixed(0)}
                    {h.statusBefore !== h.statusAfter && <> · {STATUS_ICON[h.statusBefore ?? "neutral"]} → {STATUS_ICON[h.statusAfter ?? "neutral"]} {STATUS_LABEL[h.statusAfter ?? "neutral"]}</>}
                    <div className="text-[11.5px] text-muted">{h.tradeId ? <Link className="link" href={`/trades/${h.tradeId}`}>{h.tradeId}</Link> : `shadow #${h.shadowId}`} · {fmtIst(h.at)}</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Feeds we poll" sub="Verified at build time; freshness on /health">
            <ul className="space-y-2 text-[13px]">
              {CHANNELS.map((c) => { const h = health.find((x) => x.channel === c.channel); return (
                <li key={c.channel} className="flex items-start justify-between gap-2">
                  <div><b>{c.label}</b> <Chip className="ml-1">Tier {c.tier}</Chip> <Chip>{c.role}</Chip><div className="text-[11.5px] text-muted">{c.why}</div></div>
                  <span className="whitespace-nowrap text-[11.5px] text-muted">{h?.lastOkAt ? `ok ${ago(h.lastOkAt)}` : h?.lastError ? "error" : "—"}</span>
                </li>); })}
            </ul>
          </Card>
          <Card title="Considered, not used" sub="And why">
            <ul className="space-y-1.5 text-[13px]">{CONSIDERED_NOT_USED.map((c) => <li key={c.name}><b>{c.name}</b> — <span className="text-muted">{c.why}</span></li>)}</ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

import Link from "next/link";
import { sourcesLedger } from "@/lib/metrics";
import { getSourceHealth } from "@/lib/sources/common";
import { CHANNELS, CONSIDERED_NOT_USED, mean } from "@/lib/sources/registry";
import { STATUS_ICON, STATUS_LABEL } from "@/lib/learning/trust";
import { PageHead, Card, Chip, TrustBar, Empty, ErrorBox } from "@/components/ui";
import { Spark } from "@/components/charts";
import { ago } from "@/lib/fmt";
import { fmtIst } from "@/lib/time";
import { scoreFeeds } from "@/lib/sources/score-feeds";

export const dynamic = "force-dynamic";

export default async function SourcesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const q = (sp.q ?? "").toLowerCase(); const st = sp.status ?? ""; const sort = sp.sort ?? "seen";
  let data;
  try { data = await Promise.all([sourcesLedger(), getSourceHealth()]); } catch (e) { return <ErrorBox what="the source ledger" error={e} />; }
  const [{ rows, hist }, health] = data;
  const feeds = await scoreFeeds().catch(() => []);
  const histBy = new Map<string, number[]>();
  for (const h of [...hist].reverse()) { const k = h.sourceKey ?? ""; histBy.set(k, [...(histBy.get(k) ?? []), h.after ?? 0]); }
  const tradeCh = CHANNELS.filter((c) => c.role === "trade");
  const pubsOf = (channel: string) => rows.filter((r) => !r.isChannel && r.channel === channel && (!q || r.key.toLowerCase().includes(q)) && (!st || r.status === st))
    .sort((a, b) => sort === "trust" ? mean(b) - mean(a) : sort === "n" ? b.n - a.n || b.itemsSeen - a.itemsSeen : b.itemsSeen - a.itemsSeen);
  const changes = hist.filter((h) => h.statusBefore !== h.statusAfter || Math.abs((h.after ?? 0) - (h.before ?? 0)) > 0.02).slice(0, 15);
  return (
    <div className="space-y-5">
      <PageHead title="Sources" sub="The system chooses its sources and how far to trust each one, and learns from outcomes: every closed trade updates the trust of the source that triggered it (Beta model, priors by tier). How trust works: losses count 1.25× and old results fade 3% per trade. Risk rules never change by themselves." />
      <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-5">
        <Card title="Trade-reason sources" sub="Channels that can trigger a trade, with the publishers, authors and issuers the system created under each. ⭐ trusted · ⚪ neutral · 🟠 probation · 🔴 red-flagged (can only corroborate; shadow-tracked). A new publisher starts at its channel's trust and moves only with its own outcomes.">
          <form className="mb-3 flex flex-wrap gap-2" action="/sources">
            <input name="q" defaultValue={sp.q} placeholder="Search publisher" className="w-48" />
            <select name="status" defaultValue={st} aria-label="Status"><option value="">Status: all</option>{Object.keys(STATUS_LABEL).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
            <select name="sort" defaultValue={sort} aria-label="Sort"><option value="seen">Sort: items seen</option><option value="n">Sort: most outcomes</option><option value="trust">Sort: trust</option></select>
            <button className="chip bg-black px-3 py-1.5 text-white dark:bg-white dark:text-black">Apply</button>
            <Link href="/sources" className="chip px-3 py-1.5">Reset</Link>
          </form>
          {tradeCh.length === 0 ? <Empty title="No sources yet">Sources are created on the first scheduler tick (channels) and whenever a new publisher appears in a feed.</Empty> : (
            <div className="overflow-x-auto">
              <table className="tbl-plain min-w-[720px]">
                <thead><tr><th>Source</th><th>Tier</th><th>Status</th><th>Trust</th><th>Trend</th><th>W / L</th><th>Outcomes</th><th>Items seen</th></tr></thead>
                <tbody>
                  {tradeCh.map((c) => {
                    const ch = rows.find((r) => r.isChannel && r.channel === c.channel);
                    const pubs = pubsOf(c.channel); const shown = pubs.slice(0, q || st ? 50 : 6);
                    return [
                      <tr key={c.channel} id={c.channel} className="bg-card2/60">
                        <td><div className="font-semibold">{c.label}</div><div className="text-[11px] text-muted">channel · {pubs.length} {c.channel === "benzinga" ? "authors/sources" : c.channel === "sec_8k" ? "filers" : c.channel === "finnhub" ? "publishers" : "issuers"}{c.dropped ? " · " : ""}{c.dropped && <span className="text-bad">dropped: {c.dropped}</span>}</div></td>
                        <td>{c.tier}</td>
                        <td className="whitespace-nowrap">{ch ? <>{STATUS_ICON[ch.status]} {STATUS_LABEL[ch.status]}</> : "—"}</td>
                        <td>{ch ? <TrustBar value={mean(ch)} /> : "—"}</td>
                        <td><Spark values={histBy.get(c.channel) ?? []} /></td>
                        <td className="tnum">{ch ? `${ch.wins} / ${ch.losses}` : "—"}</td>
                        <td className="tnum">{ch ? ch.n.toFixed(1) : "—"}</td>
                        <td className="tnum">{ch?.itemsSeen ?? 0}<div className="text-[11px] text-muted">{ch?.lastSeenAt ? `last ${ago(ch.lastSeenAt)}` : "none yet"}</div></td>
                      </tr>,
                      ...shown.map((r) => (
                        <tr key={r.key} id={r.key}>
                          <td className="pl-6"><div className="font-medium">↳ {r.publisher}</div></td>
                          <td>{r.tier}</td>
                          <td className="whitespace-nowrap">{STATUS_ICON[r.status]} {STATUS_LABEL[r.status]}</td>
                          <td><TrustBar value={mean(r)} /></td>
                          <td><Spark values={histBy.get(r.key) ?? []} /></td>
                          <td className="tnum">{r.wins} / {r.losses}</td>
                          <td className="tnum">{r.n.toFixed(1)}</td>
                          <td className="tnum">{r.itemsSeen}<div className="text-[11px] text-muted">{r.lastSeenAt ? `last ${ago(r.lastSeenAt)}` : "—"}</div></td>
                        </tr>
                      )),
                      ...(pubs.length > shown.length ? [<tr key={`${c.channel}-more`}><td colSpan={8} className="pl-6 text-[12px] text-muted"><Link className="link" href={`/sources?q=${encodeURIComponent(c.channel)}`}>+ {pubs.length - shown.length} more under {c.label}</Link></td></tr>] : []),
                    ];
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="Context feeds" sub="Gates and context only — never a trade reason, so no trust score. Health only.">
          <div className="overflow-x-auto">
            <table className="tbl-plain min-w-[560px]">
              <thead><tr><th>Feed</th><th>Used for</th><th>Last OK</th><th>Last error</th><th>Last batch</th></tr></thead>
              <tbody>
                {CHANNELS.filter((c) => c.role === "context").map((c) => { const h = health.find((x) => x.channel === c.channel); return (
                  <tr key={c.channel}>
                    <td className="font-medium">{c.label}</td>
                    <td className="text-[12px] text-muted">{c.why}</td>
                    <td className="whitespace-nowrap text-[12px]">{h?.lastOkAt ? ago(h.lastOkAt) : "—"}</td>
                    <td className="text-[12px]">{h?.lastErrorAt && (!h.lastOkAt || new Date(h.lastErrorAt) > new Date(h.lastOkAt)) ? <span className="text-bad">{ago(h.lastErrorAt)} · {String(h.lastError ?? "").slice(0, 60)}</span> : <span className="text-muted">—</span>}</td>
                    <td className="tnum text-[12px]">{h?.lastCount ?? "—"}</td>
                  </tr>); })}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Score feeds (optional)" sub="Insider buying and attention. While a feed is off, its points leave the maximum and scores are rescaled (scored out of 92 with both off).">
          <div className="overflow-x-auto">
            <table className="tbl-plain min-w-[560px]">
              <thead><tr><th>Feed</th><th>Rule</th><th>Status</th><th>Checked (24 h replay)</th></tr></thead>
              <tbody>
                {feeds.map((f) => (
                  <tr key={f.key}>
                    <td className="font-medium">{f.name}</td>
                    <td className="text-[12px] text-muted">{f.what}</td>
                    <td className="text-[12px]"><Chip tone={f.on ? "good" : "warn"}>{f.status}</Chip></td>
                    <td className="tnum text-[12px]">{f.lookups ? `${f.lookups} stocks looked up · ${f.hits} ${f.key === "insider" ? "buys" : "spikes"}` : "—"}</td>
                  </tr>))}
              </tbody>
            </table>
          </div>
          <div className="mt-2 text-[12px] text-muted">Built and checked on the last 24 h; left off because a working feed that finds nothing returns its points to the maximum — signals at or above the half bar fell from 6 to 2 with both on in the latest check (DECISIONS.md, B-4).</div>
        </Card>
        </div>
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

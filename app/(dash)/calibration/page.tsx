import { desc } from "drizzle-orm";
import { db, schema } from "@/lib/db/client";
import { calibrationPanel } from "@/lib/metrics";
import { EVENT_LABEL, DEFAULT_WEIGHTS } from "@/lib/rules/read";
import { PageHead, Card, Chip, ErrorBox } from "@/components/ui";
import { pct, pctSigned } from "@/lib/fmt";
import { fmtIst } from "@/lib/time";

export const dynamic = "force-dynamic";

type RunRow = { type: string; n: number; median2d: number | null; hitRate: number | null; oldWeight: number; newWeight: number; applied: boolean };

export default async function CalibrationPage() {
  let data;
  try {
    data = await Promise.all([
      calibrationPanel(),
      db().select().from(schema.calibrationRuns).orderBy(desc(schema.calibrationRuns.ranAt)).limit(1),
      db().select().from(schema.eventTypeStats),
    ]);
  } catch (e) { return <ErrorBox what="calibration" error={e} />; }
  const [panel, runs, stats] = data;
  const run = runs[0];
  const results = ((run?.results as { rows?: RunRow[]; note?: string } | null)?.rows ?? []) as RunRow[];
  return (
    <div className="space-y-5">
      <PageHead title="Calibration" sub="Does a higher score actually mean a better trade? Measured on closed trades and shadow-tracked near-misses. Replay data stays in its own table and never appears in live views." />
      <Card title="Score vs outcome" sub="Hit rate = beat the S&P 500 (excess > 0). n < 5 → not enough data.">
        <p className="display mb-4 text-[18px] font-semibold">{panel.headline}</p>
        <div className="grid gap-5 lg:grid-cols-2">
          <table className="tbl-plain">
            <thead><tr><th>Score band</th><th>n</th><th>Hit rate</th><th>Avg excess</th></tr></thead>
            <tbody>{panel.bands.map((b) => <tr key={b.key}><td>{b.key}</td><td className="tnum">{b.n}</td><td className="tnum">{b.enough ? pct(b.hitRate, 0) : "not enough data"}</td><td className="tnum">{b.enough ? pctSigned(b.avgExcess) : "—"}</td></tr>)}</tbody>
          </table>
          <table className="tbl-plain">
            <thead><tr><th>Event type</th><th>n</th><th>Hit rate</th><th>Avg excess</th></tr></thead>
            <tbody>{panel.types.length === 0 ? <tr><td colSpan={4} className="text-muted">No closed trades yet.</td></tr> : panel.types.map((b) => <tr key={b.key}><td>{EVENT_LABEL[b.key] ?? b.key}</td><td className="tnum">{b.n}</td><td className="tnum">{b.enough ? pct(b.hitRate, 0) : "not enough data"}</td><td className="tnum">{b.enough ? pctSigned(b.avgExcess) : "—"}</td></tr>)}</tbody>
          </table>
        </div>
      </Card>
      <Card title="Event-type weights" sub={run ? `Last calibration replay ${fmtIst(run.ranAt)} · window ${run.window}` : "Calibration replay (scripts/calibrate.ts, rules-only, no AI cost) has not been run yet — weights are the defaults."}>
        <table className="tbl-plain">
          <thead><tr><th>Event type</th><th>Default</th><th>Calibrated</th><th>Replay n</th><th>Median 2-day excess</th><th>Hit rate</th><th>Live outcomes (n)</th></tr></thead>
          <tbody>
            {Object.keys(DEFAULT_WEIGHTS).map((t) => {
              const st = stats.find((s) => s.type === t); const r = results.find((x) => x.type === t);
              return (
                <tr key={t}>
                  <td>{EVENT_LABEL[t] ?? t}</td>
                  <td className="tnum">{DEFAULT_WEIGHTS[t].toFixed(2)}</td>
                  <td className="tnum">{st?.calibratedWeight != null ? <b>{st.calibratedWeight.toFixed(2)}</b> : "—"}{r && r.oldWeight !== r.newWeight ? <Chip className="ml-1" tone="violet">{r.oldWeight.toFixed(2)} → {r.newWeight.toFixed(2)}</Chip> : null}</td>
                  <td className="tnum">{r?.n ?? "—"}</td>
                  <td className="tnum">{r?.median2d != null ? pctSigned(r.median2d * 100) : "—"}</td>
                  <td className="tnum">{r?.hitRate != null ? pct(r.hitRate * 100, 0) : "—"}</td>
                  <td className="tnum">{st ? st.n.toFixed(1) : "0"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-[12px] text-muted">Rule: weight = clamp(0.2 + 6 × median 2-day excess, 0.1, 1.0) when n ≥ 15, else keep the default. Thresholds may only be recommended within 60–80; risk parameters are never changed by calibration.</p>
      </Card>
    </div>
  );
}

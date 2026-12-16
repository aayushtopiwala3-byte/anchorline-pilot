import { desc } from "drizzle-orm";
import { db, schema } from "@/lib/db/client";
import { kvGet } from "@/lib/store";
import { PageHead, Card, Chip } from "@/components/ui";
import { fmtIst } from "@/lib/time";

export const dynamic = "force-dynamic";

/** V4 B-3: the audit trail — what the system did, chained so that any later edit shows. Details stay server-side. */
export default async function AuditPage() {
  const ac = (await kvGet<{ ok: boolean; total: number; unsealed: number; firstBadId: number | null; checkedAt: string }>("audit_chain"))?.value;
  const rows = await db().select({ id: schema.auditLog.id, actor: schema.auditLog.actor, action: schema.auditLog.action, at: schema.auditLog.at, h: schema.auditLog.entryHash })
    .from(schema.auditLog).orderBy(desc(schema.auditLog.id)).limit(60);
  return (
    <div className="grid gap-4">
      <PageHead title="Audit trail" sub="Every action the system takes is logged. Each row's hash includes the previous row's hash, so changing any past row breaks the chain from that row on. Full check: /api/audit/verify." />
      <Card>
        {!ac ? <Chip>not verified yet</Chip> : ac.ok
          ? <div className="text-[14px]"><Chip tone="good">Audit chain verified ✓</Chip> {ac.total - ac.unsealed} entries sealed · {ac.unsealed} waiting for the next tick · checked {fmtIst(new Date(ac.checkedAt))}</div>
          : <div className="text-[14px] text-bad"><Chip tone="bad">Chain broken</Chip> first bad row #{ac.firstBadId}</div>}
      </Card>
      <Card title="Latest 60 entries" sub="Actor, action and time; the detail of each entry is kept server-side">
        <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-[12.5px]">
          <thead className="text-left text-muted"><tr><th className="py-1">#</th><th>When (IST)</th><th>Actor</th><th>Action</th><th>Hash</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id} className="border-t border-line"><td className="py-1 tabular-nums">{r.id}</td><td className="whitespace-nowrap">{r.at ? fmtIst(r.at) : "—"}</td><td>{r.actor}</td><td>{r.action}</td><td className="font-mono text-[11px] text-muted">{r.h ? `${r.h.slice(0, 12)}…` : "sealing…"}</td></tr>)}</tbody>
        </table></div>
      </Card>
    </div>
  );
}

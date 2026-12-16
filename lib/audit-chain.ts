import { createHash } from "crypto";
import { asc, desc, isNull, lt, sql } from "drizzle-orm";
import { db, schema } from "./db/client";
import { kvSet } from "./store";

/** V4 B-3 — tamper-evident audit chain. Rows are written as before (an audit write can never block a trade or an
 *  exit); each tick then seals unsealed rows in id order: entry_hash = SHA-256(prev_hash + canonical JSON of the row
 *  without its hashes). Editing any sealed row breaks verification at that row. */
export const GENESIS = "0".repeat(64);

export type ChainRow = { id: number; actor: string | null; action: string | null; detail: unknown; at: Date | string | null; prevHash?: string | null; entryHash?: string | null };

/** Deterministic JSON: object keys sorted at every level. */
export function canonical(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (v instanceof Date) return JSON.stringify(v.toISOString());
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (typeof v === "object") return `{${Object.keys(v as object).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v);
}

export function rowHash(prev: string, r: ChainRow) {
  const at = r.at ? new Date(r.at).toISOString() : null;
  return createHash("sha256").update(prev + canonical({ id: r.id, actor: r.actor, action: r.action, detail: r.detail ?? null, at })).digest("hex");
}

/** Check a contiguous run of sealed rows (ascending id). The first row's prev_hash is the anchor. */
export function verifyRows(rows: ChainRow[], anchor?: string): { ok: boolean; n: number; firstBadId: number | null } {
  let prev = anchor ?? rows[0]?.prevHash ?? GENESIS;
  for (const r of rows) {
    if (r.prevHash !== prev || r.entryHash !== rowHash(prev, r)) return { ok: false, n: rows.length, firstBadId: r.id };
    prev = r.entryHash!;
  }
  return { ok: true, n: rows.length, firstBadId: null };
}

/** Seal unsealed rows in id order. Called from the tick (under its lease lock) and the back-fill. */
export async function sealAudit(max = 2000) {
  const last = (await db().select({ id: schema.auditLog.id, h: schema.auditLog.entryHash }).from(schema.auditLog)
    .where(sql`${schema.auditLog.entryHash} IS NOT NULL`).orderBy(desc(schema.auditLog.id)).limit(1))[0];
  let prev = last?.h ?? GENESIS;
  const rows = await db().select().from(schema.auditLog)
    .where(last ? sql`${schema.auditLog.id} > ${last.id} AND ${schema.auditLog.entryHash} IS NULL` : isNull(schema.auditLog.entryHash))
    .orderBy(asc(schema.auditLog.id)).limit(max);
  for (const r of rows) {
    const h = rowHash(prev, r);
    await db().update(schema.auditLog).set({ prevHash: prev, entryHash: h }).where(sql`${schema.auditLog.id} = ${r.id} AND ${schema.auditLog.entryHash} IS NULL`);
    prev = h;
  }
  return rows.length;
}

/** Verify the whole chain (limit = null) or only the last `limit` sealed rows; result stored for Health. */
export async function verifyAudit(limit: number | null = 500) {
  const q = db().select().from(schema.auditLog).where(sql`${schema.auditLog.entryHash} IS NOT NULL`);
  const rows = limit ? (await q.orderBy(desc(schema.auditLog.id)).limit(limit)).reverse() : await q.orderBy(asc(schema.auditLog.id));
  // full verification anchors at genesis; a window anchors at the stored prev_hash of its first row, which must equal
  // the entry_hash of the row before it
  let anchor: string | undefined = limit ? undefined : GENESIS;
  if (limit && rows[0]) {
    const before = (await db().select({ h: schema.auditLog.entryHash }).from(schema.auditLog).where(lt(schema.auditLog.id, rows[0].id)).orderBy(desc(schema.auditLog.id)).limit(1))[0];
    anchor = before?.h ?? GENESIS;
  }
  const v = verifyRows(rows, anchor);
  const [{ total, unsealed }] = (await db().execute(sql`SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE entry_hash IS NULL)::int AS unsealed FROM audit_log`)).rows as { total: number; unsealed: number }[];
  const out = { ...v, scope: limit ? `last ${limit}` : "full", total, unsealed, lastId: rows.at(-1)?.id ?? null, lastAt: rows.at(-1)?.at ?? null, checkedAt: new Date().toISOString() };
  await kvSet("audit_chain", out);
  return out;
}

export async function sealAndVerify() {
  const sealed = await sealAudit();
  const v = await verifyAudit(500);
  return { sealed, ...v };
}


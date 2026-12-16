import { NextResponse } from "next/server";
import { verifyAudit } from "@/lib/audit-chain";

export const dynamic = "force-dynamic";

/** V4 B-3: recompute the whole audit chain from genesis. Read-only; returns counts and the first bad row id only. */
export async function GET() {
  const v = await verifyAudit(null);
  return NextResponse.json(v, { status: v.ok ? 200 : 409 });
}

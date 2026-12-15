import { NextResponse } from "next/server";
import { runTick } from "@/lib/tick";
import { env } from "@/lib/env";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

function authorised(req: Request) {
  const secret = env("CRON_SECRET");
  const h = req.headers.get("authorization") || "";
  const q = new URL(req.url).searchParams.get("key");
  return !!secret && (h === `Bearer ${secret}` || q === secret);
}

async function handle(req: Request) {
  if (!authorised(req)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const src = new URL(req.url).searchParams.get("src") || "manual";
  const r = await runTick(src);
  return NextResponse.json(r);
}
export const POST = handle;
export const GET = handle;

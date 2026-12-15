import Link from "next/link";
import { notFound } from "next/navigation";
import { Anchor, Download } from "lucide-react";
import { familyLetter, familyData, tokenOk } from "@/lib/family";
import { defaultBookId } from "@/lib/metrics";
import { usd, inr, pctSigned } from "@/lib/fmt";
import { fmtIst } from "@/lib/time";
import { ThemeToggle } from "@/components/chrome";
import { AiLabel } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your family's share — Anchorline Pilot", robots: { index: false } };

export default async function FamilyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { id } = await params; const sp = await searchParams;
  const fid = id.toUpperCase();
  if (!/^F-\d{2}$/.test(fid) || !tokenOk(fid, sp.k)) notFound();
  const book = sp.book === "X" || sp.book === "P" ? sp.book : await defaultBookId();
  const v = await familyData(fid, book);
  if (!v) notFound();
  const letter = await familyLetter(fid, book).catch(() => null);
  const s = v.summary;
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <header className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-2.5"><span className="flex h-9 w-9 items-center justify-center rounded-full bg-black text-lime"><Anchor size={17} /></span><span className="display text-[19px] font-semibold">Anchorline</span></div>
        <div className="flex items-center gap-2"><span className="chip border-black bg-black font-semibold text-lime">PAPER ACCOUNT</span><ThemeToggle /></div>
      </header>
      <h1 className="display text-[38px] font-semibold leading-tight">Hello, {v.fam.name}</h1>
      <p className="mt-2 text-[14px] text-muted">This page shows only your family&apos;s share of the Anchorline pilot{book === "X" ? " (practice account — the graded pilot starts 17 Dec)" : ""}. The share below is illustrative — to be replaced with Anchorline&apos;s real allocations.</p>

      <section className="hero mt-6 p-6">
        <div className="text-[13px] text-white/60">Your share today</div>
        <div className="display tnum mt-1 text-[44px] font-semibold">{usd(v.value, 2)}</div>
        <div className="text-[15px] text-white/80">{inr(v.value * v.fx.rate)} <span className="text-white/50">at ₹{v.fx.rate.toFixed(2)} per dollar ({v.fx.source})</span></div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="hero-tile p-4"><div className="text-[12px] text-white/60">Change since start</div><div className={`display tnum text-[22px] font-semibold ${v.change < 0 ? "text-[#ff8a8e]" : "text-lime"}`}>{v.change >= 0 ? "+" : "−"}{usd(Math.abs(v.change), 2)}</div><div className="text-[12px] text-white/60">{pctSigned(v.changePct)}</div></div>
          <div className="hero-tile p-4"><div className="text-[12px] text-white/60">Your share of the pilot</div><div className="display tnum text-[22px] font-semibold">{v.fam.sharePct}%</div><div className="text-[12px] text-white/60">illustrative · {v.units.toFixed(0)} units</div></div>
          <div className="hero-tile p-4"><div className="text-[12px] text-white/60">Value per unit</div><div className="display tnum text-[22px] font-semibold">${v.nav.toFixed(4)}</div><div className="text-[12px] text-white/60">started at ${v.navStart.toFixed(4)}</div></div>
        </div>
      </section>

      <section className="card card-pad mt-5">
        <div className="mb-2 flex items-center justify-between"><h2 className="display text-[19px] font-semibold">This week&apos;s letter</h2>{letter?.mode === "ai" && <span className="flex items-center gap-1.5 text-[11.5px] text-muted"><AiLabel /> wording smoothed by AI; every number checked against the records</span>}</div>
        <div className="whitespace-pre-line text-[14.5px] leading-relaxed">{letter?.text ?? "Your letter is being prepared."}</div>
      </section>

      <section className="card card-pad mt-5">
        <h2 className="display mb-2 text-[19px] font-semibold">The safety rules, in plain words</h2>
        <ul className="list-disc space-y-1 pl-5 text-[14px]">
          <li>No single company is ever more than {s.cfg.position_limit_pct}% of the money.</li>
          <li>The account never runs out of cash and never borrows.</li>
          <li>Every purchase is sold within {s.cfg.max_hold_trading_days} trading days.</li>
          <li>Every purchase is caused by a specific news story, with a link and a written reason.</li>
          <li>This is a paper (practice) account. No real money is involved.</li>
        </ul>
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <a href={`/family/${fid}/statement?k=${sp.k}&book=${book}`} className="inline-flex items-center gap-2 rounded-full bg-black px-5 py-2.5 text-[14px] font-medium text-white dark:bg-lime dark:text-black"><Download size={16} />Download statement (PDF)</a>
        <span className="text-[12px] text-muted">Updated {fmtIst(s.lastSnapshotAt)} · Not investment advice.</span>
      </div>
      <p className="mt-8 text-[12px] text-muted">Questions? Reply to the weekly email or ask Anchorline&apos;s team. <Link href="/why" className="underline">Why this pilot exists</Link></p>
    </div>
  );
}

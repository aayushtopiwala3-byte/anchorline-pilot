"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutGrid, ArrowLeftRight, CalendarRange, Radio, SlidersHorizontal, Inbox, Coins, Gauge, HeartPulse, Sunrise,
  Crown, Users, HelpCircle, FlaskConical, TestTubes, Search, Moon, Sun, Anchor, Menu, X,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const NAV_MAIN = [
  { href: "/", label: "Overview", icon: LayoutGrid },
  { href: "/trades", label: "Trades", icon: ArrowLeftRight },
  { href: "/weeks", label: "Weekly history", icon: CalendarRange },
  { href: "/sources", label: "Sources", icon: Radio },
  { href: "/conditions", label: "Conditions", icon: SlidersHorizontal },
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/costs", label: "Costs", icon: Coins },
  { href: "/calibration", label: "Calibration", icon: Gauge },
  { href: "/health", label: "Health", icon: HeartPulse },
  { href: "/brief", label: "Brief", icon: Sunrise },
];

function isActive(path: string, href: string) {
  return href === "/" ? path === "/" : path === href || path.startsWith(href + "/");
}

export function Sidebar({ familyHref }: { familyHref: string }) {
  const path = usePathname();
  const other = [
    { href: "/owner", label: "Owner view", icon: Crown },
    { href: familyHref, label: "Family view (F-07)", icon: Users },
    { href: "/why", label: "Why this exists", icon: HelpCircle },
    { href: "/selftest", label: "Self-test", icon: FlaskConical },
    { href: "/simulation", label: "Simulation lab", icon: TestTubes },
  ];
  const Item = ({ href, label, icon: Icon }: { href: string; label: string; icon: typeof LayoutGrid }) => {
    const active = isActive(path, href.split("?")[0]);
    return (
      <Link href={href} className={cn("flex items-center gap-3 rounded-full px-3.5 py-2.5 text-[13.5px] transition-colors", active ? "nav-active" : "text-muted hover:bg-card2 hover:text-ink")}>
        <Icon size={17} strokeWidth={1.8} />
        <span>{label}</span>
      </Link>
    );
  };
  return (
    <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col gap-6 overflow-y-auto border-r border-line bg-card px-4 py-6 lg:flex">
      <Link href="/" className="flex items-center gap-2.5 px-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black text-lime shadow-[0_0_18px_-4px_rgba(198,244,50,0.9)]"><Anchor size={17} /></span>
        <span className="display text-[19px] font-semibold">Anchorline</span>
      </Link>
      <nav className="flex flex-col gap-1">
        <div className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-faint">Main</div>
        {NAV_MAIN.map((n) => <Item key={n.href} {...n} />)}
      </nav>
      <nav className="flex flex-col gap-1">
        <div className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-faint">Other</div>
        {other.map((n) => <Item key={n.href} {...n} />)}
      </nav>
      <div className="mt-auto rounded-2xl border border-line bg-card2 p-3 text-[11.5px] leading-relaxed text-muted">
        Paper money only. Autonomous news-driven pilot for Anchorline Capital. Not investment advice.
      </div>
    </aside>
  );
}

export function MobileNav({ familyHref }: { familyHref: string }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const all = [...NAV_MAIN, { href: "/owner", label: "Owner view", icon: Crown }, { href: familyHref, label: "Family view (F-07)", icon: Users }, { href: "/why", label: "Why this exists", icon: HelpCircle }, { href: "/selftest", label: "Self-test", icon: FlaskConical }, { href: "/simulation", label: "Simulation lab", icon: TestTubes }];
  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-line bg-card/95 px-2 py-2 backdrop-blur lg:hidden">
        {NAV_MAIN.slice(0, 4).map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className={cn("flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[10.5px]", isActive(path, href) ? "text-ink" : "text-muted")}>
            <span className={cn("rounded-full p-1.5", isActive(path, href) && "nav-active")}><Icon size={17} /></span>{label.split(" ")[0]}
          </Link>
        ))}
        <button onClick={() => setOpen(true)} className="flex flex-col items-center gap-0.5 px-3 py-1 text-[10.5px] text-muted" aria-label="More pages"><span className="p-1.5"><Menu size={17} /></span>More</button>
      </nav>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-x-3 bottom-3 rounded-3xl bg-card p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex justify-between"><span className="font-semibold">Pages</span><button onClick={() => setOpen(false)} aria-label="Close"><X size={18} /></button></div>
            <div className="grid grid-cols-2 gap-1">
              {all.map(({ href, label, icon: Icon }) => (
                <Link key={href} href={href} onClick={() => setOpen(false)} className={cn("flex items-center gap-2 rounded-full px-3 py-2 text-[13px]", isActive(path, href.split("?")[0]) ? "nav-active" : "text-muted")}><Icon size={15} />{label}</Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const dark = mounted && resolvedTheme === "dark";
  return (
    <div className="flex items-center rounded-full border border-line bg-card p-1" role="group" aria-label="Theme">
      <button aria-label="Night" aria-pressed={dark} onClick={() => setTheme("dark")} className={cn("rounded-full p-1.5", dark ? "bg-lime text-black" : "text-muted")}><Moon size={15} /></button>
      <button aria-label="Day" aria-pressed={mounted && !dark} onClick={() => setTheme("light")} className={cn("rounded-full p-1.5", mounted && !dark ? "bg-lime text-black" : "text-muted")}><Sun size={15} /></button>
    </div>
  );
}

export function BookSwitcher({ book }: { book: "X" | "P" }) {
  const router = useRouter();
  const set = (b: "X" | "P") => {
    try { document.cookie = `book=${b}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`; } catch { /* ignore */ }
    const u = new URL(window.location.href);
    if (u.searchParams.has("book")) { u.searchParams.set("book", b); router.push(u.pathname + u.search); }
    router.refresh();
  };
  return (
    <div className="flex items-center rounded-full border border-line bg-card p-1 text-[12.5px]" role="group" aria-label="Book">
      {(["P", "X"] as const).map((b) => (
        <button key={b} onClick={() => set(b)} aria-pressed={book === b} className={cn("rounded-full px-3 py-1", book === b ? "bg-black text-white dark:bg-white dark:text-black" : "text-muted")}>{b === "P" ? "Pilot" : "Practice"}</button>
      ))}
    </div>
  );
}

export type PaletteItem = { label: string; href: string; group: string; hint?: string };

export function CommandPalette({ items }: { items: PaletteItem[] }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const pages: PaletteItem[] = useMemo(() => NAV_MAIN.map((n) => ({ label: n.label, href: n.href, group: "Pages" })).concat([
    { label: "Owner view", href: "/owner", group: "Pages" }, { label: "Why this exists", href: "/why", group: "Pages" }, { label: "Self-test", href: "/selftest", group: "Pages" },
  ]), []);
  const all = useMemo(() => [...pages, ...items], [pages, items]);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    const r = s ? all.filter((i) => `${i.label} ${i.hint ?? ""} ${i.group}`.toLowerCase().includes(s)) : all.slice(0, 14);
    return r.slice(0, 30);
  }, [q, all]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === "k" || e.key === "K")) { e.preventDefault(); setOpen((o) => !o); }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => { if (open) { setQ(""); setIdx(0); setTimeout(() => inputRef.current?.focus(), 10); } }, [open]);
  const go = (i: PaletteItem | undefined) => { if (!i) return; setOpen(false); router.push(i.href); };
  return (
    <>
      <button onClick={() => setOpen(true)} className="flex h-10 w-full max-w-[340px] items-center gap-2 rounded-full border border-line bg-card px-4 text-[13px] text-muted">
        <Search size={15} /><span className="flex-1 text-left">Search trade, ticker, source…</span>
        <kbd className="rounded-md border border-line bg-card2 px-1.5 py-0.5 text-[11px]">⌘ + K</kbd>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 pt-[12vh]" onClick={() => setOpen(false)}>
          <div className="w-full max-w-xl overflow-hidden rounded-3xl border border-line bg-card shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 border-b border-line px-4">
              <Search size={16} className="text-muted" />
              <input ref={inputRef} value={q} onChange={(e) => { setQ(e.target.value); setIdx(0); }}
                onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(i + 1, results.length - 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(i - 1, 0)); } if (e.key === "Enter") go(results[idx]); }}
                placeholder="Jump to a trade ID, ticker, source, week or page" className="h-12 flex-1 border-0 bg-transparent px-0 text-[14px] outline-none focus:ring-0" style={{ border: 0 }} />
            </div>
            <ul className="max-h-[50vh] overflow-y-auto p-2">
              {results.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-muted">Nothing matches “{q}”.</li>}
              {results.map((r, i) => (
                <li key={r.group + r.href + r.label}>
                  <button onMouseEnter={() => setIdx(i)} onClick={() => go(r)} className={cn("flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[13.5px]", i === idx && "bg-card2")}>
                    <span>{r.label}{r.hint && <span className="ml-2 text-muted">{r.hint}</span>}</span><span className="text-[11px] text-faint">{r.group}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}

export function LocalTime({ at, withLabel = true }: { at: string | null; withLabel?: boolean }) {
  if (!at) return <span>—</span>;
  const s = new Date(at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });
  return <span suppressHydrationWarning>{s}{withLabel ? " IST" : ""}</span>;
}

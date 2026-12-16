// Channel ingesters. Each returns the number of new items stored; failures are recorded in source_health.
import { secUserAgent, env } from "../env";
import { data } from "../alpaca/client";
import { kvGet, kvSet } from "../store";
import { asArray, fetchText, markSource, storeItems, stripHtml, txt, wireTickers, xml, type NewsItemIn } from "./common";
import { db, schema } from "../db/client";
import { etToUtc } from "../time";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function guarded(channel: string, fn: () => Promise<number>): Promise<{ channel: string; added: number; error?: string }> {
  try {
    const added = await fn();
    await markSource(channel, true, added);
    return { channel, added };
  } catch (e) {
    const msg = (e as Error).message;
    await markSource(channel, false, 0, msg);
    return { channel, added: 0, error: msg };
  }
}

// ---------------- Alpaca News (Benzinga) ----------------
type AlpacaNews = { id: number; headline: string; author: string; created_at: string; updated_at: string; summary: string; content: string; url: string; symbols: string[]; source: string };

export function ingestAlpacaNews() {
  return guarded("benzinga", async () => {
    const cur = await kvGet<string>("cursor:benzinga");
    let start = cur?.value || new Date(Date.now() - 6 * 3600_000).toISOString();
    let added = 0;
    for (let page = 0; page < 4; page++) {
      const q = new URLSearchParams({ start, limit: "50", sort: "asc", include_content: "true" });
      const r = await data<{ news: AlpacaNews[]; next_page_token?: string }>(`/v1beta1/news?${q}`);
      const items: NewsItemIn[] = (r.news || []).filter((n) => n.url).map((n) => ({
        channel: "benzinga", publisher: "Benzinga", author: n.author || null, url: n.url,
        publishedAt: new Date(n.created_at), tickers: n.symbols || [], headline: stripHtml(n.headline || ""),
        bodyText: stripHtml([n.summary, n.content].filter(Boolean).join("\n")), raw: { id: n.id, source: n.source, symbols: n.symbols },
      }));
      added += await storeItems(items);
      if (!r.news?.length) break;
      const last = r.news[r.news.length - 1].created_at;
      start = new Date(new Date(last).getTime() + 1000).toISOString();
      await kvSet("cursor:benzinga", start);
      if (r.news.length < 50) break;
    }
    return added;
  });
}

// ---------------- SEC EDGAR 8-K ----------------
async function cikMap(): Promise<Record<string, { ticker: string; title: string }>> {
  const c = await kvGet<Record<string, { ticker: string; title: string }>>("sec:cikmap");
  if (c && Date.now() - new Date(c.updatedAt).getTime() < 24 * 3600_000) return c.value;
  const raw = JSON.parse(await fetchText("https://www.sec.gov/files/company_tickers.json", { "User-Agent": secUserAgent() }, 20000)) as Record<string, { cik_str: number; ticker: string; title: string }>;
  const m: Record<string, { ticker: string; title: string }> = {};
  for (const v of Object.values(raw)) if (!m[String(v.cik_str)]) m[String(v.cik_str)] = { ticker: v.ticker, title: v.title };
  await kvSet("sec:cikmap", m);
  return m;
}

export async function companyNames(): Promise<{ ticker: string; title: string }[]> {
  const m = await cikMap();
  return Object.values(m);
}

export function ingestEdgar8k(maxNew = 12, budgetMs = 14000) {
  return guarded("sec_8k", async () => {
    const deadline = Date.now() + budgetMs; // stay well inside the 60 s function limit; the rest waits for the next tick
    const ua = { "User-Agent": secUserAgent(), "Accept-Encoding": "gzip, deflate" };
    const feed = xml.parse(await fetchText("https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&owner=include&count=100&output=atom", ua, 15000));
    const entries = asArray(feed?.feed?.entry);
    const map = await cikMap();
    const parsed = entries.map((e: Record<string, unknown>) => {
      const title = txt(e.title);
      const link = (e.link as Record<string, string>)?.["@_href"] || "";
      const m = title.match(/^8-K(?:\/A)?\s+-\s+(.+?)\s+\((\d{10})\)/);
      const cik = m ? String(Number(m[2])) : "";
      const summary = stripHtml(txt(e.summary));
      const items = [...summary.matchAll(/Item\s+(\d\.\d{2})/g)].map((x) => x[1]);
      return { title, company: m?.[1] ?? "", cik, link, updated: txt(e.updated), items, summary, amend: /8-K\/A/.test(title) };
    }).filter((x) => x.link && x.cik && map[x.cik] && !x.amend);
    const seen = (await kvGet<string[]>("sec:seen"))?.value || [];
    const seenSet = new Set(seen);
    const fresh = parsed.filter((p) => !seenSet.has(p.link)).slice(0, maxNew);
    let added = 0;
    for (const f of fresh) {
      if (Date.now() > deadline) break;
      try {
        await sleep(150);
        const idx = await fetchText(f.link, ua, 10000);
        // document table rows: href + type
        const rows = [...idx.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((r) => r[0]);
        const docs: { href: string; type: string }[] = [];
        for (const r of rows) {
          const href = r.match(/href="([^"]+\.htm[l]?)"/i)?.[1];
          const cells = [...r.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => stripHtml(c[1]));
          if (href && cells.length >= 4) docs.push({ href: href.replace(/^\/ix\?doc=/, ""), type: cells[3] });
        }
        const primary = docs.find((d) => /^8-K/i.test(d.type));
        const ex99 = docs.find((d) => /^EX-99/i.test(d.type));
        const abs = (h: string) => (h.startsWith("http") ? h : `https://www.sec.gov${h}`);
        await sleep(150);
        const [pTxt, xTxt] = await Promise.all([
          primary ? fetchText(abs(primary.href), ua, 8000).then((t) => stripHtml(t).slice(0, 9000)).catch(() => "") : Promise.resolve(""),
          ex99 ? fetchText(abs(ex99.href), ua, 8000).then((t) => stripHtml(t).slice(0, 11000)).catch(() => "") : Promise.resolve(""),
        ]);
        const body = [pTxt, xTxt].filter(Boolean).join("\n");
        const tk = map[f.cik].ticker;
        const itemsTxt = f.items.length ? `Items ${f.items.join(", ")}` : "8-K";
        added += await storeItems([{
          channel: "sec_8k", publisher: "SEC EDGAR", author: f.company,
          url: primary ? abs(primary.href) : f.link,
          publishedAt: new Date(f.updated), tickers: [tk],
          headline: `${f.company} files 8-K (${itemsTxt})`,
          bodyText: body || f.summary,
          raw: { index: f.link, items: f.items, ex99: ex99 ? abs(ex99.href) : null, cik: f.cik, company: f.company },
        }]);
      } catch { /* try next tick */ continue; }
      seenSet.add(f.link);
    }
    await kvSet("sec:seen", [...seenSet].slice(-600));
    return added;
  });
}

// ---------------- Issuer press wires ----------------
const WIRES = [
  { channel: "businesswire", url: "https://feed.businesswire.com/rss/home/?rss=G1QFDERJXkJeEFtRWA==", publisher: "Business Wire" },
  { channel: "prnewswire", url: "https://www.prnewswire.com/rss/news-releases-list.rss", publisher: "PR Newswire" },
];

export function ingestWires() {
  return Promise.all(WIRES.map((w) => guarded(w.channel, async () => {
    const feed = xml.parse(await fetchText(w.url, { "User-Agent": secUserAgent() }, 12000));
    const items = asArray(feed?.rss?.channel?.item) as Record<string, unknown>[];
    const out: NewsItemIn[] = [];
    for (const it of items) {
      const title = stripHtml(txt(it.title));
      const desc = stripHtml(txt(it.description));
      const link = txt(it.link) || txt(it.guid);
      const tickers = wireTickers(`${title} ${desc}`);
      out.push({
        channel: w.channel, publisher: w.publisher, author: null, url: link,
        publishedAt: new Date(txt(it.pubDate) || Date.now()), tickers, headline: title, bodyText: desc, raw: { feed: w.url },
      });
    }
    return storeItems(out);
  })));
}

// ---------------- FDA ----------------
export function ingestFda() {
  return guarded("fda", async () => {
    const feed = xml.parse(await fetchText("https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/press-releases/rss.xml", { "User-Agent": secUserAgent() }, 12000));
    const items = asArray(feed?.rss?.channel?.item) as Record<string, unknown>[];
    const names = await companyNames();
    const norm = (s: string) => " " + s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ") + " ";
    const cleaned = names.map((n) => ({
      ticker: n.ticker,
      key: norm(n.title.replace(/\b(inc|corp|corporation|co|ltd|plc|holdings|group|n\.?v|s\.?a|ag|limited|company|the)\b\.?/gi, "")).trim(),
    })).filter((n) => n.key.length >= 6);
    const out: NewsItemIn[] = [];
    for (const it of items) {
      const title = stripHtml(txt(it.title)); const desc = stripHtml(txt(it.description));
      const hay = norm(`${title} ${desc}`);
      const tks = wireTickers(`${title} ${desc}`); const nameMatched: string[] = [];
      if (!tks.length) for (const n of cleaned) if (hay.includes(` ${n.key} `)) { tks.push(n.ticker); nameMatched.push(n.ticker); if (tks.length >= 2) break; }
      out.push({ channel: "fda", publisher: "FDA", author: null, url: txt(it.link).replace(/^http:/, "https:"), publishedAt: new Date(txt(it.pubDate) || Date.now()), tickers: tks, headline: title, bodyText: desc, raw: { nameMatched } });
    }
    return storeItems(out);
  });
}

// ---------------- Federal Reserve (context only) ----------------
export function ingestFed() {
  return guarded("fed", async () => {
    const feed = xml.parse(await fetchText("https://www.federalreserve.gov/feeds/press_all.xml", { "User-Agent": secUserAgent() }, 12000));
    const items = asArray(feed?.rss?.channel?.item) as Record<string, unknown>[];
    const top = items.slice(0, 10).map((it) => ({ title: stripHtml(txt(it.title)), link: txt(it.link), at: txt(it.pubDate) }));
    await kvSet("fed:latest", top);
    return top.length;
  });
}

// ---------------- Nasdaq halts (context; often bot-protected → proxy check in R-13) ----------------
export function ingestHalts() {
  return guarded("nasdaq_halts", async () => {
    const body = await fetchText("https://www.nasdaqtrader.com/rss.aspx?feed=tradehalts", { "User-Agent": secUserAgent() }, 8000);
    if (!body.includes("<rss")) throw new Error("halt feed unavailable (bot protection page) — using stale-quote proxy for R-13");
    const feed = xml.parse(body);
    const items = asArray(feed?.rss?.channel?.item) as Record<string, unknown>[];
    let n = 0;
    for (const it of items) {
      const sym = txt(it["ndaq:IssueSymbol"]); if (!sym) continue;
      const hd = txt(it["ndaq:HaltDate"]); const ht = txt(it["ndaq:HaltTime"]);
      const rd = txt(it["ndaq:ResumptionDate"]); const rt = txt(it["ndaq:ResumptionTradeTime"]);
      const toUtc = (d: string, t: string) => {
        const [mm, dd, yy] = d.split("/"); if (!yy) return null;
        return etToUtc(`${yy}-${mm}-${dd}`, t.slice(0, 5));
      };
      const haltedAt = toUtc(hd, ht); if (!haltedAt) continue;
      await db().insert(schema.halts).values({ symbol: sym, code: txt(it["ndaq:ReasonCode"]), haltedAt, resumedAt: rd && rt ? toUtc(rd, rt) : null, raw: it as object })
        .onConflictDoUpdate({ target: [schema.halts.symbol, schema.halts.haltedAt], set: { resumedAt: rd && rt ? toUtc(rd, rt) : null } });
      n++;
    }
    return n;
  });
}

export const FEEDS_ENABLED = () => env("DISABLE_FEEDS") !== "1";

/** V4 B-4: ticker → CIK (from the same cached SEC company list). */
let _byTicker: { at: number; m: Map<string, string> } | null = null;
export async function cikForTicker(ticker: string): Promise<string | null> {
  if (!_byTicker || Date.now() - _byTicker.at > 6 * 3600_000) {
    const m = await cikMap();
    _byTicker = { at: Date.now(), m: new Map(Object.entries(m).map(([cik, v]) => [v.ticker.toUpperCase(), cik])) };
  }
  return _byTicker.m.get(ticker.toUpperCase()) ?? null;
}

import { kvGet, kvSet } from "../store";
import { wikimediaUserAgent } from "../env";
import { fetchText } from "./common";

/** V4 B-4 — attention spike (Wikipedia pageviews). +3 confirmation points when yesterday's views of the company's
 *  English Wikipedia article are ≥ 2× the median of the 30 days before. The article comes from the Wikipedia title
 *  search on the company name and must contain the name's first word; no match → "not enough data" → null, and the 3
 *  points leave the maximum for that signal. Mapping cached 30 days, views cached per ticker per day. */
export type AttentionResult = { spike: boolean; title: string; yesterday: number; median30: number; ratio: number };

export function cleanCompanyName(name: string) {
  return name.replace(/\b(class [a-c]|common stock|ordinary shares|american depositary shares?|ads|adr|inc\.?|incorporated|corp\.?|corporation|co\.?|ltd\.?|limited|plc|n\.v\.|s\.a\.|ag|se|holdings?|group)\b/gi, " ")
    .replace(/[,.()]/g, " ").replace(/\s+/g, " ").trim();
}
/** An article about the company (not a person, place, court case or product): judged from Wikipedia's short description. */
export const COMPANY_DESC = /\b(company|corporation|conglomerate|manufacturer|bank|firm|maker|provider|operator|retailer|holding|insurer|airline|pharmaceutical|biotechnology|biopharmaceutical|semiconductor|REIT|real estate investment trust|multinational|chain|brand|exchange|utility|business|enterprise|startup|investment management)\b/i;
/** Below this median the page is too quiet for a ratio to mean anything → "not enough data". */
export const MIN_MEDIAN_VIEWS = 50;

/** Pure: spike rule. */
export function attentionSpike(daily: number[]): { spike: boolean; yesterday: number; median30: number; ratio: number } | null {
  if (daily.length < 15) return null;
  const yesterday = daily[daily.length - 1];
  const prior = daily.slice(0, -1).slice(-30).sort((a, b) => a - b);
  const median30 = prior.length % 2 ? prior[(prior.length - 1) / 2] : (prior[prior.length / 2 - 1] + prior[prior.length / 2]) / 2;
  if (median30 < MIN_MEDIAN_VIEWS) return null; // too few views for a ratio to mean anything
  const ratio = yesterday / median30;
  return { spike: ratio >= 2, yesterday, median30, ratio: +ratio.toFixed(2) };
}

const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");

async function titleFor(ticker: string, company: string): Promise<string | null> {
  const key = `wiki3:title:${ticker}`;
  const c = await kvGet<{ title: string | null }>(key);
  if (c && Date.now() - new Date(c.updatedAt).getTime() < 30 * 86400_000) return c.value.title;
  const q = cleanCompanyName(company);
  const first = q.replace(/^the\s+/i, "").split(" ")[0]?.toLowerCase();
  if (!first || first.length < 2) return null;
  const js = JSON.parse(await fetchText(`https://en.wikipedia.org/w/rest.php/v1/search/title?q=${encodeURIComponent(q)}&limit=5`, { "User-Agent": wikimediaUserAgent() }, 6000)) as { pages: { key: string; title: string; description?: string | null }[] };
  const hit = js.pages.find((p) => p.title.toLowerCase().includes(first) && !/ v\. /.test(p.title) && COMPANY_DESC.test(p.description ?? "")) ?? null;
  await kvSet(key, { title: hit?.key ?? null });
  return hit?.key ?? null;
}

export async function attention(ticker: string, company: string, now = new Date()): Promise<AttentionResult | null> {
  const day = now.toISOString().slice(0, 10);
  const key = `wiki3:views:${ticker}`;
  const c = await kvGet<AttentionResult & { day: string }>(key);
  if (c && c.value.day === day) return c.value;
  try {
    const title = await titleFor(ticker, company);
    if (!title) return null;
    const end = new Date(now.getTime() - 86400_000); const start = new Date(now.getTime() - 32 * 86400_000);
    const js = JSON.parse(await fetchText(`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(title)}/daily/${ymd(start)}00/${ymd(end)}00`, { "User-Agent": wikimediaUserAgent() }, 6000)) as { items: { timestamp: string; views: number }[] };
    const s = attentionSpike(js.items.map((i) => i.views));
    if (!s) return null;
    const out = { ...s, title, day };
    await kvSet(key, out);
    return out;
  } catch { return null; }
}

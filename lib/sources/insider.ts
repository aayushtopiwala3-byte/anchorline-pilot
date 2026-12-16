import { kvGet, kvSet } from "../store";
import { secUserAgent } from "../env";
import { fetchText } from "./common";
import { cikForTicker } from "./feeds";

/** V4 B-4 — insider buying (SEC Form 4). An open-market purchase (transaction code "P") by an officer or director in
 *  the last 30 days adds 5 corroboration points. EDGAR's "getcurrent" atom feed only holds the latest 100 filings across
 *  all companies, so the 30-day look-back uses the company's own submissions list (data.sec.gov) and reads each recent
 *  Form 4's XML. Cached per ticker for 6 hours. A lookup that fails returns null → the feed counts as unavailable for that
 *  signal and its 5 points leave the maximum (scores rescaled), never a silent "no". */
export type InsiderResult = { buy: boolean; filings: number; checked: number; evidence: { filer: string; role: string; date: string; shares: number; price: number | null; url: string } | null };

export const MIN_SHARES = 100;
export const MIN_VALUE_USD = 10_000;
const ua = () => ({ "User-Agent": secUserAgent(), "Accept-Encoding": "gzip, deflate" });

/** Pure: does this Form 4 XML contain an open-market purchase by an officer or director? */
export function parseForm4(xml: string): { buy: boolean; filer: string; role: string; shares: number; price: number | null } {
  // <t><value>X</value>…</t> (a footnote may follow the value) or <t>X</t>
  const tag = (t: string, s = xml) => (s.match(new RegExp(`<${t}>\\s*<value>\\s*([^<]*?)\\s*</value>`, "i")) ?? s.match(new RegExp(`<${t}>\\s*([^<]*?)\\s*</${t}>`, "i")))?.[1]?.trim() ?? "";
  const filer = tag("rptOwnerName");
  const isDir = /^(1|true)$/i.test(tag("isDirector"));
  const isOff = /^(1|true)$/i.test(tag("isOfficer"));
  const role = [isDir && "director", isOff && (tag("officerTitle") || "officer")].filter(Boolean).join(", ");
  let shares = 0; let price: number | null = null; let buy = false;
  for (const m of xml.matchAll(/<nonDerivativeTransaction>([\s\S]*?)<\/nonDerivativeTransaction>/gi)) {
    const t = m[1];
    const code = tag("transactionCode", t);
    const ad = tag("transactionAcquiredDisposedCode", t);
    if (code === "P" && ad !== "D") { buy = true; shares += Number(tag("transactionShares", t)) || 0; price = Number(tag("transactionPricePerShare", t)) || price; }
  }
  // a token buy (dividend reinvestment, a few shares) says nothing: at least 100 shares and, when priced, $10,000
  const material = shares >= MIN_SHARES && (price === null || shares * price >= MIN_VALUE_USD);
  return { buy: buy && (isDir || isOff) && material, filer, role: role || "other", shares, price };
}

export async function insiderBuying(ticker: string, now = new Date()): Promise<InsiderResult | null> {
  const key = `insider3:${ticker}`;
  const c = await kvGet<InsiderResult>(key);
  if (c && now.getTime() - new Date(c.updatedAt).getTime() < 6 * 3600_000) return c.value;
  try {
    const cik = await cikForTicker(ticker);
    if (!cik) return null;
    const pad = cik.padStart(10, "0");
    const sub = JSON.parse(await fetchText(`https://data.sec.gov/submissions/CIK${pad}.json`, ua(), 8000)) as { filings: { recent: { form: string[]; filingDate: string[]; accessionNumber: string[]; primaryDocument: string[] } } };
    const r = sub.filings.recent;
    const since = new Date(now.getTime() - 30 * 86400_000).toISOString().slice(0, 10);
    const idx = r.form.map((f, i) => i).filter((i) => r.form[i] === "4" && r.filingDate[i] >= since);
    let evidence: InsiderResult["evidence"] = null; let checked = 0;
    for (const i of idx.slice(0, 5)) {
      const acc = r.accessionNumber[i].replace(/-/g, "");
      const doc = r.primaryDocument[i].replace(/^xslF345X\d+\//, ""); // raw XML, not the XSL-rendered view
      const url = `https://www.sec.gov/Archives/edgar/data/${cik}/${acc}/${doc}`;
      const xml = await fetchText(url, ua(), 6000).catch(() => "");
      if (!xml) continue;
      checked++;
      const p = parseForm4(xml);
      if (p.buy) { evidence = { filer: p.filer, role: p.role, date: r.filingDate[i], shares: p.shares, price: p.price, url }; break; }
    }
    if (idx.length && !checked) return null; // could not read any filing — unavailable, not "no"
    const out: InsiderResult = { buy: !!evidence, filings: idx.length, checked, evidence };
    await kvSet(key, out);
    return out;
  } catch { return null; }
}

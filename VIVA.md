# Viva notes

## The 90-second version (six boxes)

1. **Trigger.** A tick every minute from cron-job.org, with GitHub Actions every 5 minutes as backup, plus every inbound
   email (IMAP every 2 minutes). `/api/tick` answers in under a second and runs the work in the background (`after()`),
   with a lease lock so two schedulers can never run two ticks. *If it fails:* the other scheduler keeps going; /health
   turns red after 10 quiet minutes in market hours; stops and targets sit at the broker anyway.
2. **Collect.** SEC 8-K filings, Business Wire, PR Newswire, FDA, Benzinga (Alpaca News), Finnhub news for a watchlist
   (held + today's top 30 scored tickers); context from prices, Nasdaq halts, earnings, VIX, Fed and FX. Email goes
   through a privacy filter first: only Karthik's mail and pilot-related mail is stored. *If a feed fails:* marked stale
   on /health; the rest continue.
3. **Rules decide.** Cluster and corroborate, universe filter (R-U1…R-U8, incl. ambiguous tickers like NOW or CAT),
   score out of 92 rescaled to 100, gates R-01…R-17 per book (paper prefix, cash floor, caps, sector limits, halts,
   earnings, written reason…), size, bracket order at the broker. *If an input is missing:* the gate fails closed.
4. **AI reads and explains.** Gemini reads each event into strict JSON with a verbatim quote we verify in the text,
   interprets Karthik's emails, answers Ask Anchorline from read-only tools, and smooths reasons and letters with every
   number post-checked. It never decides a trade, a size, a horizon or a limit.
5. **Act and deliver.** Orders in the right paper account (`ANC-P-T###-ENTRY`), exits by stop, target, breakeven,
   trailing stop, horizon time-stop or news; daily email before the open; acks within minutes; dashboard, family letter,
   PDF statement.
6. **Learn.** Each closed trade is compared with the S&P 500 (or sector ETF) over the same window; the source's Beta
   trust moves — losses count 1.25×, old results fade 3%. Three wrong in a row → red flag. *What it can't learn:* more risk.

## Demo path (under 2 minutes)

1. **Overview** (`/`, 20 s): PAPER badge, book switcher (Practice / Pilot), compliance board — largest position vs 10%,
   lowest cash, oldest hold, largest sector, breaches 0.
2. **A trade's Why page** (`/trades/X-T00n`, 30 s): headline + link + verified quote, score raw of 92 → rescaled, the
   gates passed, horizon and its basis, stop/target at the broker, outcome vs S&P 500.
3. **Conditions** (`/conditions`, 15 s): v1 defaults → v2 calibration; "Show rehearsal archive" for the test emails.
4. **Sources** (`/sources`, 15 s): trust per channel and publisher, "losses count 1.25× and old results fade 3%".
5. **Health** (`/health`, 15 s): ticks fresh, both accounts "PA…", Pilot account clean, AI failures by reason, report status.
6. **/selftest** (10 s): every rule checked live by the same functions the engine uses.
7. **/owner** (15 s): "Ready for real money?" verdict — rules, not opinion; going live is the committee's call.

## Likely questions (answered from the code)

- **Why did the first practice night (15 Dec) place zero trades?** The score report over 304 scored signals (best 66.7)
  showed corroboration averaging 0.9 of 15 points: clustering only merged near-identical headlines, so a PR Newswire
  release and the Benzinga story about it never counted as two publishers; 12 of the 14 signals scoring ≥ 45 had zero
  corroboration. Event strength was second (most items are low-weight types). We fixed corroboration (same ticker,
  same event family, −12 h/+6 h), removed the double-counted risk-off penalty, and left the 60/70 bar alone.
- **Why did calibration lower takeover and contract weights?** The 90-day replay (699 events) measured the median excess
  return from the next open: takeover targets (n 28) have usually already jumped before we could buy, so 0.9 → 0.47;
  contract wins (n 62) moved little, 0.6 → 0.35. Buybacks (n 106) and guidance raises (n 34) did best and went up.
- **Why are scores rescaled out of 92?** Insider buying (5 points) and the attention spike (3) have no live feed, so no
  signal could ever score above 92. Rescaling (raw ÷ 92 × 100) keeps the brief's 60/70 bands meaningful; switching a
  feed on puts its points back.
- **Why do stops sit at the broker?** A bracket order's stop and target live at Alpaca, so a missed tick, a crashed
  server or a slow scheduler can't leave a position unprotected. The breakeven move and the trailing stop replace the
  broker's stop leg (only upward, at most once a minute) instead of selling from our side.
- **Why judge trust against the market?** On a day the S&P 500 falls 2%, a stock that falls 1% after good news was a
  right call. Excess return over the identical window (S&P 500, or the sector ETF) separates the source's news from the
  market's mood.
- **Why doesn't a single loss ban a source?** One outcome is noise. One clear wrong call moves a Tier B source from .571
  to .485; only three wrong calls in a row red-flag it, and even then it is shadow-tracked so it can earn trust back.
- **Why do losses weigh 1.25×?** Being wrong costs more than being right gains (a stop-out is a real loss; a missed
  winner isn't). Weighting losses 1.25× makes trust fall a little faster than it rises; the 3% fade lets old results
  matter less as new ones arrive.
- **Why can the bear block but the bull can't force a trade?** The debate is AI, and AI is allowed to reduce risk, never
  to add it. A bear red flag only counts with a quote we find in the source; even then it takes full → half, and only
  dilution or a guidance contradiction (facts that directly undercut the news) block a half-size trade. A persuasive bull
  can't lift a score, a band or a size.
- **How would you know if someone edited the records?** Every audit row's hash includes the previous row's hash; any
  edit or deletion breaks the chain from that row, and Health turns red with the row id.
- **Why does the email filter exist?** We had to use one Gmail that also receives personal mail. The filter keeps only
  Karthik's mail and pilot-related mail; everything else is reduced to a hash and a count — never stored, shown or sent
  to the AI. Mail is read without marking it read.
- **What didn't we build, on purpose?** No live trading or real money; no margin or shorting; no AI-decided trades,
  sizes or limits; no scraping of LinkedIn/X or paid terminals; no spoofed user agents (GlobeNewswire is dropped
  because it blocks automated clients); no profit targets anywhere; the insider and attention feeds are off rather
  than half-built.
- **How do you know a trade's link works?** R-12 fetches it before the order; R-17 refuses the trade unless the written
  reason contains that URL and the verified quote.
- **What stops the system breaking the 10% rule?** Entry cap 9%; trim at 9.8% back to 9%; margin ×1 and no shorting
  re-verified every tick; cash floor 10% including open buy orders; at most 3 positions / 30% per sector.
- **What if Karthik's email is vague?** "Trade more" or "be more conservative" map to bounded presets (explicit numbers
  override them); anything else vague gets the conservative reading now and a reply asking him to confirm.
- **What if someone spoofs Karthik?** Exact address + SPF/DKIM check; spoofs are logged with no reply. A request signed
  by Anand asking for more risk is politely refused.
- **Is it ready for real money?** /owner shows the rule-based verdict (≥ 20 trades, 0 breaches, links 100%, beat the
  S&P 500, drawdown within limit, reconciled, no missed ticks). Going live stays the committee's decision.

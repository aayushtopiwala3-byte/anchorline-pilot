# Decisions

Each entry: what we chose, why, and what we gave up. Times are IST.

## Platform
- **Next.js 16 (App Router) on Vercel, Neon Postgres, Drizzle.** One codebase for the tick API, the dashboard and the
  emails. Region `iad1` (US-East) to sit next to Neon us-east-1 and Alpaca. Infra cost $0 (free tiers).
- **`cacheComponents` turned off.** Every page reads live state (`dynamic = "force-dynamic"`); the pilot needs fresh
  numbers more than static caching.
- **Lease lock instead of a Postgres advisory lock.** The Neon HTTP driver has no session, so a `locks` row is taken
  with an atomic `UPDATE … WHERE expires_at < now()` (58 s lease). Double-firing (cron-job.org + GitHub Actions) is harmless.
- **Per-step time budgets inside the 60 s function limit.** Ingest sources each time out at 18 s; SEC EDGAR processes
  what fits in 14 s; clustering and signals stop at a deadline and leave the rest as `new` for the next tick. Nothing is
  dropped, only deferred.
- **Positions snapshot in kv each tick** so pages never call the broker on load.

## Sources
- **GlobeNewswire dropped.** It returns HTTP 403 to automated clients. We do not spoof a browser user agent.
- **Nasdaq halts:** the RSS sits behind bot protection from some networks. We never bypass it. If unavailable, R-13 uses
  a stale-quote proxy (no trade for ≥ 5 min after open + 10 min → treat as possibly halted and reject).
- **SEC EDGAR** is called with a declared User-Agent containing a contact email (SEC fair-access policy), ≤ 10 req/s.
- **Deferred:** SEC Form 4 insider feed (+5 corroboration) and Wikipedia page-view attention spike (+3). Their score
  slots exist and stay 0; logged on /sources "Considered, not used".
- **SIP daily bars (ending yesterday) for ADV/ATR**, with IEX snapshots for live quotes (free plan).

## AI
- **Gemini `gemini-3.8-flash`** (gemini-2.5-flash is no longer offered to new keys). Pricing is an estimate
  ($0.50/M input, $3/M output incl. thinking tokens) and is labelled as an estimate on /costs.
- **AI reads and writes; it never trades.** Event reads are strict JSON validated by Zod, the key quote must appear
  verbatim in the source text, one retry, then a labelled rules-only read. Numbers in AI prose are post-checked against
  the facts; on failure the template text is used.
- **Daily ceilings:** $3 pipeline, $1 Ask. Over the ceiling → rules-only, stated on the page and in the report.

## Rules
- **Karthik can change `position_limit_pct` (≤ 25) and `max_hold_trading_days` (≤ 5)** per the build spec §4.4; the three
  absolutes (paper only; no margin / short / negative cash; every entry has news + link + reason) cannot be changed by
  any email.
- **Ambiguous condition emails** → the most conservative reading now (sizes halved, thresholds +5) plus a reply asking
  to confirm.
- **Feature flags are read-only on the dashboard.** They change only by an authorised email or /admin (password). A
  public toggle could let any visitor stop a live, autonomous pilot; the brief makes email the control channel.
- **Long-only.** Negative news never opens a trade; on a held ticker it triggers the R-X4 exit.

## UI
- **InsightOS style** from `design/reference.png`: light #F3F3F6 / dark #0A0A0B, black hero with lime glow, lime weekly
  bars card with hatched practice week, dark Ask panel with an orb. next-themes, default "system", no flash.
- **React Bits (4, via shadcn registry `@react-bits/*-TS-TW`):**
  - `CountUp` — hero numbers on Overview and /owner. Server renders the final value first; the count runs only after
    hydration and never with reduced motion.
  - `Orb` — Ask Anchorline panel identity (WebGL, dynamic import, ≥ 768 px and no reduced motion; else a CSS orb).
  - `SpotlightCard` — the three hero tiles (≥ 768 px).
  - `BlurText` — page titles on Overview and /owner (accessible text kept in `aria-label`).
  Never used on tables, Why panels, verdicts, scores or errors.
- **Custom CSS lives in `@layer components`** so Tailwind utilities always win (fixed a badge colour bug).

## Email
- **One identity:** send from and read the same Gmail address (app password; IMAP + SMTP). No plus-addressing.
- **Grader rehearsal is injected, not mailed.** No second mailbox was configured (`REHEARSAL_SENDER_*`), so
  `scripts/grader-rehearsal.ts` inserts the email golden set as `[REHEARSAL]` rows and runs the real processor
  (AI interpreter + deterministic overrides). Replies to rehearsal rows go to `PRACTICE_REPORT_TO`, never the faculty
  address; rehearsal rows are hidden from the Inbox unless "Show rehearsal" is clicked; config is restored to v1 after.
- **Family letter samples** go only to `PRACTICE_REPORT_TO` (Fridays after the close), never to the faculty address.

## Log
- 15 Dec, build: schema pushed to Neon; golden set 19/19 and email set 11/11 pass locally; first local ticks ingest
  SEC 8-K, Business Wire, PR Newswire, FDA, Fed, halts, FX, earnings and VIX successfully.
- 15 Dec, 22:15 IST, go-live: Alpaca + Gmail keys loaded. Read-only check: PRACTICE …12IL and PILOT …AA3D are
  different accounts; PILOT had 0 orders ever and 0 positions. Deployed PRACTICE keys first and ran one PRACTICE-only
  tick (all steps ok; PRACTICE set to margin 1× / no shorting; 15 Dec practice report sent to PRACTICE_REPORT_TO),
  then added PILOT keys: first scheduled tick set PILOT to margin 1× / no shorting, "Pilot account clean" = true,
  phase "before" (no orders until 17 Dec).
- /api/tick now replies 202 immediately and runs the tick with `after()` (same 60 s budget), so a scheduler timeout
  can't cut a tick short. `?wait=1` runs synchronously; `?book=X|P` limits a tick to one book.
- (Superseded 16 Dec by P0-2 below.) The pilot Gmail is also a personal mailbox: unrelated mail is stored but masked on the public Inbox page and left out
  of daily reports (count only); only pilot-related spam is moved to the Inbox.
- 15 Dec, 23:10 IST, grader rehearsal (12 golden emails, injected as [REHEARSAL], real processor, replies to
  PRACTICE_REPORT_TO): first run 11/12 and exposed three bugs, all fixed with deterministic code:
  (1) the model wrote dates in 2020 (prompt lacked the year) — a past close-out would have flattened at once; dates
  are now moved into the current year, close-outs capped at 15 min before that day's close, past close-outs refused;
  (2) a pause "tomorrow" was stored as a future-effective version, which the next email silently superseded — pauses
  are now a paused_from/paused_until window inside the conditions; (3) "tomorrow (Thursday)" is contradictory on a
  Tuesday — the pause now covers both days and the ack asks Karthik to confirm. Second run: 12/12 PASS; conditions
  restored to v1 defaults (v17, verified). Inbox processing now claims each email atomically.
- 16 Dec, 14:13 IST (03:43 ET, market closed), §12 integration test on PRACTICE (…12IL) only — `npm run integration`,
  11/11 PASS: accounts distinct (…12IL ≠ …AA3D); paper guard refuses a live base URL before any request; account config
  margin 1× / no_shorting verified; 1-share BUY F limit bracket at $5.68 (50% below $11.355) accepted with both legs
  held; client_order_id `ANCIT-X-20261216084357` round-trips (submit → by_client_order_id → by id → open list);
  resubmitting the same id → HTTP 422 and the engine's recovery lookup returns the original; a naked short → HTTP 403
  "account is not allowed to short"; cancel → parent and both legs canceled, 0 filled; PRACTICE 0 positions, 0 open
  orders after; PILOT 0 orders ever, 0 positions before and after. Test ids use the "ANCIT-" prefix so the engine
  (which only matches "ANC-X-T###") can never adopt them. Result stored in kv `integration:X` and audit_log.
- 16 Dec, 14:33 IST, P0-2 privacy filter. A dedicated mailbox couldn't be created; the system uses one Gmail (one
  identity, R4) with a privacy filter: only the authorised sender and pilot-related mail are stored. Every inbound email
  is sorted before storage: (a) exactly AUTHORIZED_SENDER → full processing; (b) pilot-related from anyone else (reply
  to a Message-ID we sent, "Anchorline" in subject/body, "Karthik"/"Anand" in display name) → stored, shown, never acted
  on; (c) personal → only SHA-256(Message-ID), received time, folder, kind "personal (not shown)". IMAP reads use
  BODY.PEEK (verified: a fetched message stays unread); only (a)/(b) leave Spam; only (a)/(b) get the Gmail label
  "Anchorline" (verified on the test email). The narrower definition replaces yesterday's broader keyword list
  ("trading", "portfolio", "pilot" no longer count). Purge: all 96 stored non-rehearsal emails classified personal and
  replaced by hash-only rows (0 rows with any sender/subject/body left); 24 rehearsal rows kept; 96 audit_log entries
  that held a personal sender address scrubbed; the stored copy of the 15 Dec PRACTICE report (sent only to
  PRACTICE_REPORT_TO, before yesterday's masking fix) had two personal senders/subjects redacted. Test email to
  PRACTICE_REPORT_TO sent and confirmed in the Inbox. Re-runnable: `npx tsx scripts/privacy-purge.ts [--apply]`.
- 16 Dec, 14:54 IST, **P0-1 scoring v2** (after the 15 Dec practice session scored 0 trades). Score report over the
  last 24 h (304 scored signals, best 66.7): average per component — trust 14.5/25 (58%), event 4.5/25 (18%),
  corroboration 0.9/15 (6%), confirmation 3.0/20 (15%), freshness 10.3/15 (69%), penalties −2.7. Corroboration was
  starving the scores: clustering only merged near-identical headlines (Jaccard ≥ 0.6), so a PR Newswire release and
  the Benzinga story about it never corroborated; 12 of the 14 signals scoring ≥ 45 had zero corroboration. Event
  strength was second (most items are low-weight types). Changes: (1) corroboration check at scoring time — other
  publishers with the same ticker within −12 h/+6 h and the same event family by the rules read (or headline overlap
  ≥ 0.3) count, Tier A items set Tier A; (2) risk-off no longer subtracts 10 points — it already halves size and blocks
  full size (golden G-13 updated to the v2 rule); (3) near-miss = within 15 points of the half bar (288 lower scores
  relabelled SCORE_LOW; 14 real near-misses remain, shadow-tracked, listed on /trades); (4) calibration run
  (90 days, 699 positive single-ticker events). The brief's formula clamp(0.2 + 6 × median 2-day excess, 0.1, 1.0) is
  mis-scaled: with excess as a fraction every type lands in 0.17–0.28 (weaker than the weakest default), as a
  percentage almost all hit 1.0. We keep intercept, clamp and ordering with slope 60 per unit (0.6 per percentage
  point). Weights old → new (n): guidance_raise 0.9 → 0.98 (34), buyback 0.5 → 0.89 (106), fda_approval 0.9 → 0.74
  (17), mna_target 0.9 → 0.47 (28 — the price has usually jumped before the next open), contract_win 0.6 → 0.35 (62),
  product_launch 0.3 → 0.22 (58), analyst_upgrade 0.3 → 0.21 (213), dividend_increase 0.4 → 0.1 (33),
  exec_appointment 0.2 → 0.1 (102); earnings_beat (n=4) and other_positive (n=0) keep defaults. Thresholds unchanged
  (half 60, full 70): the brief allows 60–80 and the floor never moves; the replay shows the bar was not the problem.
  Replay of the last 24 h under v2: 3 signals clear the bar (GRAL 61.2 → 69.7, IRDM 66.7 → 68.1, FULT 39.2 → 60.0)
  vs 2 under v1; GRAL and IRDM arrived after the 4 pm ET close and stay candidates for tonight's open (the first hour
  looks back 18 h). Not yet implemented and still worth points: insider buys (+5) and attention spike (+3) are always 0.
- 16 Dec, 14:58 IST, **P0-3 rehearsal archive.** The 16 condition versions created by the two grader-rehearsal runs
  (v2–v17: 14 from injected [REHEARSAL] emails, 2 "restored defaults") moved to a separate `config_archive` table;
  they never governed a trade (no trades existed) and no longer appear in the live timeline. Live timeline is now
  v1 (brief defaults) → v2 (calibration: event weights, scoring rules v2; thresholds and risk unchanged). /conditions
  has a "Show rehearsal archive" toggle. `npm run rehearsal` now archives the versions it creates instead of adding a
  "restored defaults" version, and verifies live conditions are identical to before.
- 16 Dec, 15:02 IST, **P0-4 date parsing.** Dates in a condition-change email now come from the email's own words and
  the exchange calendar (`lib/inbox/dates.ts`), not the model: explicit dates ("31 December", "Dec 31", "December
  31st") take this year or next year once past (the old regex fallback hard-coded 2026/2027); a weekday means the next
  such day; "tomorrow (Thursday)" that disagree → both days paused + a confirm request; "by <day>'s close" → that
  trading day's close − 15 min, rolling weekends/holidays to the next trading day and using early closes on half-days
  (24 Dec → 12:45 ET); a named single day pauses exactly 00:00–23:59 ET. The model's date is only a fallback (still
  year-corrected; a past close-out is still refused). Three tests added (wrong weekday from the model, explicit date
  without a year, weekend roll + half-day) plus golden D-01…D-03 so /selftest shows them live.
- 16 Dec, 15:18 IST, **P0-5 score out of what's available.** Insider buying (+5) and the attention spike (+3) have no
  live feed yet, so the reachable maximum is 92. While a feed's flag (`insider_feed_enabled`, `attention_feed_enabled`,
  both off by default) is off, score = raw / max_available × 100; the Why panel shows "Raw x of 92 → y · scored out of
  92 (insider and attention feeds off), rescaled". Switching a feed on removes its points from the rescale. Bands,
  thresholds (60/70) and the near-miss band are unchanged and apply to the rescaled score. Golden G-05/G-06 now check
  raw (77.25 / 60.25, the brief's arithmetic) and rescaled (83.97 / 65.49; bands unchanged); new tests: raw 55.2 of 92
  → 60.0, feed-on counts normally. Replay of the last 24 h (306 scored): 7 signals clear the bar on 5 tickers (GRAL,
  IRDM, FULT, MRVL, NDSN) vs 2 under v1 and 3 under v2 before P0-5; 0 at full size (risk-off caps at half).
- 16 Dec, 15:27 IST, **P1-1 Sources page.** "Items seen" for a channel is now the live count of its news_items with
  the last item time (the old counter was never written). Publisher rows were never auto-created because Alpaca leaves
  Benzinga's author blank and wires/SEC had no publisher key; `publisherOf` now gives Benzinga author → upstream source
  (e.g. fiscal.ai), wires → issuing company ("issuer TICKER"), SEC → filer, Finnhub → publisher. Backfill created 281
  rows (SEC 225 filers, PR Newswire 51 issuers, Business Wire 4, Benzinga 1). New rows start at their channel's trust
  (λ = n/(n+3) = 0), so no score changes. The page splits into "Trade-reason sources" (channel row + its publishers,
  trust, status, W/L) and "Context feeds" (health only, no trust).
- 16 Dec, 15:27 IST, **P1-2 feeds.** Finnhub company news now polls every 15 min for held tickers + today's top 30
  scored tickers (one call per ticker, within the tick budget); before, it polled only held tickers, i.e. never.
  GlobeNewswire stays dropped (HTTP 403 to automated clients; no disguised requests) and says so in Health, Sources
  and "Considered, not used".
- 16 Dec, 15:31 IST, **P1-3 AI failures.** Every AI call now stores a failure reason (`schema_invalid`, `timeout`,
  `quota`, `other`); the 29 earlier failures were classified (24 schema invalid, 3 quota, 2 other). Gemini 503 "high
  demand" refusals count as quota (capacity, not a bug). Health shows counts by reason for the last hour and 24 h; an
  amber banner appears on every page when > 5% of the last hour's (non-cached) calls failed, with at least 5 calls so a
  single overnight failure doesn't raise it. Top cause fixed: the email interpreter rejected answers that omitted an
  optional field (`signer_name`, `effective_from`, `value`, …); omitted optional fields now default to null / [] /
  false, and a genuinely invalid answer is still rejected.
- 16 Dec, 15:35 IST, **P1-4 readiness.** "Beat the S&P 500" needs at least one completed trade; until then it shows
  "— (no trades yet)" (neither pass nor fail mark). Before, a flat cash book on a falling index counted as a pass.
- 16 Dec, 15:35 IST, **P1-5 text.** The home conditions badge cut the summary at 60 characters mid-bracket; it now
  cuts at a word and drops an unclosed bracket. A pause and its window are summarised as one item ("New entries
  paused: no → yes (from … until …)") in the version summary and the plain-text acknowledgement, not three "Pause…"
  items. The rehearsal archive is sorted by version number. Health's scheduler line reads "github (backup — GitHub may
  delay scheduled runs)".
- 16 Dec, 15:39 IST, **P1-6 self-test.** Added G-11 (halt), G-12 (earnings gate), G-14 (second opinion), G-18 (book
  isolation), E-01, E-07, E-08, E-12 and A-02 to the golden set run on /selftest. To test the deployed logic rather
  than a copy, the gates were extracted into `lib/rules/gates.ts` and the live order path now calls them (R-13 halt and
  stale-quote proxy, R-14 earnings, band downgrades, book phase, book keys); the inbox and Ask use the same
  `overrideKind`, `isAuthorised` and `askRefusal` the checks call. G-11 checks our documented R-13 behaviour: when the
  Nasdaq halt feed is unavailable, a stock with no trade print for > 5 min is blocked (proxy), rather than pausing all
  entries. **Gap found and closed (G-18):** identical account numbers in both key pairs only logged an error and showed
  a red banner — entries were not actually stopped. Each book's entry loop now refuses entries (R-01) when the two
  stored account numbers match; exits still run. This only adds a block; nothing else in the order path changed.
- 16 Dec, 15:50 IST, **P1-7 daily report check.** Confirmed from the live config and calendar: the PRACTICE report for
  16 Dec is due at 19:15 IST today (`report_time_ist` 19:15; 16 Dec is a PRACTICE trading day), goes to
  `PRACTICE_REPORT_TO`, and is sent from the system Gmail (`GMAIL_ADDRESS`). Health now has a "Daily report" line per
  book: next due time, recipients and sender (masked), and the last report's subject and status once sent.

### BUILD_SPEC_V3 (16 Dec)
- 16 Dec, 15:55 IST, **V3 P0-1 paper-account prefix (R-01b).** Every tick, each book reads /v2/account; if the account
  number does not start with "PA" the book is set to halted (reason R-01b) before any order — entries and exits —
  and Health shows red (quick banner + a per-book "paper account (R-01b)" line). The halt clears itself if a later
  tick sees a PA account. The stored account number now follows the live one, so the same-account check uses current
  data. Test: "PA3HT12IL" passes, "3HT12IL" halts.
- 16 Dec, 15:58 IST, **V3 P0-2 ambiguous tickers (R-U8).** `lib/rules/tickers.ts` holds the 47 short/common-word
  symbols from the spec. For them a ticker counts only if the text writes it as a ticker ($NOW, (NYSE: NOW),
  NYSE:NOW), the feed tags it (Alpaca symbols[], EDGAR CIK map, Finnhub symbol query), or the company's own name
  appears. Applied at storage (text-read channels: wires, FDA — an item left with no ticker is skipped
  `ambiguous_ticker`; FDA name matches are kept) and before scoring (rejected R-U8). The R-U7 entity check no longer
  accepts a bare common-word symbol in the text as naming the company. Tests: tests/tickers.test.ts.
- 16 Dec, 16:01 IST, **V3 P0-3 sector concentration (R-16).** New conditions `max_positions_per_sector` (default 3,
  range 1–10) and `max_sector_pct` (default 30, range 10–60), changeable by Karthik's email like any other condition;
  older stored versions parse with the defaults. Gate after sizing: positions held (market value) + entries still
  pending + this order must keep the order's sector within both limits, else rejected R-16. Sector = Finnhub industry
  mapped to the 11 GICS sectors; unknown counts as its own sector "Unknown". Overview's compliance strip gains a
  "Largest sector" tile; the daily report lists sector exposure under "Still holding". Live config v2 does not store
  the two keys, so the defaults (3 / 30) apply until an email changes them. Tests in tests/golden.test.ts; R-01b,
  R-U8 and R-16 also run on /selftest.
- 16 Dec, 16:06 IST, **V3 P0-4 catalyst horizon (R-X9).** Each signal gets INTRADAY or MULTI_DAY (`lib/rules/horizon.ts`),
  stored on the signal context and on the trade (`trades.horizon`, `horizon_basis`). Type defaults from the spec;
  the 90-day calibration replay (16 Dec run) overrides when n ≥ 15: day-1 median excess above the day-2/day-3 medians
  → INTRADAY, otherwise MULTI_DAY. With today's calibration data: exec_appointment → INTRADAY (data agrees with the
  default); analyst_upgrade (n 213: −0.15% / +0.01% / +0.05%) and product_launch (n 58: +0.16% / +0.04% / +1.10%)
  → MULTI_DAY, overriding their INTRADAY default; buyback, contract_win, guidance_raise, dividend_increase,
  mna_target, fda_approval → MULTI_DAY (data agrees); earnings_beat (n 4) and other_positive (n 0) keep their
  defaults (MULTI_DAY / INTRADAY). INTRADAY trades are time-stopped at close − 15 min on the entry day (3:45 pm ET;
  12:45 pm on half-days) and count as completed trades; MULTI_DAY keeps the max-hold rule. The AI reader now returns
  an optional horizon suggestion with a verbatim quote (prompt event-reader-v2); it is shown in the Why panel with
  "shown only, never decides". Tests: tests/horizon.test.ts; R-X9 on /selftest.
- 16 Dec, 16:10 IST, **V3 P0-5 trailing stop (R-X3b), held at the broker.** `trailStop()` in `lib/rules/gates.ts`:
  only after the breakeven ratchet (R-X3), once the peak (highest last-trade price seen by the every-minute tick,
  stored as `trades.peak_price`) reaches entry + 1.5 × stop distance, the broker stop leg is replaced (Alpaca PATCH)
  with max(entry, peak − 1 × stop distance), rounded to the cent. At most one replacement per minute
  (`trail_updated_at`), only upward, and never at or above the current price. Each replacement is saved in `orders`
  (purpose `trail_stop`; the breakeven replacement is now saved too, purpose `ratchet_stop`) and in the audit log. A
  stop fill after trailing is labelled "R-X1 (trailing stop, R-X3b)". The trim path's OCO re-protect now keeps the
  trailed stop instead of dropping back to breakeven. Tests in tests/golden.test.ts; R-X3b on /selftest.
- 16 Dec, 16:14 IST, **V3 P0-6 "trade more" email preset.** `lib/inbox/presets.ts`. From the authorised sender,
  "trade more", "be more aggressive", "we need more trades", "increase activity", "loosen up" → both entry
  thresholds −5 (half never below 55, full never below 65) and max open positions +2 (never above 12); sizes,
  caps, cash floor and hold rule untouched. "be more conservative / careful / selective", "trade less", "tighten" →
  the existing conservative preset (half-size new positions, entry bar +5). Explicit numbers in the same email
  override the preset for that condition (the AI's change counts as explicit only if its quote has a number or it
  is not a preset parameter, so the AI can't invent its own "trade more" numbers). A phrase inside a question ("why
  don't we trade more?") is not an instruction; both appetites in one email → the normal conservative path. The ack
  names the preset, lists before → after for every value, and says explicit numbers override presets. A "trade
  more" email signed by Anand is refused like any other loosening request. Tests: tests/presets.test.ts; P-MORE on
  /selftest.
- 16 Dec, 16:16 IST, **V3 P0-7 written-reason gate (R-17).** `lib/rules/reason.ts`. The reason is now written by
  code before the order (it used to be written after submission): ticker, headline, source, the verified key
  quote, the event URL, score, band, size, stop and sell-by. `reasonGate()` requires ≥ 80 characters, an http(s)
  event URL contained in the text, and the key quote (≥ 12 characters; verified against the source at read time —
  AI quotes not found in the text are already rejected R-S3, rules-read quotes are sentences of the text) contained
  in the text; otherwise the signal is rejected R-17 and nothing is sent to the broker. The AI wording may replace
  the pre-entry reason afterwards only if its numbers are grounded and the result still passes the same gate (the
  quote and URL are appended as "Evidence"). Tests: tests/reason.test.ts; R-17 on /selftest.
- 16 Dec, 16:17 IST, **V3 P0-8 learning refinements** (`lib/learning/trust.ts`, basis unchanged: excess vs the
  market/sector benchmark). Asymmetric: a wrong call (s < 0.5) adds 1.25 × w × (1 − s) to b; a right call adds
  w × s to a (and w × (1 − s) to b as before). Forgetting: once a source has n ≥ 3 outcomes, before each update its
  evidence shrinks toward its tier prior by 3% (a = prior_a + 0.97 × (a − prior_a), same for b). The asymmetry also
  applies to event-type stats; forgetting applies to sources only (event types have no stored prior). The golden
  G-07 expectation moves from (4,4) .500 to (4,4.25) .485 as the spec says. Sources page header now says "losses
  count 1.25× and old results fade 3% per trade". No trade has closed yet, so no stored trust value changes today.
  Tests: tests/learning.test.ts; G-07 and P0-8f on /selftest.

### BUILD_SPEC_V4 FINAL (16–17 Dec)
- 16 Dec, 16:35 IST, **V4 A-1 completion audit** → `COMPLETION_AUDIT.md` (30 items). Fixed now, no trading effect:
  (1) week selector on /weeks (`?week=`, prev-week deltas still compare with the book's previous week);
  (2) AA contrast — light red #d93036 → #b3242a, green #23863a → #1a6e2e, amber #b97a00 → #7f5400, faint grey
  #9a9aa4 → #6a6a74 (light) and #70707a → #8b8b95 (dark); all now ≥ 4.8:1 on page and card backgrounds and ≥ 4.2 on
  the tinted banner backgrounds. Trading-logic gaps (debate, audit chain, insider/attention feeds) are left for
  Phase B.
- 16 Dec, 16:35 IST, **V4 A-2 CI.** `.github/workflows/ci.yml` on push and pull request: npm ci, lint, tsc, vitest,
  next build; badge in README. No secrets, no deploy. `next lint` showed 16 errors, all React Compiler advisories
  (set-state-in-effect mounted checks, refs read in vendored animation components, `<select>` helpers built inside a
  server component, a cookie write in a click handler); none is a bug, so they are set to "warn" instead of
  rewriting UI code during the freeze window. Desktop-sync duplicates ("* 2.*") are ignored by lint.
- 16 Dec, 16:45 IST, **V4 A-4 docs and viva.** README: new "How it decides — details" section (Books and weeks, Score
  out of what's available, How trust works, Holding horizons, Sector limits, Trailing stop and written reason, Privacy
  filter, Simulation lab); the tick outline and the Components Map regenerated from the current code (privacy
  filter, presets, R-U8/R-16/R-17/R-01b, horizons, trailing stop, learning weights, calibration and the simulation
  lab as a separate box). VIVA.md: six boxes, a 2-minute demo path, and the question bank answered from the code
  (zero-trade night and the score report, calibration weights, rescaling out of 92, broker-side stops, trust vs the
  market, why one loss doesn't ban a source, losses 1.25×, the email filter, what we didn't build).
- 16 Dec, 16:50 IST, **V4 A-3 simulation lab.** `scripts/simulate.ts` replayed the last 5 completed US sessions
  (9–15 Dec) through the live rule code with a rules-only read: 10,455 Alpaca news items → 849 positive single/dual-ticker
  events → 289 reached scoring → **1 trade, 1 completed**. SIM-T001 SNY (score 62.8, half size, 1.97%), entered
  11 Dec 11:45 ET at $53.14, sold by the time-stop on day 3 (15 Dec 3:45 pm ET) at $52.98: −$6.03 (−0.31%) vs the S&P 500
  −2.93% over the same window (excess +2.62%, so trust rose .571 → .603). Book −0.006% vs S&P 500 −4.56% over the 5 days;
  max position 1.97%, min cash 98.03%, longest hold 3 trading days, no breaches. Of 289 scored, 38 were near-misses and
  250 below the bar; 222 earlier candidates had no 15-minute bar before the entry cut-off, 68 failed liquidity, 51 price,
  29 the entity check. Caveats: corroboration (up to 15 points), halts, the earnings gate, the link check, the AI read
  and the second opinion are not replayed, so simulated scores sit below live ones and trade counts are a floor; the one
  trade came from a rules-only read that labelled an award press release "FDA approval", which the live AI read and
  second opinion are there to catch. Results are only in the `sim` schema and on /simulation ("Simulation — not real
  trades, not the graded account"); never in live views, weekly history, readiness or reports. The script refreshes
  the shared company-profile and calendar caches (same values the live system fetches).
- 16 Dec, 17:13 IST, **V4 B-2 bull/bear debate (flag `debate_enabled`).** Every signal at or above the half band (and
  not from a red-flagged source) gets two strict-JSON Gemini calls: bull {thesis ≤ 60 words, catalyst_path, quote} and
  bear {thesis, red_flags enum, invalidation_trigger, quote}. Each quote must be found in the source text or that side
  shows "no evidence" and is ignored. Rule R-DB (`lib/rules/debate.ts`): any verified bear flag takes full → half; only
  dilution_or_offering or guidance_contradiction blocks a half-size trade (logged as near-miss "bear red flag: <flag>",
  shadow-tracked). The bull can never upgrade. If the AI cost ceiling is hit the debate is skipped with a label and no
  downgrade; a failed bear call also means no downgrade. Both cards show side by side in the Why panel, labelled AI.
  Tests: `tests/debate.test.ts` (rule cases + mocked AI: verified dilution quote blocks, unverified quote ignored).
  Live check on 3 recent signals (IRDM ×2, GRAL): both quotes verified, bear "none", ~$0.002–0.005 per debate.
- 16 Dec, 17:18 IST, **V4 B-3 tamper-evident audit chain.** audit_log gains prev_hash and entry_hash; entry_hash =
  SHA-256(prev_hash + canonical JSON of {id, actor, action, detail, at}) with keys sorted. Writes stay exactly as
  before (an audit write can never block a trade or exit); each tick's new "audit_chain" step seals unsealed rows in id
  order (under the tick's lease lock, so the chain can't fork) and verifies the last 500 rows; a failing step is only
  logged. Back-fill: all 118 existing rows sealed from genesis and the full chain verified. Health shows "Audit chain
  verified ✓ (N entries, last at …)" or a red break with the first bad row id; /api/audit/verify recomputes the full
  chain; footer link "Audit trail" (/audit: actor, action, time, hash — details stay server-side). Rows written
  between ticks show "sealing…" for up to a minute. Note: a later privacy scrub of a sealed row would (correctly)
  show as a break at that row. Test: `tests/audit-chain.test.ts` (edit one row's detail → breaks at that row).
- 16 Dec, 17:30 IST, **V4 B-5 self-test additions.** /selftest now also runs DB-01…DB-03 (debate rule: any verified flag
  full → half; dilution / guidance contradiction blocks half; unverified quote ignored), AC-01 (audit chain: untouched
  verifies, an edited row breaks at that row), F-01 (Form 4: officer open-market purchase counts, sale / non-officer
  doesn't), F-02 (Wikipedia spike ≥ 2× 30-day median), F-03 (feeds off → max 92; both on → +8 raw, max 100). R-01b,
  R-U8, R-16, R-X9, R-X3b, R-17, P-MORE, G-07 and P0-8f were already there.
- 16 Dec, 17:33 IST, **V4 B-7 Pilot readiness card** on /health: phase (starts 17 Dec at the 8:00 pm IST open), account clean
  before start, margin ×1 / no shorting, "PA" prefix, separate accounts, scheduler fresh, sources healthy, AI failures
  < 5% in the last hour, audit chain verified. Built only from the existing checks (no extra broker calls), so it can't
  disagree with them. The grader rehearsal gained E-13 ("We need more trades this week" → trade-more preset).
- 16 Dec, 17:35 IST, **B-2 fix.** 4 of 82 AI calls in the last hour failed schema checks — all debate_bear answers with
  `supporting_quote` or `invalidation_trigger` = null when there was no red flag (AI failures 4.9%, just under the
  5% banner). Empty fields are now read as blank (an empty quote is never "verified", so it can't downgrade anything).
  Test added. `scripts/first-hour-review.ts` prepared for tonight's review (read-only).
- 16 Dec, 17:38 IST, **V4 C-2 fix.** The Inbox "Sent" table listed the 22 replies to rehearsal emails (sent to
  PRACTICE_REPORT_TO on 15 Dec) outside the rehearsal toggle. They now show only with "Show rehearsal".
- 16 Dec, 17:45 IST, **R-SC entry re-check (found while planning B-6).** During the first hour each book looks back 18 h
  for candidates and used the band each signal got when it was scored — never re-checked against the conditions in
  force at entry. So a signal scored under a looser bar (e.g. during the grader rehearsal, whose "trade more" email
  drops the bar to 55/65 for a few minutes) or before Karthik raises the bar could still enter. Now, at entry, a
  candidate below the current half bar is blocked (R-SC, logged on the signal) and "full" needs the current full bar,
  else half. It can only hold back or size down, never size up; risk limits untouched. Golden R-SC on /selftest.
- 16 Dec, 17:48 IST, **B-6 fix (E-05).** The V3 "be more conservative" preset caught a bare "Be more careful from here."
  and applied it as a plain change: right values, but no request to confirm (R8), and the sentence was listed as "not
  applied". A bare conservative appetite email with no numbers now takes the R8 path again: the same conservative
  reading (half size, bar +5) is applied and Karthik is asked to confirm. With numbers, the preset path is unchanged.
- 16 Dec, 17:53 IST, **B-6 fixes (run 2).** (1) E-01: the AI named position_limit_pct and quoted "no single position above
  5%" but returned value null, so nothing was applied. A missing value is now taken from the single number in the
  model's own quote (two numbers or none → still not applied). (2) E-02: the every-minute tick took the rehearsal email
  while the script was waiting for it. The tick now leaves rehearsal emails to the rehearsal script.
- 16 Dec, 17:55 IST, **B-4 decision: insider and attention feeds built and verified, left OFF.** Replay of the last 24 h
  (397 scored signals, 269 tickers): insider lookups ok 268 (9 qualifying buys, e.g. GEV director 1,500 sh at $696,
  BFH CFO 10,000 sh at $22.23); attention lookups ok 169 (3 spikes: RIO, CPAY, PJT). Tightened first after a looser
  run showed noise (person/court-case articles, 2-view pages, a 43-share buy, prices missed after a footnote). Result
  with both on: at/above 60 went from 4 to 1 (IRDM 66.7 → 61.3, QBTS 63.8 → 58.7, KRYS 62.7 → 59.5, GRAL 61.2 → 58.0)
  because a healthy feed that finds nothing puts its 5 or 3 points back into the maximum. That works against the goal of
  20 well-reasoned trades and none of tonight's candidates gained, so both flags stay OFF; Sources says "deferred — feed
  off; scores rescaled". One command turns either on (RUNBOOK hot-fix flags).
- 16 Dec, 17:58 IST, **B-6 grader rehearsal on PRACTICE: 13/13** (12 brief emails + "We need more trades this week").
  Run 1 12/13 (E-05), run 2 11/13 (E-01, E-02), both fixed above; run 3 13/13. Rehearsal versions v3–v10 archived;
  live conditions are v1 → v2 only, v2 in force (verified identical). Replies went to PRACTICE_REPORT_TO only.
- 16 Dec, 17:59 IST, **FIX (real breakage): Ask Anchorline tool calls failed** ("Function call is missing a
  thought_signature"). Gemini 3 needs the model's own functionCall parts sent back with their thought signatures; the
  loop rebuilt them without. It now sends the model's turn back unchanged. Checked live: a two-tool question answered
  (listTrades, getConditions, $0.0018) and "raise the limit to 20%" still refused. Also: the email reader's
  "unsupported" list now reads a missing field as blank (6 schema failures during the rehearsal). These two caused the
  9% AI-failure banner; the debate_bear nulls in that hour were from before the 17:3x fix.
- 16 Dec, 18:31 IST, **AI failures 12/182 (6.6%) in the last hour.** 9 were already fixed at ~18:00 (6 email reader
  "unsupported.request" missing, 3 Ask thought_signature) and age out of the window by ~19:00. The rest were the debate's
  bear call: quotes over 600 characters (and one null quote from before the earlier fix). The one retry with the error
  already existed but an over-long answer failed twice, so debate fields are now trimmed instead of rejected (thesis to
  60 words, quote to 600 characters, unknown red-flag labels dropped). A trimmed quote is still verified word for word.
  Also: both optional score feeds now show on Health and on Sources ("Score feeds" card), OFF with the reason.
- 16 Dec, 18:43 IST, **B-4 re-check after the Form 4 price fix:** 306 tickers, insider lookups ok 305 (11 buys, all now
  priced, e.g. PLTR director 850,100 sh at $144.61, HOOD director 222,000 sh at $67.31); attention ok 192 (3 spikes);
  458 signals, at/above 60: 6 → 2 with both feeds on (JBL 82.8 → 76.2 stays; IRDM, QBTS, KRYS, HRMY, GRAL drop under).
  Same conclusion: both stay OFF.
- 16 Dec, 19:02 IST, **Books aligned to the brief's test window (14–18 Dec)** — on the user's instruction (only the
  submission deadline moved). PILOT 16 → 18 Dec (trades from tonight's 8:00 pm IST open), PRACTICE 15 → 16 Dec.
  Vercel production env PILOT_START_DATE=2026-12-16, PILOT_END_DATE=2026-12-18, PRACTICE_END_DATE=2026-12-16; books
  table updated; config v3 sets pilot_end_date 2026-12-18 ("aligned to the brief's test window (14–18 Dec)"), still
  extendable by Karthik's email (scripts/align-window.ts). The "Pilot account clean" check only ever ran in the
  "before" phase and never blocked entries; with the start moved to today it stops (it last read 0 orders, 0 positions).
  Every other guard unchanged: paper URL, PA prefix, margin ×1, no shorting, separate accounts. Checked with the real
  functions: PILOT flat by Fri 18 Dec 3:45 pm ET (R-X7); no entries after 1:00 pm ET on 18 Dec (R-09 last day);
  every sell-by capped at 18 Dec 3:45 pm ET (R-10). PRACTICE now ends tonight: no entries after 1:00 pm ET
  (11:30 pm IST), flat by 3:45 pm ET (2:15 am IST). Weekly history: Week 0 = PRACTICE 15–16 Dec, Week 1 = PILOT
  16–18 Dec. Tonight's 7:15 pm PILOT report is "Pilot day 1 — trading starts at tonight's open" (overnight read, top
  candidates, conditions in force) to REPORT_TO. B-6 rehearsal not run again tonight (it now refuses once PILOT has
  started; it passed 13/13 at 17:58).
- 16 Dec, 20:04 IST, **FIX (real breakage): no entries at the open.** The first tick after the open ran at 9:30:57 ET,
  before the 9:35 entry window, and stamped all 10 candidates in both books "blocked R-09". A stamped candidate was
  never looked at again, so the 18-hour first-hour look-back was lost. Cleared those R-09 stamps (10 per book) at
  20:04 IST so the next ticks re-check them through every gate. Code: the entry window is checked before any candidate
  is read (nothing stamped outside it), and blocks that can clear on their own (R-09 window, R-11 pause, R-05 slots,
  R-07 daily loss, R-03 cash, R-X8, R-SC, R-01/R-02 account checks, R-U5 cooldown, R-06 already held) are retried
  each tick. Permanent blocks and trades still stick. No risk rule changed.
- 16 Dec, 20:06 IST, **FIX (real breakage): PRACTICE could not trade a signal PILOT had traded.** A signal's shared
  decision becomes "traded" when one book enters; the entry query only read "candidate", so the other book never saw
  it. Each book now reads candidates and traded signals and decides from its own book result. PRACTICE's 5 R-09 stamps
  (re-made by the old code just before 9:35) cleared. PILOT entered IRDM, QBTS, KRYS, HRMY, GRAL at 9:35:43 ET (half
  size, ~4% each).
- 16 Dec, 20:51 IST, **FIX (real breakage): closed trades recorded P&L $0.** In finalizeClose, `sells.sort(...).pop()`
  sorted the fills array in place and removed its last element before P&L was summed, so a trade closed by a single
  fill stored pnl_usd 0 (the % and exit price were right). Found on P-T002 QBTS (PILOT's first completed trade, broker
  stop at $8.61 vs entry $9.05). Now sorts a copy. P-T002 corrected from Alpaca's fills: 439 × (8.61 − 9.05) =
  −$193.16. No other closed trade had $0. Also: GRAL (both books) and HRMY (PRACTICE) entries were cancelled unfilled
  at the entry limit's time-out — normal.
- 16 Dec, 21:42 IST, **Pre-freeze fixes (owner's list; no trading rule changed).**
  1. *Benchmark check, P-T002 QBTS:* the S&P figure was right. SPY was taken at the trade's own fill (14:36:13Z, $691.50)
     and at the tick that recorded the close ($689.90): −0.23%. The −4.28% was **excess vs the sector ETF (XLK,
     −0.59%)**, shown under a column wrongly titled "vs S&P 500". Relabelled to "Excess vs benchmark" with the ETF named
     (vs XLK / vs SPY) on /trades and the Why page. Excess, verdict and the source-trust update were correct; nothing to recompute.
  2. *Health:* the "0 entries, 0 exits" was the last tick's own step detail. Added a "Book activity" card from the shared
     bookSummary (the same function as Overview, Weekly and /owner); the tick table now says it is per-tick.
  3. */trades and Why page:* book name (Pilot / Practice) on every row; stop, target, trailing/breakeven state and horizon
     ("same-day" / "multi-day, up to day 3"); cancelled entries read "entry cancelled — limit not filled within 2 min, never chased".
  4. *Sector map (real bug):* "Biotechnology" matched /technology/ before /biotech/, so KRYS and GRAL were Technology/XLK.
     Health Care now matches first (test added). Re-mapped with scripts/remap-sectors.ts: P-T003, X-T003 KRYS → Health
     Care/XLV (XLV $174.03 at their own entry, 1-min bar); P-T005, X-T005 GRAL (cancelled, never filled) → Health Care.
     R-16 re-checked: PILOT Health Care 2 positions 8% (limit 3 / 30%) ok; PRACTICE all sectors 1 position, ok.
  5. *Home:* the heading already showed the selected book; the browser tab title now does too.
- 16 Dec, 21:58 IST, **AI resilience (owner's instruction, after the 9:46 pm freeze; no trading rule or threshold changed).**
  lib/ai/resilience.ts + lib/ai/client.ts. (1) One shared per-minute bucket for every Gemini call, counted in the
  database so all serverless instances share it (GEMINI_RPM, default 10; set to 80% of the key's limit once a 429
  names it). (2) Priorities: email interpreter 1, event reader 2, reason writer 3, second opinion 4, debate 5,
  lessons/report/family 6, Ask 7. From 80% of the bucket only 1–3 go; at the limit 1–3 wait (up to 15 s, then the
  fallback model) and 4–7 are skipped and logged as "skipped to save quota" (not failures). (3) 429: Retry-After
  honoured if ≤ 12 s, one retry, then gemini-3.5-flash-lite once (separate quota; newest flash-lite id that answered
  on our key), then rules-only. Timeout: one retry with a shorter prompt, then rules-only. Every call is logged once
  with its path (ai_calls.path, added column). (4) Results cached by input hash (generateText now too). (5) An
  authorised email the interpreter can't read: regex reader if it is confident (explicit changes or the rule-break /
  non-Karthik overrides); otherwise new entries are held (R-IH, exits continue), one "Received — holding new entries
  until parsed" ack is sent, and the interpreter is retried every tick until it parses (status awaiting_ai, not
  limited by the 4-attempt cap). The ack has its own dedupe key so the final confirmation still goes out. (6) Debate /
  second opinion unavailable → "AI check unavailable — rules decided", no downgrade. (7) Banner: a working fallback
  is a grey chip on Overview ("AI fell back to rules for N calls in the last hour"); amber only if the rules path
  also failed or Karthik's email waited > 15 min; red only for stopped trading (unchanged). (8) tests/resilience.test.ts
  (429 storm for 30 ticks, 1-hour 503 outage, 30 minutes of 429s on Karthik's email); /selftest AI-01…AI-04.
  Why now: today's "quota" failures were 503 "high demand" refusals and schema slips; the amber banner made a working
  fallback look like a fault.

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
- 16 Dec, 14:45 IST, P0-2 privacy filter. A dedicated mailbox couldn't be created; the system uses one Gmail (one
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

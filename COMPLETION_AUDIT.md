# Completion audit — BUILD_SPEC_V4 A-1

Audited 16 Dec 2026, 16:30–16:45 IST, against production (https://anchorline-pilot-theta.vercel.app) and the code.
Status after the Phase A fixes. "Partly" = exists, but something can't be shown until the event happens (e.g. the
first real trade); that is stated in the gap column. Trading-logic gaps are listed at the end for Phase B.

| # | Item | Status | Evidence | Gap (partly / missing) |
|---|---|---|---|---|
| 1 | Two books + isolation + "Pilot account clean" | done | Health "paper account (R-01b)", "Books use different accounts"; `lib/rules/gates.ts` accountsDistinct; G-18 on /selftest. The "account clean" block was skipped for the 16 Dec start on the owner's instruction (PILOT trades from the 16 Dec open); every other guard kept | — |
| 2 | Overview hero, compliance, open positions, readiness chip | done | `/` (Compliance board with 6 tiles incl. Largest sector, Where the money is, readiness chip) | — |
| 3 | Day/night toggle (no flash, persisted) | done | `components/chrome.tsx` ThemeToggle (next-themes, localStorage); `app/layout.tsx` suppressHydrationWarning | — |
| 4 | ⌘K command palette | done | `components/chrome.tsx` CommandPalette (trade IDs, tickers, sources, weeks, pages) | — |
| 5 | Book switcher | done | header BookSwitcher (`?book=X|P`) | — |
| 6 | Week selector | done (fixed) | `/weeks` "Week:" selector (`?week=`), plus the palette | Was missing; added in A-1 |
| 7 | Weekly history: Week 0 · Practice, Week 1 · Pilot, ▲/▼ deltas, CSV | done | `/weeks`, `/api/export/weeks`; `components/ui.tsx` Delta (▲/▼) | Deltas show "•" until two weeks have numbers |
| 8 | Trades: search/filter/sort/CSV + Why panel per trade | done | `/trades` (book name, stop · target · horizon, excess vs named benchmark, "entry cancelled — limit not filled within 2 min, never chased"), `/api/export/trades`, `/trades/P-T001…P-T005` live with evidence, reason, score, debate, sizing | — |
| 9 | Near-misses | done | `/trades` NearMissPanel; `/calibration` score report | — |
| 10 | Sources: two tables, publisher rows, how trust works, considered-not-used | done | `/sources` (Trade-reason sources with ↳ publisher rows, Context feeds, "losses count 1.25× and old results fade 3% per trade", Considered, not used) | — |
| 11 | Conditions: live + rehearsal archive | done | `/conditions`, `/conditions?rehearsal=1` | — |
| 12 | Inbox: privacy classes, rehearsal toggle | done | `/inbox` ("N personal emails ignored — content not stored", rehearsal toggle) | — |
| 13 | Costs: USD + ₹ with FX source, per trade, Ask cost, ROI line | done | `/costs` | Per-trade cost rows appear after the first trade |
| 14 | Calibration: 90-day replay, score bands, last-24 h panel | done | `/calibration` | — |
| 15 | Health: all checks, AI failures by reason, report status | done | `/health` | — |
| 16 | Brief | done | `/brief` | — |
| 17 | /owner: readiness, Anand mode, weekly bars | done | `/owner` ("Ready for real money?", Anand mode, Weekly P&L bars) | — |
| 18 | /family/F-07: letter, live ₹, statement PDF, wrong token → friendly page | done | `/family/F-07?k=…` 200 with ₹ values; `/family/F-07/statement?k=…` 200 application/pdf; wrong key → "We couldn't open this page" (404) | — |
| 19 | Ask Anchorline: read-only tools, refuses rule changes, rate limit, cost cap, quick actions | done | `lib/ai/ask.ts` (read-only tools, CHANGE_RE refusal, ceilingHit("ask")); `app/api/ask/route.ts` (10/min, 200/day per hashed IP); A-02 on /selftest | — |
| 20 | Daily report per book + final wrap after the book's last close | partly | `lib/report.ts` dueReports; 16 Dec 7:15 pm IST: PILOT "Pilot day 1 — trading starts at tonight's open" and PRACTICE report sent | PRACTICE wrap after tonight's close (16 Dec); PILOT reports 17–18 Dec and its wrap after the 18 Dec close — happen after the freeze |
| 21 | Acknowledgement emails | done | grader rehearsal 12/12 (`scripts/grader-rehearsal.ts`) | — |
| 22 | Stale-data banner + report first line | done | dashboard red/amber banners (`app/(dash)/layout.tsx`, quickHealth); report "Data may be stale" first block (`lib/report.ts`) | — |
| 23 | /why with Nine checks | done | `/why` | — |
| 24 | /selftest | done | `/selftest` 41/41 | — |
| 25 | README sections | done (A-4) | `README.md` "How it decides — details" (books and weeks, score out of 92, trust, horizons, sector limits, trailing stop, privacy filter, simulation lab); Components Map regenerated (Mermaid); `VIVA.md` six boxes, 2-min demo path, Q bank | — (PNG at `docs/components-map.png`) |
| 26 | QUESTIONS.md | done | `QUESTIONS.md` | — |
| 27 | scripts/grader-rehearsal.ts | done | `npm run rehearsal` | Re-run planned in B-6 |
| 28 | Mobile layout | done | MobileNav (bottom bar + "More" sheet); Overview and Weekly history checked at 375 px on production, 16 Dec | — |
| 29 | Both themes pass AA contrast | done (fixed) | `app/globals.css` | Light red 4.28, green 4.17, amber 3.24 and faint grey (both themes) were below 4.5:1; darkened to ≥ 4.8 on page and card backgrounds |
| 30 | Footer: model id, sender address, PAPER badge, "Not investment advice" on every page | done | `app/(dash)/layout.tsx` footer; family page and PDF carry PAPER + not-advice | — |

| 31 | CI (A-2) | done | `.github/workflows/ci.yml`; first run on 3c934b3 green; README badge | — |
| 32 | Simulation lab (A-3) | done | `/simulation`; `scripts/simulate.ts`; schema `sim`; summary in DECISIONS.md (16 Dec, 16:50) | Halts, earnings gate, link check, AI read and corroboration not replayed (listed on the page) |
| 33 | RUNBOOK.md (C-3) | done | `RUNBOOK.md` (final) | — |

## Phase B items (done tonight, 16 Dec — schedule moved up from 17 Dec)
| Item | Status | Evidence |
|---|---|---|
| B-2 Bull/Bear debate (`debate_enabled` ON) | done | tests/debate.test.ts; DB-01..03 on /selftest; Why panel "Rule outcome (R-DB)" |
| B-3 Audit chain | done | tests/audit-chain.test.ts; /api/audit/verify; Health "Audit chain verified ✓"; /audit; footer link |
| B-4 Insider + attention feeds | built, verified, OFF | tests/feeds.test.ts; scripts/feeds-replay.ts; Sources "deferred — feed off; scores rescaled"; DECISIONS B-4 (4 → 1 signals ≥ 60 with feeds on) |
| B-5 Self-test additions | done | /selftest 49/49 incl. R-SC, AC-01, DB-01..03, F-01..03 |
| B-6 Grader rehearsal (PRACTICE) | done 13/13 | scripts/grader-rehearsal.ts; v3–v10 archived (rehearsal); live v1 → v2 → v3 (v3 = pilot_end_date 2026-12-18) |
| B-7 Pilot readiness | done | Health "Pilot readiness: Ready" (9 checks) |
| R-SC entry re-check (found during B-6 planning) | done | golden R-SC; DECISIONS |

## Phase C
| Item | Status | Evidence |
|---|---|---|
| C-1 Black-box check | done | live trade Why pages (P-T001…P-T005) and news links all HTTP 200; all pages 200, no console errors, desktop + mobile, day + night; scripts/consistency.ts PASS; Audit page made scrollable on mobile |
| C-2 Clean graded views | done | rehearsal replies hidden from Inbox Sent unless toggled; /conditions shows the live versions with an archive toggle; Simulation only in its tab; PILOT shows only its own trades (5 Alpaca orders = 5 trades, 0 mismatches — scripts/match-orders.ts) |
| C-3 RUNBOOK | done | RUNBOOK.md |
| C-4 Freeze | done | final tag `v1.1-pilot` (after the AI-resilience change the owner asked for); first freeze `v1.0-pilot` kept; hashes and times in README "Release" |


## Live session, 16 Dec (PILOT day 1, from the 8:00 pm IST open)
Real breakages found after the open and fixed before the freeze (each in DECISIONS.md; no trading rule changed):

| Found | Breakage | Fix | Evidence |
|---|---|---|---|
| 20:03 | First tick (9:30:57 ET) stamped all candidates "blocked R-09" before the 9:35 window, permanently | window checked before candidates are read; time-based blocks retried | PILOT entered 5 trades at 9:35:43 ET |
| 20:06 | PRACTICE could not see a signal PILOT had traded | each book decides from its own result | PRACTICE entered the same signals at 20:07 IST |
| 20:50 | Single-fill exits stored P&L $0 | copy before sort in finalizeClose; P-T002 corrected to −$193.16 from Alpaca fills | /trades/P-T002 |
| 21:38 | "Biotechnology" mapped to Technology | Health Care matched first; KRYS, GRAL re-mapped; R-16 re-checked ok | scripts/remap-sectors.ts; test |
| 21:38 | /trades column "vs S&P 500" showed excess vs the sector ETF | relabelled "Excess vs benchmark (vs XLK / SPY)"; SPY figures verified at each trade's own fill and exit | /trades, Why page |
| 21:50 | AI quota/outage could look like a breakdown; an email could wait on the interpreter | shared rate bucket + priorities, 429/timeout ladder with flash-lite fallback, email hold + ack + retry, grey/amber/red levels (owner's instruction) | tests/resilience.test.ts; /selftest AI-01…AI-04 (53/53) |
| 21:38 | Health showed one tick's "0 entries, 0 exits" | Book activity card from the shared bookSummary | /health |

PILOT at the freeze: 5 orders in Alpaca = 5 trades on /trades (IRDM, KRYS, HRMY open; QBTS closed at its stop; GRAL entry
not filled), 3 positions = 3 open trades, 0 mismatches. First-hour review: FIRST_HOUR_REVIEW_16DEC.md.

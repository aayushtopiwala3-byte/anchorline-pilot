# Completion audit — BUILD_SPEC_V4 A-1

Audited 16 Dec 2026, 16:30–16:45 IST, against production (https://anchorline-pilot-theta.vercel.app) and the code.
Status after the Phase A fixes. "Partly" = exists, but something can't be shown until the event happens (e.g. the
first real trade); that is stated in the gap column. Trading-logic gaps are listed at the end for Phase B.

| # | Item | Status | Evidence | Gap (partly / missing) |
|---|---|---|---|---|
| 1 | Two books + isolation + "Pilot account clean" | done | Health "Pilot: account clean / before start", "paper account (R-01b)"; `lib/rules/gates.ts` accountsDistinct; G-18 on /selftest; `scripts/.acct.ts` shows PILOT 0 orders / 0 positions | — |
| 2 | Overview hero, compliance, open positions, readiness chip | done | `/` (Compliance board with 6 tiles incl. Largest sector, Where the money is, readiness chip) | — |
| 3 | Day/night toggle (no flash, persisted) | done | `components/chrome.tsx` ThemeToggle (next-themes, localStorage); `app/layout.tsx` suppressHydrationWarning | — |
| 4 | ⌘K command palette | done | `components/chrome.tsx` CommandPalette (trade IDs, tickers, sources, weeks, pages) | — |
| 5 | Book switcher | done | header BookSwitcher (`?book=X|P`) | — |
| 6 | Week selector | done (fixed) | `/weeks` "Week:" selector (`?week=`), plus the palette | Was missing; added in A-1 |
| 7 | Weekly history: Week 0 · Practice, Week 1 · Pilot, ▲/▼ deltas, CSV | done | `/weeks`, `/api/export/weeks`; `components/ui.tsx` Delta (▲/▼) | Deltas show "•" until two weeks have numbers |
| 8 | Trades: search/filter/sort/CSV + Why panel per trade | partly | `/trades`, `/api/export/trades`, `app/(dash)/trades/[id]/page.tsx` (horizon, score raw/92, AI label) | No trade has been placed yet; the Why panel is shown live after the first PRACTICE trade |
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
| 20 | Daily report per book + final wrap after the book's last close | partly | `lib/report.ts` dueReports (report + wrap); PRACTICE 15 Dec report sent | PRACTICE wrap is due after the 18 Dec close; PILOT reports start 17 Dec |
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
| 33 | RUNBOOK.md (C-3) | partly | `RUNBOOK.md` draft | Finalise in Phase C |

## Phase B items (done tonight, 16 Dec — schedule moved up from 17 Dec)
| Item | Status | Evidence |
|---|---|---|
| B-2 Bull/Bear debate (`debate_enabled` ON) | done | tests/debate.test.ts; DB-01..03 on /selftest; Why panel "Rule outcome (R-DB)" |
| B-3 Audit chain | done | tests/audit-chain.test.ts; /api/audit/verify; Health "Audit chain verified ✓"; /audit; footer link |
| B-4 Insider + attention feeds | built, verified, OFF | tests/feeds.test.ts; scripts/feeds-replay.ts; Sources "deferred — feed off; scores rescaled"; DECISIONS B-4 (4 → 1 signals ≥ 60 with feeds on) |
| B-5 Self-test additions | done | /selftest 49/49 incl. R-SC, AC-01, DB-01..03, F-01..03 |
| B-6 Grader rehearsal (PRACTICE) | done 13/13 | scripts/grader-rehearsal.ts; v3–v10 archived; live v1 → v2 |
| B-7 Pilot readiness | done | Health "Pilot readiness: Ready" (9 checks) |
| R-SC entry re-check (found during B-6 planning) | done | golden R-SC; DECISIONS |

## Phase C
| Item | Status | Evidence |
|---|---|---|
| C-1 Black-box check | done | all pages 200, no console errors, desktop + mobile, day + night; scripts/consistency.ts PASS; Audit page made scrollable on mobile |
| C-2 Clean graded views | done | rehearsal replies hidden from Inbox Sent unless toggled; /conditions shows v1 → v2 with archive toggle; Simulation only in its tab; PILOT 0 orders |
| C-3 RUNBOOK | done | RUNBOOK.md |
| C-4 Freeze | see README "Release" | tag v1.0-pilot |

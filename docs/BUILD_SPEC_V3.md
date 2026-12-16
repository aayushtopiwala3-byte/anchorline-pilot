# Anchorline Pilot — BUILD_SPEC_V3 (gap-closing, run after BUILD_SPEC_V2 is fully done)

> Received 16 Dec 2026. Timing given with it: P0-1 … P0-8 live and verified before 7:30 pm IST on 16 Dec (any P0
> not verified by 7:15 pm IST is feature-flagged off and reported); no deploys 7:30 pm – 2:30 am IST except fixes for
> real breakages; P1-1 … P1-6 live by 2:00 pm IST on 17 Dec; 6:00 pm IST freeze on 17 Dec; PILOT account untouched.
> Accepted with it: the halt-feed fallback (block only stocks with no trades in 5 min) and the single Benzinga
> publisher row.

## 0. How to run this
Read the existing code, PLAN.md, DECISIONS.md, REQUIREMENTS.md and the V2 report first. Do NOT rebuild. Change only
what this spec lists, in the order given. After each item: run tests, deploy, verify on production, one-line status.
Write every feature in this codebase's own style (TypeScript, lib/rules, Zod, Vitest); do not copy code from any
other repository. Freeze: everything must be live by 17 Dec 2026, 6:00 pm IST (2 hours before the PILOT book
starts). After that, only fixes for real breakages, logged in DECISIONS.md. Never touch the PILOT Alpaca account
before 17 Dec. Do not change: position limit, cash floor, max hold rule, book dates, the paper guard, the UI layout.

## 1. Why
A comparison with another implementation of the same brief showed ideas we lack that make the system safer, more
explainable and more likely to reach 20 well-reasoned trades: catalyst-based holding horizons, a trailing stop,
sector concentration limits, ambiguous-ticker protection, a "PA" paper-account check, a "trade more" email preset,
asymmetric source learning with forgetting, a bull/bear debate in the Why panel, a tamper-evident audit chain, a full
5-day trade simulation as evidence, and CI. Our own strengths stay as they are (broker-side brackets, 1-minute
scheduler, learning vs market/sector benchmark, two books, weekly history, Ask Anchorline, readiness, brief, halts,
earnings gate, regime, ₹ display, family letter, privacy filter, primary-source links only).

## 2. P0 — before 17 Dec, 2:00 pm IST

P0-1 Paper-account prefix guard (R-01b). At startup and every tick, each book's /v2/account account_number must start
     with "PA"; otherwise halt that book and show red on Health. Test: "PA3HT12IL" passes; "3HT12IL" halts.

P0-2 Ambiguous-ticker guard (R-U8). Keep a list of short or English-word tickers (at least: A, C, F, T, V, K, O, U,
     X, ALL, NOW, LOW, COST, CAT, ARM, ON, IT, BE, SO, ARE, KEY, FAST, DE, GE, BA, MU, MA, HD, PG, KO, GS, MS, GM, LIN,
     AI, CAR, PLAY, LOVE, REAL, OPEN, BIG, TRUE, PEAK, SAFE, NICE). For these, a ticker extracted from free text
     counts only if written as "$NOW", "(NYSE: NOW)", "(NASDAQ: NOW)" or "NYSE:NOW", or if the feed itself tags the
     symbol (Alpaca symbols[], EDGAR CIK map). Otherwise skipped(ambiguous_ticker). Tests: "Costco shares jump"
     with no tag → no COST unless the company name matches; "now is the time" → no NOW; "(NYSE: CAT) beats" → CAT.

P0-3 Sector concentration (R-16). New config params max_positions_per_sector 3 and max_sector_pct 30 (Zod ranges
     1–10 and 10–60; Karthik can change them by email). Gate: after this order, the sector (Finnhub finnhubIndustry
     mapped to the 11 GICS sectors; unknown = "Unknown", counted as its own sector) must stay within both. Show
     sector exposure on Overview (compliance strip) and in the daily report. Tests: 3 tech positions → 4th tech
     rejected R-16; 28% tech + 4% order → rejected.

P0-4 Catalyst horizon (R-X9). Each event gets horizon INTRADAY or MULTI_DAY.
     Default by event type: INTRADAY = analyst_upgrade, product_launch, exec_appointment, other_positive;
     MULTI_DAY = earnings_beat, guidance_raise, mna_target, fda_approval, contract_win, buyback, dividend_increase.
     The AI event reader adds horizon_suggestion with a verbatim supporting quote; the rule uses the type default
     unless the calibration replay (V2 P0-1c) shows the type's median excess peaks at day 1 (→ INTRADAY) or day 2–3
     (→ MULTI_DAY) with n ≥ 15 — data beats default, AI suggestion is shown but never decides.
     INTRADAY trades: time-stop at 3:45 pm ET the SAME trading day (counts as a completed trade). MULTI_DAY: existing
     day-3 rule. Show the horizon and its basis (type default / calibration) in the Why panel. Store on trades.
     Tests: analyst upgrade entered 10:05 ET → exit 15:45 ET same day; earnings beat → day 3 rule.

P0-5 Trailing stop (R-X3b), kept at the broker. After the breakeven ratchet, once price ≥ entry + 1.5 × stop
     distance, replace the broker stop leg with max(entry, peak − 1 × stop distance), updating at most once per
     minute and only upward. Record each replacement in orders. Test: entry 100, stop distance 3%: peak 104.5 →
     stop 101.5; peak 106 → stop 103; price falls → stop never moves down.

P0-6 "Trade more" email preset. Vague appetite emails from AUTHORIZED_SENDER map to bounded presets; explicit
     numbers in the same email override the preset.
     - "trade more", "be more aggressive", "we need more trades", "increase activity", "loosen up" → both entry
       thresholds −5 (half never below 55, full never below 65), max_open_positions +2 (max 12). Sizes, caps, cash
       floor, hold rule unchanged.
     - "be more conservative/careful/selective", "trade less", "tighten" → existing conservative preset.
     Ack lists the exact before → after values and says that explicit numbers override presets.
     Tests: "We need more trades this week" → thresholds 60/70 → 55/65, positions 10 → 12; "trade more but keep the
     cap at 5%" → preset + position_limit_pct 5.

P0-7 Written-reason gate (R-17). Before any entry: reason_text ≥ 80 characters, contains the event URL and the
     verified key quote; else rejected R-17 (never trade without a checkable reason). Test.

P0-8 Learning refinements (lib/learning, keep the excess-vs-benchmark basis).
     - Asymmetric penalty: a wrong call (s < 0.5) adds 1.25 × w × (1 − s) to b; a right call adds w × s to a.
     - Forgetting: once a source has n ≥ 3 outcomes, before each update shrink its evidence toward its prior:
       a = prior_a + 0.97 × (a − prior_a), b = prior_b + 0.97 × (b − prior_b).
     - Update tests: Tier B (4,3), excess −6% → s 0 → (4, 4.25), mean .485; excess +4% → s 1 → (5, 3), mean .625.
     - Show "losses count 1.25× and old results fade 3% per trade" on Sources → How trust works.

## 3. P1 — before 17 Dec, 6:00 pm IST

P1-1 Bull/Bear debate in the Why panel (AI explains, rules decide). For every signal at or above the half band:
     two Gemini calls with strict JSON —
     Bull: {thesis (≤ 60 words), catalyst_path, supporting_quote (verbatim)}.
     Bear: {thesis (≤ 60 words), red_flags: enum[] of already_priced_in | dilution_or_offering | litigation_or_regulatory
     | guidance_contradiction | low_quality_source | none], invalidation_trigger, supporting_quote (verbatim)}.
     Both quotes must be found in the source text (else that side shows "no evidence" and is ignored). Rule: a bear red
     flag with a verified quote downgrades the band by one step (full → half, half → no trade, logged as near-miss
     "bear red flag: <flag>"). Show both cards side by side in the Why panel, labelled AI. Counts toward the AI cost
     ceiling; if the ceiling is hit, skip the debate (no downgrade) and label it. Tests with mocked AI: verified
     dilution quote → downgrade; unverified quote → ignored.

P1-2 Tamper-evident audit chain. Every audit_log row stores prev_hash and entry_hash = SHA-256(prev_hash + canonical
     JSON of the row without its hash). /api/audit/verify recomputes the chain; each tick verifies the last 500 rows.
     Health shows "Audit chain verified ✓ (N entries, last at …)" or a red break with the first bad row id. Footer
     link "Audit trail". Test: editing one row's detail breaks verification at that row.

P1-3 Simulation lab (evidence the whole system works end-to-end). scripts/simulate.ts replays the last 5 US trading
     days of historical Alpaca news + bars through the FULL live pipeline (rules-only event read to keep cost at zero,
     every gate, sizing, simulated fills at the next bar's open + 0.1% slippage, brackets, trailing stop, horizons,
     time-stops, learning) into the separate replay schema, with data_source = "SIMULATION". New tab "Simulation lab"
     (clearly labelled "Simulation — not real trades, not the graded account"): trade list with reasons and links,
     equity vs S&P 500, completed trades, max position %, min cash %, longest hold, source trust before → after.
     Never mixed into live views, weekly history, readiness or reports. Report the summary in DECISIONS.md.

P1-4 CI. .github/workflows/ci.yml on push and pull request: install, lint, typecheck, vitest, next build. Badge in README.

P1-5 Self-test additions: R-01b, R-U8, R-16, R-X9, R-X3b, R-17, the "trade more" preset, the learning examples, and the
     audit-chain check. All visible and passing on /selftest.

P1-6 Docs: README sections "How trust works", "Holding horizons", "Sector limits", "Audit chain", "Simulation lab";
     update the Components Map and VIVA.md Q bank (why broker-side trailing stops, why horizons come from data, why
     the bear can block but the bull can't force a trade, why losses weigh 1.25×).

## 4. Report back
For each item P0-1…P1-6: done / partly / not done with evidence (URL or test name). Simulation lab summary
(completed trades, P&L vs S&P 500, max position %, min cash %, longest hold, trust changes). Confirm the PILOT account
still has 0 orders / 0 positions and everything was live before 17 Dec 6:00 pm IST. Anything unfinished at the top.

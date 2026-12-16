# First-hour review — 16 Dec 2026 (US open 8:00 pm IST; refreshed 8:55 pm IST)

Read-only review of both books after tonight's open. Generated with `npx tsx scripts/first-hour-review.ts`
(database reads plus HTTP GETs of each trade's reason page and news link). PILOT is the graded book from tonight
(16–18 Dec, aligned to the brief's test window); PRACTICE ends tonight.

## What went wrong at the open, and the fix (both logged in DECISIONS.md)

1. **No entries at 9:30–9:35 ET, and the candidates were then lost.** The first tick after the open ran at
   9:30:57 ET, before the 9:35 entry window, and stamped all 10 candidates in both books "blocked R-09 (outside
   entry window)". A stamped candidate was never looked at again. Spotted at 20:03 IST; R-09 stamps cleared at
   20:04; code fixed and deployed at 20:05 (the entry window is checked before any candidate is read; blocks that can
   clear on their own are retried each tick). PILOT entered 5 trades at 9:35:43 ET.
2. **PRACTICE could not trade what PILOT had traded.** A signal's shared label became "traded" after PILOT's entry,
   and the entry query only read "candidate". Fixed and deployed at 20:07 (each book decides from its own result);
   PRACTICE entered the same 5 signals at 20:07 IST.

3. **A closed trade recorded P&L $0.** P-T002 QBTS (PILOT's first completed trade) hit its broker stop at $8.61
   (entry $9.05); the % and exit price were right but pnl_usd was $0, because the fills list was emptied by an
   in-place sort before P&L was summed. Fixed and deployed at 20:55; P-T002 corrected from Alpaca's fills to −$193.16.

No risk rule changed. Every entry still passed every gate (score bar, R-SC re-check, chasing, link check, earnings,
halts, sector limits, cash floor, position cap, written reason).

## PILOT trades placed since 16 Dec, 20:00 IST (5)

| Trade | Ticker | Score · band | Horizon | Entry | Stop | Target | Sell by | Debate | Status | Reason page | News link |
|---|---|---|---|---|---|---|---|---|---|---|---|
| P-T001 | IRDM | 66.7 · half | MULTI_DAY | $48.86 × 81 (3.98%) 16 Dec, 20:06 IST | $46.97 | $52.64 | 19 Dec, 02:15 IST | not run | open | 200 | 200 |
| P-T002 | QBTS | 63.8 · half | MULTI_DAY | $9.05 × 439 (3.99%) 16 Dec, 20:06 IST | $8.60 | $9.96 | 19 Dec, 02:15 IST | ran: no verified red flag | closed (R-X1) | 200 | 200 |
| P-T003 | KRYS | 62.7 · half | INTRADAY | $362.00 × 11 (3.99%) 16 Dec, 20:07 IST | $345.23 | $395.53 | 17 Dec, 02:15 IST | ran: no verified red flag | open | 200 | 200 |
| P-T004 | HRMY | 62.7 · half | INTRADAY | $35.85 × 111 (3.99%) 16 Dec, 20:07 IST | $34.26 | $39.03 | 17 Dec, 02:15 IST | failed: bear call failed — no downgrade | open | 200 | 200 |
| P-T005 | GRAL | 61.2 · half | MULTI_DAY | limit $91.38 (pending) 16 Dec, 20:05 IST | $86.81 | $100.52 | 19 Dec, 02:15 IST | not run | entry_cancelled | 200 | 200 |

## PRACTICE trades placed since 16 Dec, 20:00 IST (5)

| Trade | Ticker | Score · band | Horizon | Entry | Stop | Target | Sell by | Debate | Status | Reason page | News link |
|---|---|---|---|---|---|---|---|---|---|---|---|
| X-T001 | IRDM | 66.7 · half | MULTI_DAY | $48.83 × 81 (3.97%) 16 Dec, 20:07 IST | $46.93 | $52.62 | 17 Dec, 02:15 IST | not run | open | 200 | 200 |
| X-T002 | QBTS | 63.8 · half | MULTI_DAY | $8.96 × 444 (4.00%) 16 Dec, 20:07 IST | $8.51 | $9.86 | 17 Dec, 02:15 IST | ran: no verified red flag | open | 200 | 200 |
| X-T003 | KRYS | 62.7 · half | INTRADAY | $362.00 × 11 (3.99%) 16 Dec, 20:07 IST | $345.23 | $395.53 | 17 Dec, 02:15 IST | ran: no verified red flag | open | 200 | 200 |
| X-T004 | HRMY | 62.7 · half | INTRADAY | limit $35.69 (pending) 16 Dec, 20:07 IST | $34.10 | $38.88 | 17 Dec, 02:15 IST | failed: bear call failed — no downgrade | entry_cancelled | 200 | 200 |
| X-T005 | GRAL | 61.2 · half | MULTI_DAY | limit $91.38 (pending) 16 Dec, 20:07 IST | $86.81 | $100.52 | 17 Dec, 02:15 IST | not run | entry_cancelled | 200 | 200 |


## Top 10 near-misses since 16 Dec, 20:00 IST

| Ticker | Score | Stopped by | Detail |
|---|---|---|---|
| UNH | 55.4 | SCORE | score 55.4 < 60; needed 4.58 more points — biggest gap: corroboration (a second independent source adds 2.5–10) |
| VLTO | 54.0 | SCORE | score 54.0 < 60; needed 6.01 more points — biggest gap: event strength |
| LDOS | 52.6 | SCORE | score 52.6 < 60; needed 7.43 more points — biggest gap: event strength |
| MU | 52.2 | SCORE | score 52.2 < 60; needed 7.79 more points — biggest gap: event strength |
| JBL | 51.2 | SCORE | score 51.2 < 60; needed 8.8 more points — biggest gap: market confirmation |
| RCL | 50.5 | SCORE | score 50.5 < 60; needed 9.47 more points — biggest gap: event strength |
| KEY | 49.8 | SCORE | score 49.8 < 60; needed 10.23 more points — biggest gap: event strength |
| JBL | 48.9 | SCORE | score 48.9 < 60; needed 11.09 more points — biggest gap: market confirmation |
| RCL | 48.9 | SCORE | score 48.9 < 60; needed 11.12 more points — biggest gap: event strength |
| XE | 48.4 | SCORE | score 48.4 < 60; needed 11.59 more points — biggest gap: event strength |

## Errors, failed orders, missed ticks, reconciliation

- Ticks since 16 Dec, 20:00 IST: 55; not ok: 0
- Gaps over 2.5 min between ticks: none
- Step errors: none
- Failed / rejected / expired orders (both books): none
- Reconciliation: PILOT no orphan positions · PRACTICE no orphan positions

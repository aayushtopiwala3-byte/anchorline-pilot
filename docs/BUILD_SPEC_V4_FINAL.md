# Anchorline Pilot — BUILD_SPEC_V4 FINAL (completion, hardening, freeze)

## 0. How to run this
Read the existing code, PLAN.md, REQUIREMENTS.md, DECISIONS.md, docs/BUILD_SPEC_V2_P1.md and docs/BUILD_SPEC_V3.md
first. Do NOT rebuild. Save this file as docs/BUILD_SPEC_V4_FINAL.md. Work strictly in the three phases below and
respect their time windows (all IST). After each item: run tests, deploy (only inside a deploy window), verify on
production, one-line status. Never touch the PILOT Alpaca account before 17 Dec 8:00 pm IST, and never place a test
order on it at any time. Do not change: position limit, cash floor, max hold rule, book dates, the paper guard,
broker-side brackets, the UI layout. Write everything in this codebase's own style; never copy code from elsewhere.

Deploy windows: today until 7:30 pm · NO deploys 7:30 pm–2:30 am (US session) · 17 Dec 2:30 am–6:00 pm ·
FREEZE from 17 Dec 6:00 pm (fixes for real breakages only, each logged in DECISIONS.md with time and reason).

## Phase A — today, until 7:15 pm (nothing here may change trading behaviour)

A-1 Completion audit (read-only first). Produce COMPLETION_AUDIT.md: a table of every item below with status
    done / partly / missing, the evidence (URL, file, test name) and, for partly/missing, the gap in one line.
    Then fix every "missing" or "partly" item that does NOT touch trading logic (UI, docs, reports, exports) now;
    list trading-logic gaps for Phase B.
    Items: two books + isolation + "Pilot account clean"; Overview hero/compliance/open positions/readiness chip;
    day/night toggle (no flash, persisted); ⌘K command palette; book switcher; week selector; Weekly history with
    Week 0 · Practice and Week 1 · Pilot, ▲/▼ deltas, CSV; Trades (search/filter/sort/CSV) + Why panel per trade;
    Near-misses; Sources (two tables, publisher rows, how trust works, considered-not-used); Conditions (live +
    rehearsal archive); Inbox (privacy classes, rehearsal toggle); Costs (USD + ₹ with FX source, per trade, Ask cost,
    ROI line); Calibration (90-day replay, score bands, last-24 h panel); Health (all checks, AI failures by reason,
    report status); Brief; /owner (readiness, Anand mode, weekly bars); /family/F-07 (letter, live ₹, statement PDF,
    wrong token → friendly page); Ask Anchorline (read-only tools, refuses rule changes, rate limit, cost cap,
    quick actions); daily report per book + final wrap email after the book's last close; acknowledgement emails;
    stale-data banner + report first line; /why with Nine checks; /selftest; README sections; QUESTIONS.md;
    scripts/grader-rehearsal.ts; mobile layout; both themes pass AA contrast; footer shows model id, sender address,
    PAPER badge and "Not investment advice" on every page.

A-2 CI. .github/workflows/ci.yml on push and pull request: install, lint, typecheck, vitest, next build. README badge.
    (No deploy impact.)

A-3 Simulation lab (separate schema only; never touches live tables, views, readiness or reports).
    As docs/BUILD_SPEC_V3.md P1-3: scripts/simulate.ts replays the last 5 US trading days through the full pipeline
    (rules-only event read, every gate, sizing, simulated fills at next bar open + 0.1% slippage, brackets, trailing
    stop, horizons, time-stops, learning) with data_source "SIMULATION". Tab "Simulation lab", clearly labelled
    "Simulation — not real trades, not the graded account". Run it once and put the summary in DECISIONS.md.

A-4 Docs and viva. Update README ("How trust works", "Holding horizons", "Sector limits", "Score out of what's
    available", "Privacy filter", "Simulation lab", "Books and weeks"), regenerate the Components Map from the
    actual code (Mermaid in README + PNG in docs/), and update VIVA.md: 6-box spoken version, demo path under
    2 minutes, and the Q bank answered from the real code (include: why the zero-trade night happened and what the
    score report showed; why calibration lowered takeover/contract weights; why scores are rescaled out of 92; why
    stops sit at the broker; why trust is judged vs the market; why a single loss doesn't ban a source; why losses
    weigh 1.25×; why the email filter exists; what we deliberately didn't build).

A-5 At 7:15 pm: confirm the PRACTICE daily report sent; post its subject and status. Then stop deploying.

## Phase B — 17 Dec, 2:30 am to 2:00 pm (trading-logic items; each behind a feature flag, default ON only once verified)

B-1 Night review first (2:30–4:00 am, read-only): list every PRACTICE trade from the 16 Dec session with score,
    horizon, entry, exit, exit rule, P&L vs S&P 500, and whether its reason page and news link open (HTTP 200).
    List every near-miss in the top 10 and what stopped it. List any errors, missed ticks, failed orders, or
    reconciliation flags. Write NIGHT_REVIEW_16DEC.md. Fix any real breakage found before doing B-2 onward.

B-2 Bull/Bear debate (docs/BUILD_SPEC_V3.md P1-1) with one change to protect good trades: a bear red flag with a
    verified quote downgrades full → half for any flag, but blocks a trade outright (half → no trade) ONLY for
    dilution_or_offering or guidance_contradiction. Show both cards in the Why panel, labelled AI. Flag: debate_enabled.

B-3 Tamper-evident audit chain (docs/BUILD_SPEC_V3.md P1-2). Back-fill hashes for existing rows in id order, then
    chain new rows. Health shows "Audit chain verified ✓ (N entries)". Flag-free (it doesn't affect trading), but if
    the chain write ever throws, log and continue — it must never block a trade or exit.

B-4 Insider-buying feed (SEC Form 4) and attention feed (Wikipedia pageviews), as specified in the V1 build prompt
    §4.1 items 9 and 12 and §5.4. Each behind its own flag (insider_feed_enabled, attention_feed_enabled). When a flag
    is ON and its feed is healthy, that component counts normally and the score's available maximum rises
    accordingly (P0-5 rescaling already handles this); when the feed is stale or off, it drops out of the maximum.
    Verify each on the PRACTICE book's scoring of the last 24 h (replay) before turning it on. If either isn't
    verified by 1:00 pm, leave it OFF and say so on Sources ("deferred — feed off; scores rescaled").

B-5 Self-test additions: R-01b, R-U8, R-16, R-X9, R-X3b, R-17, P-MORE, learning examples, audit chain, debate
    downgrade rules, insider/attention on/off rescaling. All passing on /selftest.

B-6 Grader rehearsal re-run on production against the PRACTICE book only (scripts/grader-rehearsal.ts, all 12
    emails + the "trade more" preset email). Everything must behave as expected; then archive the rehearsal config
    versions (the archive mechanism already exists) and confirm the live config is back to the last real version.

B-7 Readiness of the PILOT book for 8:00 pm: Health shows PILOT phase "starts today 8:00 pm IST", account clean,
    margin×1 / no shorting verified, PA prefix verified, books on different accounts, scheduler fresh, all
    trade-reason sources healthy, AI failures < 5% last hour, audit chain verified.

## Phase C — 17 Dec, 2:00 pm to 6:00 pm (verify, clean, freeze)

C-1 Full black-box check on production, logged-out, desktop and mobile, light and dark: /, every dashboard page,
    a trade's Why page (from PRACTICE), /owner, /family/F-07?k=…, /brief, /selftest, /why. No console errors, no
    empty sections without a reason, every number consistent across Overview, Weekly history, /owner, /family,
    reports and Ask Anchorline (run the consistency test against production data).
C-2 Clean graded views: nothing from rehearsals, simulations or replays appears outside their labelled
    archive/lab tabs. No test orders on PILOT. Practice items always labelled "Practice".
C-3 RUNBOOK.md for me for the pilot week (17–23 Dec): what to check each morning (overnight trades, links open,
    daily report arrived, Health green, Inbox for Karthik's emails and the ack sent), what counts as a real breakage,
    how to hot-fix safely during the freeze, and the exact commands to pause entries via an authorised-style
    process if something goes badly wrong (document only — never act without me).
C-4 Freeze: tag the release `v1.0-pilot` in git, put the commit hash and freeze time in README, update
    COMPLETION_AUDIT.md to final, and stop all non-fix deploys from 6:00 pm.

## Report back (after each phase)
Per item: done / partly / not done, with evidence. After Phase A: the completion audit summary and the simulation
summary (completed trades, P&L vs S&P 500, max position %, min cash %, longest hold, trust changes). After Phase B:
the night review in five lines, which flags are ON, rehearsal result. After Phase C: release tag, commit hash, and
confirmation the PILOT account had 0 orders/positions until 8:00 pm 17 Dec. Anything unfinished at the top.

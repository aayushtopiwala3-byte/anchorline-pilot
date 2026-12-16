# Build Spec V2 — P0-5 and P1 (received 16 Dec 2026)

Thanks — accepted: your calibration formula adaptation (0.6 per percentage point, 0.2 start, 0.1–1.0 limits) and
keeping thresholds at 60/70. Save this whole message into the repo as docs/BUILD_SPEC_V2_P1.md so you have it later.

One more P0 before P1 (must be live before 7:30 pm IST):
P0-5 Score out of what's available. Insider buying (5 pts) and the attention spike (3 pts) are always 0 because those
feeds are deferred, so the real maximum is 92, not 100. While a component's data source is disabled, compute
score = raw / max_available × 100 and show in the Why panel "scored out of 92 (insider and attention feeds off),
rescaled". When a feed is switched on, it counts normally. Add a test (raw 55.2 of 92 → 60.0). Re-run the v2 replay of
the last 24 h and tell me how many would trade now.

Then do P1-1 … P1-7 exactly as below, deploying and verifying each:

P1-1 Sources page: fix "Items seen" (count news_items per source; last item time). Split into two tables:
     "Trade-reason sources" (sec_8k, benzinga, wires, fda, finnhub news — with trust, status, W/L) and "Context
     feeds" (FRED, FX, halts, Fed, Finnhub earnings — health only, no trust). Show auto-created publisher/author rows
     under each channel (e.g. Benzinga authors, issuers on wires) with their trust, so source-level learning is visible.
P1-2 GlobeNewswire and Finnhub company news: either make them poll (Finnhub: watchlist = today's top 30 scored
     tickers + held tickers) or mark them "dropped: <reason>" in Health, Sources and "Considered, not used".
P1-3 AI failures: record the failure reason per call (schema invalid / timeout / quota / other); show counts by
     reason on Health; if > 5% in the last hour, show an amber banner. Fix the top cause.
P1-4 Readiness: "Beat the S&P 500" requires ≥ 1 completed trade; otherwise shows "— (no trades yet)".
P1-5 Text bugs: close the parenthesis in the conditions badge; remove the duplicated "Pause"; sort config versions
     by version number; Health label "github (backup — GitHub may delay scheduled runs)".
P1-6 Self-test: add G-11 (halt), G-12 (earnings gate), G-14 (second opinion), G-18 (book isolation), E-01, E-07,
     E-08, E-12 (date), A-02 (Ask refuses rule change). All must pass on /selftest.
P1-7 Daily report check: confirm the PRACTICE daily report is due at 7:15 pm IST today and sends to
     PRACTICE_REPORT_TO from the system mailbox; after it sends, show its subject and status on Health.

Do not change: risk limits, position caps, cash floor, hold rule, book dates, the paper guard, account-config
enforcement, the PILOT account, the UI layout. No new features beyond this list.

Section 5 — Report back:
For each item (P0-5, P1-1 … P1-7): done / partly / not done, with the evidence (URL or test name). How many of
yesterday's signals would trade after P0-5 (replay). Confirmation that the PILOT account still has 0 orders /
0 positions. Anything you could not finish, at the top.

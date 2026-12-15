# Plan

| Phase | What | Status |
|---|---|---|
| 1 | Scaffold (Next.js 16, Tailwind 4, Drizzle, Neon), env check, schema pushed | done |
| 2 | Sources: SEC 8-K, Alpaca News, Business Wire, PR Newswire, FDA, Fed, halts, Finnhub, FRED, FX | done |
| 3 | Rules: cluster, universe, read (AI + rules fallback), score, gates, sizing, bracket orders, exits | done |
| 4 | Learning (Beta trust, shadows), calibration script, Anand-mode shadow | done |
| 5 | Email: IMAP poll, classifier, condition versions, acks, answers; daily report; alerts; family letter | done |
| 6 | Dashboard (InsightOS): Overview, Trades, trade Why page, Weeks, Sources, Conditions, Inbox, Costs, Calibration, Health, Brief, Owner, Family + PDF, Why, Self-test, Admin | done |
| 7 | Tests: golden set (rules), email set (regex path), /selftest | done |
| 8 | Keys in, local tick against PRACTICE, integration check (account config, calendar, client_order_id) | waiting for Alpaca + Gmail keys |
| 9 | GitHub + Vercel deploy, env vars, cron-job.org, GitHub Actions secrets | next |
| 10 | Calibration run, grader rehearsal on PRACTICE, restore v1, freeze by 16 Dec 11:00 pm IST | after deploy |

Timeline: PRACTICE trades from the 15 Dec US open (8:00 pm IST) once keys are in and the scheduler runs; PILOT from
17 Dec. Freeze at 16 Dec 11:00 pm IST — only real breakage fixes after that, each logged in DECISIONS.md.

# Viva notes

## The 90-second version (six boxes)

1. **Trigger.** A tick every minute from cron-job.org, with GitHub Actions every 5 minutes as backup, plus every inbound
   email. *Why not Vercel Cron?* Hobby cron is daily at best; we need minutes. *If it fails:* the other scheduler keeps
   going; /health turns red after 10 quiet minutes in market hours; stops and targets are held at the broker anyway.
2. **Collect.** SEC 8-K filings, issuer wires, Benzinga, FDA, Fed; plus prices, halts, earnings, VIX, FX. Everything is
   stored before processing with a status. *Why these:* free, legal, linkable, fast. *If one fails:* it is marked stale
   on /health and the rest continue; missing context degrades its own feature visibly.
3. **Rules decide.** Cluster duplicates, filter the universe, score 0–100, 15 risk gates, size, bracket order. All
   deterministic, all unit-tested, rule IDs shown on every trade. *Why rules:* auditable, repeatable, same input → same
   decision. *If a rule input is missing:* the gate fails closed (no trade).
4. **AI reads and explains.** Gemini reads each event into strict JSON with a verbatim quote that we verify, interprets
   Karthik's emails, answers Ask Anchorline from read-only tools, and smooths the wording of reasons and letters with
   every number post-checked. *Why AI here:* language is the hard part; risk is not delegated. *If it fails:* one retry,
   then a labelled rules-only read; cost ceilings switch it off cleanly.
5. **Act and deliver.** Orders in the right paper account (`ANC-P-T###-ENTRY`), daily email before the open, acks within
   10 minutes, dashboard for Karthik / family / Mr Anand, PDF statement. *If email fails:* retried, shown as failed on
   /health; idempotent keys prevent duplicates.
6. **Learn.** Each closed trade is compared with the S&P 500 (or its sector ETF) over the identical window; the source's
   Beta trust moves; three wrong in a row → red-flag (corroborate only, shadow-tracked). *What it can't learn:* more risk.

## Likely questions

- **How do you know a trade's link works?** R-12 fetches it (HEAD then GET, 5 s, redirects followed) before the order;
  the status is stored on the trade.
- **What stops the system breaking the 10% rule?** Entry cap 9%; trim at 9.8% back to 9%; Alpaca margin ×1 and
  no-shorting enforced and re-verified every tick; cash floor 10% including open buy orders.
- **What if Karthik's email is vague?** Conservative reading applied immediately (half sizes, higher bar) and a reply
  asking him to confirm the exact change.
- **What if someone spoofs Karthik?** Exact address + SPF/DKIM check; spoofs are logged with no reply and listed in the report.
- **Why two books?** PRACTICE proves the system on its own account from 15 Dec without touching the graded account.
- **How much does it cost?** Measured per AI call on /costs (cents per day at current volume); infra $0.
- **Is it ready for real money?** /owner shows the rule-based verdict (≥ 20 trades, 0 breaches, links 100%, beat
  S&P 500, drawdown < limit, reconciled, no missed ticks). Going live is the committee's decision.

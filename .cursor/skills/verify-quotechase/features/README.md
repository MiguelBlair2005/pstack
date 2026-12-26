# QuoteChase verification feature map

One file per user facing feature. Each file says what the feature is, how to reach it, how to drive it with the harness in `../SKILL.md`, and what observable end state proves it works.

- [Setup and login](setup-and-login.md). One WorkOS sign-in entry creates the owner row on first sign-in.
- [Add and import quotes](add-and-import-quotes.md). Form entry and CSV import onto the dashboard.
- [Dashboard](dashboard.md). Total dollars in open quotes, sorted list, sent steps per quote.
- [Chase sends](chase-sends.md). Day 2, 7, and 14 emails from the daily Convex cron, expiry after day 14.
- [Accept link](accept-link.md). The public link a customer taps. Marks the quote won and stops the sequence.
- [Quote detail and settings](quote-detail-and-settings.md). Accept link display and regeneration, won and lost marks, Resend settings.

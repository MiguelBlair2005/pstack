# Chase sends

## Sub-features

- Three chase emails per quote, due at quoted_on plus 2, 7, and 14 days. Friendly, then firm, then final. Wording templates live in `apps/quotechase/src/lib/email.ts`.
- Stepwise sending. A later step never sends before the earlier step is recorded in the sends table.
- Expiry. After the day 14 send is recorded and the date passes quoted_on plus 14, the next cron pass marks the quote expired.
- Owner won notice. When a customer accepts, the owner gets an email through their own Resend key.

## How to get to it (user POV)

The owner never presses a button. The daily cron at 14:00 UTC does the work. The dashboard shows sent steps per quote. The quote detail page shows the full send log with Resend ids.

## Driving it with the harness

- Trigger the real Convex cron action with `bunx convex run cron:runDueChases`. The deployed cron also calls it daily at 14:07 UTC.
- Run with `QUOTECHASE_DRY_RUN=1`. Each send logs `[dry-run] resend=dryrun_...` plus the full payload, and records a sends row with a `dryrun_` id.
- Read back results three ways: the `QUOTECHASE_CRON_RESULT` line in the proof transcript, the sends table with `bunx convex run sends:listAll`, and the dashboard sent steps column.
- Backdate quotes through the add form quote date field. A quote dated 8 days ago gets steps 2 and 7 in one run. A quote dated 15 days ago gets 2, 7, and 14, then expires on the next pass.

## Gotchas

- Backdated imports receive every due step in one run. That is by design, steps sent in ascending order inside the run.
- A quote that is not open is never sent to. Cron rechecks status before each send.
- Real sends need the owner's Resend API key, from name, and from email in settings, plus a verified domain on that Resend account. Verification runs stay in dry run mode. Never point a verification run at a real key.
- Resend Free allows 100 emails per day and 3,000 per month per owner account. Volumes near those caps are not a verification concern. They are a product concern.

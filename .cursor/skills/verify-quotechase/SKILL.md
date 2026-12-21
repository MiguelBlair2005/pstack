---
name: verify-quotechase
description: Verify QuoteChase (apps/quotechase) end to end. Launch the Worker locally against the Convex dev deployment, drive setup, login, quote add and CSV import, chase sends in dry run mode, and the public accept link. Use this whenever a change to apps/quotechase needs proof on the real app.
---

# Verify QuoteChase

QuoteChase is a SvelteKit app on Cloudflare Workers with owners, quotes and sends in a Convex deployment. The owner adds quotes. A daily Convex cron sends day 2, 7, and 14 chase emails through the owner's own Resend key. A public accept link marks the quote won and stops the sequence.

Everything needed is in `scripts/proof.sh` next to this file. Run it. Do not re-derive the commands.

## Launch

From the repo root:

```bash
bash .cursor/skills/verify-quotechase/scripts/proof.sh
```

The script does all of this itself. Launch means: build the app (`bun run build` in `apps/quotechase`), run `bunx convex dev --once` to deploy functions, start `wrangler dev --local --port 8787` with `PUBLIC_CONVEX_URL` from `.env.local` and the WorkOS variables, then wait until `GET /setup` answers 200.

The Convex deployment needs `QUOTECHASE_DRY_RUN=1`, `QUOTECHASE_BASE_URL=http://localhost:8787`, `QUOTECHASE_TOKEN_SECRET` and `WORKOS_CLIENT_ID` set (`bunx convex env set`). The script asserts the ones the app needs to boot; set the rest once per deployment.

Ready means usable. The setup page rendering is not enough. The script proves usability by completing setup, which writes the owner row and a session cookie. A run that cannot finish setup is not ready.

The app has no seed owner. An empty local database redirects `/` to `/login`. That is the correct first state.

## Doctor

One read-only check, run before driving and whenever anything looks off:

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8787/login
```

200 means this instance is worth driving. Anything else means the instance is not ours, is down, or already has an owner. Stop and check the port before continuing.

## Drive

HTTP form posts only. No browser needed. Every form field name below is real, from `apps/quotechase/src/routes`. Every POST needs an `Origin: http://localhost:8787` header. SvelteKit rejects cross-site form posts with 403 when Origin is missing. Live proof run, 2026-12-16: a post without it returned 403, with it returned 200. The confirm post also needs a form body. An empty body returns 415.

1. Auth. Sign in runs through WorkOS AuthKit. `GET /login` shows a `Sign in with WorkOS` button. `POST /login` (or `POST /setup` for sign up) returns a 302 to `https://api.workos.com/user_management/authorize?...&redirect_uri=http%3A%2F%2Flocalhost%3A8787%2Fcallback`. The callback `GET /callback` seals a `wos-session` cookie and redirects to `/`. The local callback must be registered in the WorkOS dashboard, otherwise WorkOS answers `Invalid Redirect URI` and nothing downstream can run. With a real session cookie, export `QC_WOS_SESSION='wos-session=<value>'` and the proof script runs the remaining sections.
2. Add quote. `POST /?/create` with `name`, `email`, `amount`, `job`, `quoted_on` (YYYY-MM-DD). Expect a 303 to `/quotes/<id>`. The quote detail page shows the accept link and the send log.
3. CSV import. `POST /?/import` multipart with field `csv`. Header row required. Columns `name, email, amount, job, date`. Expect `Imported N quotes.` plus per row errors for bad rows.
4. Chase sends. `bunx convex run cron:runDueChases` runs the real Convex cron action. In dry run mode each send logs `[dry-run] resend=dryrun_...` with the full payload and the deployment logs one `QUOTECHASE_CRON_RESULT` line. Inspect sends rows with `bunx convex run sends:listAll`.
5. Accept. Open the accept link from the quote detail page in a second cookie jar. `GET /accept/<token>` shows `Accept this quote?`. `POST /accept/<token>?/confirm` marks the quote won and schedules the won notice. Run the Convex cron again. The won quote gains no new sends.
6. Dashboard. `GET /` shows `Total dollars in open quotes: $X (N cents)`. This counts open quotes only.

Stable handles: form field names, the quoted page headings (`Accept this quote?`, `Quote accepted`, `This quote is closed`), and the totals line. Do not drive by screen text positions.

## Signed-in session

The signed-in sections need a real WorkOS session cookie, which is httpOnly, so page JavaScript cannot read it. Sign in once in the preview browser, then pass the cookie:

```bash
QC_WOS_SESSION="wos-session=<value>" bash .cursor/skills/verify-quotechase/scripts/proof.sh
```

To get `<value>`, read the preview browser's cookie store (Chromium sqlite, plaintext value on this machine):

```bash
PART=$(ls -d ~/.config/t3code-v2/Partitions/t3code-preview-*/ | head -1)
sqlite3 "$PART/Cookies" "SELECT value FROM cookies WHERE host_key='localhost' AND name='wos-session';"
```

No `sqlite3` binary? The same query runs in Python's `sqlite3` module. Refresh by signing in again in the preview browser and re-reading the value. Sessions expire on the WorkOS side, so a stale value shows up as a 303 on `GET /` in section 5.

## Evidence

The script writes everything under `/tmp/opencode/verify-quotechase/`:

- `proof-output.txt`. The full numbered transcript: status codes, quote rows, sends after each cron run, statuses, dashboard total.
- `worker.log`. The wrangler dev server log, including every `[dry-run]` payload and `QUOTECHASE_CRON_RESULT` line.
- Screenshots: none. This app's proof standard is the transcript plus the worker log, because the behavior under test is email sends, status transitions, and database rows. A screenshot proves none of those.

Proof standards for any run driven by a human instead of the script:

- Exercise the real user path. Form posts and the scheduled endpoint. Never insert owners, quotes, or sends rows directly to set up a proof.
- Capture the action and the resulting state. Status code after the post, then the database rows or dashboard total after it.
- Verify side effects. Sends rows in the database, the dry run payloads in the worker log, and the won notice. The visible page alone is not proof.
- Dry run mode is the safe path. `QUOTECHASE_DRY_RUN=1` skips the Resend call and logs the payload instead. Verified live on 2026-12-16: with the flag set, sends carried `dryrun_` ids and no network call left the machine. Real sends need an owner Resend key and a verified domain. Never point a verification run at a real key.

## Cleanup

The script owns one wrangler process and kills it by PID on exit, including on failure. Convex state lives in the dev deployment, not on disk. Evidence under `/tmp/opencode/verify-quotechase/` survives cleanup by design.

Never kill by process name. If a stray instance holds port 8787, check `ss -tlnp` for the owning PID, confirm it is a wrangler dev from this app, then kill that PID only.

## Isolation

Two instances can run side by side. Each wrangler dev owns its port. Use a different `--port` per instance and a different `QUOTECHASE_BASE_URL` on the Convex deployment matching that port. Do not point two instances at the same port.

## Gotchas

- WORKOS_CALLBACK_UNREGISTERED. WorkOS only redirects to registered URIs. `http://localhost:8787/callback` must be added in the WorkOS dashboard (Authentication > Redirects) or sign-in ends on `Invalid Redirect URI` and every signed-in section is blocked. Production keeps `https://quotechase.com/callback`.
- `QUOTECHASE_TOKEN_SECRET` must be set on the Convex deployment or accept links and quote creation throw. `QUOTECHASE_DRY_RUN=1` keeps sends off Resend.
- `PUBLIC_CONVEX_URL` comes from `.env.local`. The Worker gets it as a `--var` in the script.
- Convex holds owners, quotes and sends. Use `bunx convex run sends:listAll` and the quote detail page instead of a local database shell.
- Backdated quotes get multiple steps in one cron run, sent in ascending order, each recorded before the next. Day 7 never sends before day 2 is recorded. Expiry to `expired` happens on a later pass after the day 14 send is recorded.
- Replies land in the owner's inbox. The app stops a sequence on accept or on a manual won mark, not on a seen reply. Do not write a proof that expects reply detection.
- `/checkout` is owner-only and covered by the harness as "no session redirects to /login". Signed-in checkout is manual, because it opens the Polar sandbox checkout page.
- The action names for posts matter. Create is `?/create`, import is `?/import`, accept confirm is `?/confirm`. Posting to the bare path runs a different action or fails.

## Feature map

Maintained journeys live in `features/`. See `features/README.md` for the index.

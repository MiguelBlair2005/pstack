---
name: verify-quotechase
description: Verify QuoteChase (apps/quotechase) end to end. Launch the SvelteKit dev server locally against the Convex dev deployment, drive login, quote add and CSV import, chase sends in dry run mode, and the public accept link. Use this whenever a change to apps/quotechase needs proof on the real app.
---

# Verify QuoteChase

QuoteChase is a SvelteKit app deployed on Vercel with owners, quotes and sends in a Convex deployment. One sign-in entry point uses WorkOS AuthKit. The owner adds quotes. A daily Convex cron sends day 2, 7, and 14 chase emails through the owner's own Resend key. A public accept link marks the quote won and stops the sequence.

Everything needed is in `scripts/proof.sh` next to this file. Run it. Do not re-derive the commands.

## Launch

From the repo root:

```bash
bash .cursor/skills/verify-quotechase/scripts/proof.sh
```

The script does all of this itself. Launch means: build the app (`bun run build` in `apps/quotechase`), run `bun test` and `bun run verify:lifecycle`, run `bunx convex dev --once` to deploy functions, start `bun run dev -- --port 8787` with environment variables from `apps/quotechase/.env.local`, then wait until `GET /login` answers 200.

The Convex deployment needs `QUOTECHASE_DRY_RUN=1`, `QUOTECHASE_BASE_URL`, `QUOTECHASE_TOKEN_SECRET`, `POLAR_WEBHOOK_SECRET` and `WORKOS_CLIENT_ID` set (`bunx convex env set`). The script asserts the variables the app needs to boot; set the rest once per deployment. In production `QUOTECHASE_BASE_URL` must match the Vercel side. The preflight section below flags a mismatch instead of guessing which side is right.

Ready means usable. `GET /login` 200 proves the dev server is answering. Section 5 asserts the signed-in dashboard when `QC_WOS_SESSION` is supplied. Without that cookie, the script stops after the auth sections with exit code 2.

The app has no seed owner. With no session, `/` shows the public landing page and protected pages redirect to `/login`. That is the correct first state.

## Doctor

One read-only check, run before driving and whenever anything looks off:

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://localhost:8787/login
```

200 means this instance is worth driving. Anything else means the instance is down or not ours. Stop and check the port before continuing.

## Preflight

Go-live env check, by variable name only. It never prints a value:

```bash
cd apps/quotechase && bun run verify:preflight
```

The Vercel side comes from `process.env` overlaying `.env.local`. The Convex side comes from `bunx convex env list --include-values`, parsed in memory only. Extra args after `--` pass through to that command, for example `bun run verify:preflight -- --prod`. Exit 0 means no errors. Warnings cover missing Sentry DSNs, `QUOTECHASE_DRY_RUN`, unknown or custom Polar modes. Errors cover missing required vars on either side, `POLAR_WEBHOOK_SECRET`, `WORKOS_CLIENT_ID`, or `QUOTECHASE_BASE_URL` mismatches, a `WORKOS_REDIRECT_URI` that is not a `/callback` URL on the base origin, and Polar mode conflicts. `proof.sh` runs it and asserts no known secret value appears in its output. A nonzero preflight exit does not fail the proof, because local dev env is not go-live env.

## Drive

HTTP form posts only. No browser needed. Every form field name below is real, from `apps/quotechase/src/routes`. Every POST needs an `Origin: http://localhost:8787` header. SvelteKit rejects cross-site form posts with 403 when Origin is missing. Live proof run, 2026-12-16: a post without it returned 403, with it returned 200. The confirm post also needs a form body. An empty body returns 415.

1. Auth. WorkOS AuthKit is the single sign-in entry. `GET /login` shows a `Sign in` button. `POST /login` returns a 302 to `https://api.workos.com/user_management/authorize?...&redirect_uri=http%3A%2F%2Flocalhost%3A8787%2Fcallback`. `GET /setup` redirects to `/login`. The callback `GET /callback` seals a `wos-session` cookie and redirects to `/`. The local callback must be registered in the WorkOS dashboard, otherwise WorkOS answers `Invalid Redirect URI` and nothing downstream can run. With a real session cookie, export `QC_WOS_SESSION='wos-session=<value>'` and the proof script runs the remaining sections.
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
sqlite3 "$PART/Cookies" "SELECT value FROM cookies WHERE host_key='localhost' AND name='wos-session' ORDER BY creation_utc DESC LIMIT 1;"
```

No `sqlite3` binary? The same query runs in Python's `sqlite3` module. Refresh by signing in again in the preview browser and re-reading the value. A stale session fails at section 5 with a clear error instead of cascading into quote creation.

## Evidence

The script writes everything under `/tmp/opencode/verify-quotechase/`:

- `proof-output.txt`. The full numbered transcript: status codes, quote rows, `[dry-run]` email payloads, `QUOTECHASE_CRON_RESULT` summaries, sends after each cron run, statuses, dashboard total.
- `server.log`. The SvelteKit dev server log, including Vite and Arcjet warnings.
- Screenshots: none. This app's proof standard is the transcript plus the dev server log, because the behavior under test is email sends, status transitions, and database rows. A screenshot proves none of those.

Proof standards for any run driven by a human instead of the script:

- Exercise the real user path. Form posts and the Convex cron action. Never insert owners, quotes, or sends rows directly to set up a proof.
- Capture the action and the resulting state. Status code after the post, then the database rows or dashboard total after it.
- Verify side effects. Sends rows in the database, the dry run payloads in the transcript, and the won notice. The visible page alone is not proof.
- Dry run mode is the safe path. `QUOTECHASE_DRY_RUN=1` skips the Resend call and logs the payload instead. Verified live on 2026-12-16: with the flag set, sends carried `dryrun_` ids and no network call left the machine. Real sends need an owner Resend key and a verified domain. Never point a verification run at a real key.

## Cleanup

The script owns one SvelteKit dev process and kills it by PID on exit, including on failure. Convex state lives in the dev deployment, not on disk. Evidence under `/tmp/opencode/verify-quotechase/` survives cleanup by design.

Never kill by process name. If a stray instance holds port 8787, check `ss -tlnp` for the owning PID, confirm it is this app's `vite dev`, then kill that PID only.

## Isolation

Two instances can run side by side. Each dev server owns its port. Use a different `QC_PORT` per instance and a different `QUOTECHASE_BASE_URL` on the Convex deployment matching that port. Do not point two instances at the same port.

## Gotchas

- WORKOS_CALLBACK_UNREGISTERED. WorkOS only redirects to registered URIs. `http://localhost:8787/callback` must be added in the WorkOS dashboard (Authentication > Redirects) or sign-in ends on `Invalid Redirect URI` and every signed-in section is blocked. Production keeps `https://quotechase.com/callback`.
- `QUOTECHASE_TOKEN_SECRET` must be set on the Convex deployment or accept links and quote creation throw. `QUOTECHASE_DRY_RUN=1` keeps sends off Resend.
- `PUBLIC_CONVEX_URL` and the WorkOS variables come from `apps/quotechase/.env.local`. Vite loads that file for `bun run dev`.
- Convex holds owners, quotes and sends. Use `bunx convex run sends:listAll` and the quote detail page instead of a local database shell.
- Backdated quotes get multiple steps in one cron run, sent in ascending order, each recorded before the next. Day 7 never sends before day 2 is recorded. Expiry to `expired` happens on a later pass after the day 14 send is recorded.
- Replies land in the owner's inbox. The app stops a sequence on accept or on a manual won mark, not on a seen reply. Do not write a proof that expects reply detection.
- `/checkout` is owner-only and covered by the harness as "no session redirects to /login". Signed-in checkout is manual: Arcjet's live bot rule answers curl with 403, so probe it in the preview browser. The Polar API base is env-driven in `src/lib/polar.ts`: sandbox (`https://sandbox-api.polar.sh`) by default, live (`https://api.polar.sh`) when `POLAR_ENV=live` or `production`, or an explicit `POLAR_API_BASE_URL`. Expected sandbox probe: 303 to `https://sandbox.polar.sh/checkout/...`. Expected live probe with sandbox credentials: 502 `Polar checkout failed` and a `[polar] checkout failed (401)` line in the dev server log, because the live API rejects the sandbox token. Live checkout needs live `POLAR_ACCESS_TOKEN`, `POLAR_ORGANIZATION_ID`, and `POLAR_PRODUCT_SOLO_ID` values.
- The action names for posts matter. Create is `?/create`, import is `?/import`, accept confirm is `?/confirm`. Posting to the bare path runs a different action or fails.

## Feature map

Maintained journeys live in `features/`. See `features/README.md` for the index.

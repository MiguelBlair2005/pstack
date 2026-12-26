# Accept link

## Sub-features

- Public confirm page at `/accept/<token>`. Shows `Accept this quote?` with the job, amount, and quote date.
- Confirm post marks the quote won through the single DB transition and emails the owner a won notice.
- Closed state. A won, lost, expired, or unknown token shows `This quote is closed` and changes nothing.

## How to get to it (user POV)

The link arrives inside each chase email. The owner also sees the same link on the quote detail page and can regenerate it there. Regeneration invalidates the old link.

## Driving it with the harness

- Read the accept link off the quote detail page after adding the quote, or out of a dry run payload in the proof transcript.
- `GET /accept/<token>` with no session cookie. Expect `Accept this quote?`.
- `POST /accept/<token>?/confirm`. Expect `Quote accepted`, the quote status `won` in the database, a `[won-notice]` line in the transcript, and zero new sends for that quote on the next `bunx convex run cron:runDueChases`.
- Reopen the same link after confirming. Expect `This quote is closed`.

## Gotchas

- The token itself is never stored in plaintext. The database holds a salt and a sha256 hash, and the token is derived from `QUOTECHASE_TOKEN_SECRET` plus the salt. Rotate that secret and every outstanding link changes. Quote detail pages derive the current link fresh.
- Accept links in chase emails need `QUOTECHASE_BASE_URL` set on the Convex deployment, because the cron has no request origin. Set it to `http://localhost:8787` for local proof runs.
- A second confirm post is a no-op that reports closed. It must not send a second won notice.

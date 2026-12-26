# Setup and login

## Sub-features

- One sign-in entry at `/login`, backed by WorkOS AuthKit. WorkOS creates the account on first sign-in, then the app creates the owner row and seals a `wos-session` cookie.
- `/setup` redirects to `/login`. There is no separate sign-up flow or password login.
- Signed-out `/` shows the public landing page with a single `Sign in` action. `/settings` and `/checkout` redirect to `/login` without a sealed session.
- Logout at `/logout` clears the sealed cookie and redirects to `/login`.

## How to get to it (user POV)

Open the app with no session. You land on the public landing page. Click `Sign in`, then sign in with WorkOS AuthKit. WorkOS hosts the credential pages, then redirects back to `/callback`, which seals the session and sends you to the dashboard.

## Driving it with the harness

Form posts, exactly as the browser sends them.

- `POST /login` with no fields and `Accept: text/html`. Expect 302 to `https://api.workos.com/user_management/authorize` with `redirect_uri=http://localhost:8787/callback`.
- `GET /callback` after a real WorkOS redirect sets `wos-session` and redirects to `/`.
- `POST /logout` clears `wos-session` and returns 303 to `/login`.
- Signed-in sections need a real session. Export `QC_WOS_SESSION='wos-session=<value>'` for the proof script.

## Gotchas

- WORKOS_CALLBACK_UNREGISTERED. WorkOS rejects `http://localhost:8787/callback` until it is registered in the WorkOS dashboard (Authentication > Redirects). Production keeps `https://quotechase.com/callback`.
- The sealed cookie is httpOnly. Drive with a cookie jar, never by hand building a cookie header.
- `GET /` answers 200 both signed out and signed in. Section 5 of `proof.sh` checks for the dashboard total line so an expired cookie fails immediately.

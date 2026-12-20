# Setup and login

## Sub-features

- Sign up at `/setup`. Redirects to WorkOS AuthKit sign-up. The first sign-in creates the owner row (matched by email) and seals a `wos-session` cookie.
- Sign in at `/login`. Logout at `/logout` clears the sealed cookie.
- Guard behavior. `/` redirects to `/login` with no sealed session. The layout shows Login and Sign up links when signed out, and Dashboard, Settings, Logout plus the email when signed in.

## How to get to it (user POV)

Open the app with no session. You land on login. Click `Sign in with WorkOS` (or `Sign up` for a first account). WorkOS hosts the credential pages, then redirects back to `/callback`, which seals the session and sends you to the dashboard.

## Driving it with the harness

Form posts, exactly as the browser sends them.

- `POST /login` (or `POST /setup`) with no fields and `Accept: text/html`. Expect 302 to `https://api.workos.com/user_management/authorize` with `redirect_uri=http://localhost:8787/callback`.
- `GET /callback` after a real WorkOS redirect sets `wos-session` and redirects to `/`.
- Signed-in sections need a real session. Export `QC_WOS_SESSION='wos-session=<value>'` for the proof script.

## Gotchas

- WORKOS_CALLBACK_UNREGISTERED. WorkOS rejects `http://localhost:8787/callback` until it is registered in the WorkOS dashboard (Authentication > Redirects). Production keeps `https://quotechase.com/callback`.
- The sealed cookie is httpOnly. Drive with a cookie jar, never by hand building a cookie header.
- Password hashes and the D1 `sessions` table are no longer used for auth. They remain in the schema until the WorkOS flow is proven live.

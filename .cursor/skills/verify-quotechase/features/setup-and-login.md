# Setup and login

## Sub-features

- First run setup at `/setup`. Creates the single owner, sets the `qc_session` cookie, redirects to the dashboard.
- Login at `/login` for later visits. Logout at `/logout`.
- Guard behavior. `/` redirects to `/login` with no session, to `/setup` only when no owner exists in the database.

## How to get to it (user POV)

Open the app with an empty database. You land on setup. Enter name, email, and a password of at least 8 characters. After that, login asks for email and password.

## Driving it with the harness

Form posts, exactly as the browser sends them.

- `POST /setup` fields `name`, `email`, `password`. Expect 303 to `/`.
- `POST /login` fields `email`, `password`. Expect 303 to `/` and a fresh `qc_session` cookie.
- Short password and malformed email return form errors on the page, no owner row written.

## Gotchas

- Setup exists only while the owners table is empty. A second setup post redirects to `/login`.
- The session cookie is httpOnly with a 30 day max age. Drive with a cookie jar, never by hand building a cookie header.

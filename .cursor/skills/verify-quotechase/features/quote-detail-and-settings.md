# Quote detail and settings

## Sub-features

- Quote detail at `/quotes/<id>`. Shows customer, amount, quote date, status, the accept link, and the send log.
- Manual marks. `Mark won` and `Mark lost` buttons close the quote and stop the chase sequence.
- Regenerate accept link. Issues a new token, invalidating the old one.
- Settings at `/settings`. Resend API key, from name, from email. Clearing the key removes it.

## How to get to it (user POV)

Click a customer name on the dashboard for the detail page. Settings sits in the logged in navigation.

## Driving it with the harness

- `GET /quotes/<id>` with the session cookie. Read the accept link and send log off this page.
- `POST /quotes/<id>?/won` and `POST /quotes/<id>?/lost`. Expect a redirect back to the detail page with the new status. Trigger `bunx convex run cron:runDueChases` and confirm no new sends.
- `POST /quotes/<id>?/regen`. Expect a new accept link. The old link now shows `This quote is closed`.
- `POST /settings` fields `resend_api_key`, `from_name`, `from_email`. Dry run mode accepts a fake key because no call is made.

## Gotchas

- Manual lost closes the quote with no notice to anyone. Won by hand also stops sends. Only the accept link path emails the owner.
- Settings with an empty key field keep the stored key. The clear checkbox is the way to remove it.

# Add and import quotes

## Sub-features

- Add one quote from the dashboard form. Fields: customer name, email, amount in dollars, job description, quote date.
- Import many quotes from a CSV file with a header row. Columns: `name, email, amount, job` or `job_description, date` or `quoted_on`.
- Per row validation. Bad rows report errors and are skipped. Good rows in the same file still import.

## How to get to it (user POV)

After login, the dashboard has both forms. Add redirects to the quote detail page. Import stays on the dashboard and reports the count imported plus any row errors.

## Driving it with the harness

- `POST /?/create` fields `name`, `email`, `amount`, `job`, `quoted_on`. Expect 303 to `/quotes/<id>`.
- `POST /?/import` multipart field `csv`. Expect `Imported N quotes.` and an error line per bad row.
- Amount is dollars on the form and integer cents in the database. `1200.50` stores 120050.

## Gotchas

- A bad amount, email, or date fails the single add with a form error. Nothing is written.
- Import with a missing header inserts nothing and reports the header problem per row.
- Quote creation needs `QUOTECHASE_TOKEN_SECRET` set. Without it the post errors.

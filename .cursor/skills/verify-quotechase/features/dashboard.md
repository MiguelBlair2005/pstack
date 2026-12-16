# Dashboard

## Sub-features

- Headline total. Total dollars in open quotes, shown formatted and in cents.
- Quote list sorted by amount descending, then oldest first. Each row shows customer, job, amount, quote date, status, and sent steps.
- Links from each row to the quote detail page.

## How to get to it (user POV)

Login lands here. The big number at the top is the money still undecided. Won, lost, and expired quotes stay in the list with their status but leave the total.

## Driving it with the harness

- `GET /` with the session cookie. Expect the line `Total dollars in open quotes: $X (N cents)`.
- Seed state through the real forms, never direct inserts. Compute the expected total from the quotes you added minus any you accepted, lost, or expired.
- Status column values: `open`, `won`, `lost`, `expired`. Sent steps column reads `none` or a comma list like `2, 7`.

## Gotchas

- The total counts open quotes only. A proof that forgets a won quote overstates the total.
- List order is amount first. Oldest first breaks ties. Do not assert row order by insertion order.

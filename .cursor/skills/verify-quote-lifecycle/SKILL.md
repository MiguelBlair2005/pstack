---
name: verify-quote-lifecycle
description: Exhaustive model check of QuoteChase's quote lifecycle (open, won, lost, expired; chase steps 2, 7, 14). Proves a won quote never gets a new send, a step is never recorded twice, and an expired quote never sends. Use after changing quote status transitions, the chase cron, or expiry rules.
---

# Verify the quote lifecycle

`apps/quotechase/scripts/lifecycle-check.ts` enumerates every reachable state of the quote lifecycle, bounded at day 16, and checks the invariants on each transition. Send and expiry decisions come from the real `evaluateQuote` in `convex/domain.ts`, so the model tracks the shipped code.

This is explicit-state model checking. A green run is a proof over every reachable state in the model, not a sample of tests. It is not TLA+ or Lean: those toolchains are not installed here, and TLA+ downloads only from GitHub, which this network blocks.

## Run it

From `apps/quotechase`:

```bash
bun run verify:lifecycle
```

It is also a section of `.cursor/skills/verify-quotechase/scripts/proof.sh`.

## Invariants

- P1. A won quote never gets a new send.
- P2. A chase step is never recorded twice.
- P3. An expired quote never sends, and expiry happens only after step 14 is recorded and past day 14.

## Exit codes

Exit 0 means every reachable state satisfies P1 to P3, the model reached both the won and expired states, and the injected-bug checks were caught. A non-zero exit names the violated invariant or the injected bug the model failed to catch, which means the model itself lost its teeth.

## Bounds and limits

- Days run 0 to 16. Expiry and the day 14 step happen inside that window.
- One owner and one quote. Multi-quote interleavings reduce to this because no state is shared between quotes.
- It models status transitions, sends, and expiry. It does not model email delivery or Convex transactions.

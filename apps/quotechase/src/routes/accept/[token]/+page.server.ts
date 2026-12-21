import { Effect } from "effect";
import { sha256Hex } from "$lib/crypto";
import { api } from "../../../../convex/_generated/api";
import { convexClient } from "$lib/convex";
import { formatCents } from "$lib/domain";
import type { Actions, PageServerLoad } from "./$types";

async function hashToken(token: string): Promise<string | null> {
  if (!token) return null;
  return Effect.runPromise(sha256Hex(token));
}

export const load: PageServerLoad = async (event) => {
  const hash = await hashToken(event.params.token);
  if (!hash) return { state: "closed" as const, quote: null, amountFormatted: "" };
  const result = await convexClient(event).query(api.quotes.getByAcceptHash, { hash });
  if (result.state !== "confirm") {
    return { state: "closed" as const, quote: null, amountFormatted: "" };
  }
  return {
    state: "confirm" as const,
    quote: result.quote,
    amountFormatted: formatCents(result.quote.amountCents),
  };
};

export const actions: Actions = {
  confirm: async (event) => {
    const hash = await hashToken(event.params.token);
    if (!hash) return { state: "closed" as const };
    const result = await convexClient(event).mutation(api.quotes.acceptByHash, { hash });
    return { state: result.state };
  },
};

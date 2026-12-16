import { sha256Hex } from "$lib/crypto";
import { getOwnerById, getQuoteByAcceptHash, markWon, type Quote } from "$lib/db";
import { formatCents } from "$lib/domain";
import { sendWonNotice } from "$lib/email";
import type { Env } from "$lib/env";
import type { Actions, PageServerLoad } from "./$types";

async function findQuote(env: Env, token: string): Promise<Quote | null> {
  if (!token) return null;
  return getQuoteByAcceptHash(env, await sha256Hex(token));
}

export const load: PageServerLoad = async (event) => {
  const env = event.platform?.env as Env;
  const quote = await findQuote(env, event.params.token);
  if (!quote || quote.status !== "open") {
    return { state: "closed" as const, quote: null, amountFormatted: "" };
  }
  return {
    state: "confirm" as const,
    quote,
    amountFormatted: formatCents(quote.amount_cents),
  };
};

export const actions: Actions = {
  confirm: async (event) => {
    const env = event.platform?.env as Env;
    const quote = await findQuote(env, event.params.token);
    if (!quote || quote.status !== "open") {
      return { state: "closed" as const };
    }
    const transitioned = await markWon(env, quote.id);
    if (transitioned) {
      const owner = await getOwnerById(env, quote.owner_id);
      if (owner) {
        try {
          const resendId = await sendWonNotice(env, owner, quote);
          console.log(`[won-notice] quote ${quote.id} resend=${resendId}`);
        } catch (error) {
          console.log(
            `[won-notice-failed] quote ${quote.id}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    }
    return { state: "won" as const };
  },
};

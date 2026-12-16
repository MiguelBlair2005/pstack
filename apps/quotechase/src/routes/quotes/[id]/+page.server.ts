import { error, redirect } from "@sveltejs/kit";
import {
  acceptTokenForQuote,
  getQuoteById,
  listSends,
  markLost,
  markWon,
  regenerateAcceptToken,
} from "$lib/db";
import { formatCents } from "$lib/domain";
import type { Env } from "$lib/env";
import type { Actions, PageServerLoad } from "./$types";

async function loadQuote(event: Parameters<PageServerLoad>[0]) {
  const env = event.platform?.env as Env;
  if (!event.locals.owner) redirect(303, "/login");
  const id = Number(event.params.id);
  if (!Number.isInteger(id) || id <= 0) error(404, "Quote not found");
  const quote = await getQuoteById(env, id);
  if (!quote || quote.owner_id !== event.locals.owner.id) error(404, "Quote not found");
  return { env, quote };
}

export const load: PageServerLoad = async (event) => {
  const { env, quote } = await loadQuote(event);
  const sends = await listSends(env, quote.id);
  const token = await acceptTokenForQuote(env, quote);
  return {
    quote,
    amountFormatted: formatCents(quote.amount_cents),
    sends,
    acceptLink: `${event.url.origin}/accept/${token}`,
  };
};

export const actions: Actions = {
  won: async (event) => {
    const { env, quote } = await loadQuote(event);
    await markWon(env, quote.id);
    redirect(303, `/quotes/${quote.id}`);
  },
  lost: async (event) => {
    const { env, quote } = await loadQuote(event);
    await markLost(env, quote.id);
    redirect(303, `/quotes/${quote.id}`);
  },
  regen: async (event) => {
    const { env, quote } = await loadQuote(event);
    const { acceptToken } = await regenerateAcceptToken(env, quote.id);
    return { acceptLink: `${event.url.origin}/accept/${acceptToken}` };
  },
};

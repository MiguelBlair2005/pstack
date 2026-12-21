import { error, redirect } from "@sveltejs/kit";
import { env } from "$env/dynamic/private";
import { api } from "../../../../convex/_generated/api";
import { convexClient, type Id } from "$lib/convex";
import { randomTokenHex } from "$lib/crypto";
import { formatCents } from "$lib/domain";
import { acceptBaseUrl } from "$lib/links";
import type { Actions, PageServerLoad } from "./$types";

async function loadQuote(event: Parameters<PageServerLoad>[0]) {
  if (!event.locals.owner) redirect(303, "/login");
  const client = convexClient(event);
  const id = event.params.id as Id<"quotes">;
  let data;
  try {
    data = await client.query(api.quotes.getMine, { id });
  } catch {
    error(404, "Quote not found");
  }
  if (!data) error(404, "Quote not found");
  return { client, ...data };
}

export const load: PageServerLoad = async (event) => {
  const { quote, sends, acceptToken } = await loadQuote(event);
  return {
    quote,
    amountFormatted: formatCents(quote.amountCents),
    sends,
    acceptLink: `${acceptBaseUrl(event.url.origin, env.QUOTECHASE_BASE_URL)}/accept/${acceptToken}`,
  };
};

export const actions: Actions = {
  won: async (event) => {
    const { client, quote } = await loadQuote(event);
    await client.mutation(api.quotes.markWon, { id: quote._id });
    redirect(303, `/quotes/${quote._id}`);
  },
  lost: async (event) => {
    const { client, quote } = await loadQuote(event);
    await client.mutation(api.quotes.markLost, { id: quote._id });
    redirect(303, `/quotes/${quote._id}`);
  },
  regen: async (event) => {
    const { client, quote } = await loadQuote(event);
    const { acceptToken } = await client.mutation(api.quotes.regenerateAcceptToken, {
      id: quote._id,
      salt: randomTokenHex(16),
    });
    return { acceptLink: `${acceptBaseUrl(event.url.origin, env.QUOTECHASE_BASE_URL)}/accept/${acceptToken}` };
  },
};

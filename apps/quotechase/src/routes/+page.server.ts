import { fail, redirect } from "@sveltejs/kit";
import {
  createQuote,
  getSentSteps,
  listOwnerQuotes,
  totalOpenCents,
  type Quote,
} from "$lib/db";
import { formatCents, isISODate, isValidEmail, parseAmountToCents, todayISO } from "$lib/domain";
import { parseQuotesCsv } from "$lib/csv";
import type { Env } from "$lib/env";
import type { Actions, PageServerLoad } from "./$types";

function requireOwner(event: Parameters<PageServerLoad>[0]) {
  if (!event.locals.owner) redirect(303, "/login");
  return event.locals.owner;
}

export const load: PageServerLoad = async (event) => {
  const env = event.platform?.env as Env;
  const owner = requireOwner(event);
  const quotes = await listOwnerQuotes(env, owner.id);
  const withSteps = await Promise.all(
    quotes.map(async (quote: Quote) => ({
      ...quote,
      amountFormatted: formatCents(quote.amount_cents),
      sentSteps: await getSentSteps(env, quote.id),
    })),
  );
  const totalCents = await totalOpenCents(env, owner.id);
  return {
    quotes: withSteps,
    totalCents,
    totalFormatted: formatCents(totalCents),
    today: todayISO(),
  };
};

export const actions: Actions = {
  create: async (event) => {
    const env = event.platform?.env as Env;
    const owner = requireOwner(event);
    const data = await event.request.formData();
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const amountRaw = String(data.get("amount") ?? "").trim();
    const job = String(data.get("job") ?? "").trim();
    const quotedOn = String(data.get("quoted_on") ?? "").trim() || todayISO();
    const errors: string[] = [];
    if (!name) errors.push("Name is required.");
    if (!isValidEmail(email)) errors.push("Email is not valid.");
    const amountCents = parseAmountToCents(amountRaw);
    if (amountCents === null) errors.push("Amount is not valid.");
    if (!job) errors.push("Job is required.");
    if (!isISODate(quotedOn)) errors.push("Date must be YYYY-MM-DD.");
    if (errors.length > 0) return fail(400, { createError: errors.join(" ") });

    const { quote } = await createQuote(env, owner.id, {
      name,
      email,
      amountCents: amountCents as number,
      job,
      quotedOn,
    });
    redirect(303, `/quotes/${quote.id}`);
  },
  import: async (event) => {
    const env = event.platform?.env as Env;
    const owner = requireOwner(event);
    const data = await event.request.formData();
    const file = data.get("csv");
    let text = "";
    if (file instanceof File) {
      text = await file.text();
    } else {
      text = String(data.get("csv_text") ?? "");
    }
    if (!text.trim()) return fail(400, { importErrors: ["No CSV content supplied."] });
    const parsed = parseQuotesCsv(text);
    let imported = 0;
    for (const quote of parsed.quotes) {
      await createQuote(env, owner.id, quote);
      imported++;
    }
    return { imported, importErrors: parsed.errors };
  },
};

import { fail, redirect } from "@sveltejs/kit";
import { api } from "../../convex/_generated/api";
import { convexClient } from "$lib/convex";
import { randomTokenHex } from "$lib/crypto";
import { formatCents, isISODate, isValidEmail, parseAmountToCents, todayISO } from "$lib/domain";
import { parseQuotesCsv } from "$lib/csv";
import type { Actions, PageServerLoad } from "./$types";

function requireOwner(event: Parameters<PageServerLoad>[0]) {
  if (!event.locals.owner) redirect(303, "/login");
  return event.locals.owner;
}

export const load: PageServerLoad = async (event) => {
  if (!event.locals.owner) return { landing: true as const };
  const client = convexClient(event);
  const { quotes, totalOpenCents } = await client.query(api.quotes.listMine, {});
  return {
    quotes: quotes.map((quote) => ({
      ...quote,
      amountFormatted: formatCents(quote.amountCents),
    })),
    totalCents: totalOpenCents,
    totalFormatted: formatCents(totalOpenCents),
    today: todayISO(),
  };
};

export const actions: Actions = {
  create: async (event) => {
    requireOwner(event);
    const client = convexClient(event);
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

    const { id } = await client.mutation(api.quotes.create, {
      name,
      email,
      amountCents: amountCents as number,
      job,
      quotedOn,
      salt: randomTokenHex(16),
    });
    redirect(303, `/quotes/${id}`);
  },
  import: async (event) => {
    requireOwner(event);
    const client = convexClient(event);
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
      await client.mutation(api.quotes.create, {
        name: quote.name,
        email: quote.email,
        amountCents: quote.amountCents,
        job: quote.job,
        quotedOn: quote.quotedOn,
        salt: randomTokenHex(16),
      });
      imported++;
    }
    return { imported, importErrors: parsed.errors };
  },
};

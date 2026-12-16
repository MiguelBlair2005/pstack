import { evaluateQuote, todayISO, type Step } from "./domain";
import {
  acceptTokenForQuote,
  expireQuote,
  getOwnerById,
  getSentSteps,
  listAllOwners,
  listOpenQuotesForOwner,
  recordSend,
} from "./db";
import { sendChaseEmail } from "./email";
import { baseUrl, type Env } from "./env";

export interface CronSummary {
  sent: { quoteId: number; step: Step; resendId: string }[];
  expired: number[];
  errors: { quoteId: number; message: string }[];
}

export async function runDueChases(
  env: Env,
  today: string = todayISO(),
): Promise<CronSummary> {
  const summary: CronSummary = { sent: [], expired: [], errors: [] };
  const owners = await listAllOwners(env);
  const origin = baseUrl(env);

  for (const owner of owners) {
    const quotes = await listOpenQuotesForOwner(env, owner.id);
    for (const quote of quotes) {
      try {
        const freshQuote = await env.DB.prepare("SELECT * FROM quotes WHERE id = ?")
          .bind(quote.id)
          .first<import("./db").Quote>();
        if (!freshQuote || freshQuote.status !== "open") continue;
        const freshOwner = await getOwnerById(env, owner.id);
        if (!freshOwner) continue;

        const sentSteps = await getSentSteps(env, freshQuote.id);
        const evaluation = evaluateQuote({
          today,
          quotedOn: freshQuote.quoted_on,
          status: freshQuote.status,
          sentSteps,
        });

        if (evaluation.expired) {
          if (await expireQuote(env, freshQuote.id)) summary.expired.push(freshQuote.id);
          continue;
        }

        const token = await acceptTokenForQuote(env, freshQuote);
        const acceptLink = `${origin}/accept/${token}`;
        for (const step of evaluation.dueSteps) {
          const resendId = await sendChaseEmail(env, freshOwner, freshQuote, step, acceptLink);
          await recordSend(env, freshQuote.id, step, resendId);
          summary.sent.push({ quoteId: freshQuote.id, step, resendId });
        }
      } catch (error) {
        summary.errors.push({
          quoteId: quote.id,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }
  console.log(`QUOTECHASE_CRON_RESULT ${JSON.stringify(summary)}`);
  return summary;
}

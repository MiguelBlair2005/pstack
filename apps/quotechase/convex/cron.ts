import { v } from "convex/values";
import { Effect } from "effect";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import {
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { baseUrl, tokenSecret } from "./config";
import { deriveAcceptToken } from "./crypto";
import { evaluateQuote, type Step } from "./domain";
import { sendChaseEmail } from "./email";

export interface CronSummary {
  sent: { quoteId: string; step: Step; resendId: string }[];
  expired: string[];
  errors: { quoteId: string; message: string }[];
}

export const listOwners = internalQuery({
  args: {},
  handler: async (ctx) => {
    return ctx.db.query("owners").collect();
  },
});

export const quoteStatus = internalQuery({
  args: { quoteId: v.id("quotes") },
  handler: async (ctx, args) => (await ctx.db.get(args.quoteId))?.status ?? null,
});

export const listOpenQuotes = internalQuery({
  args: { ownerId: v.id("owners") },
  handler: async (ctx, args) => {
    return ctx.db
      .query("quotes")
      .withIndex("by_owner_status", (q) => q.eq("ownerId", args.ownerId).eq("status", "open"))
      .collect();
  },
});

export const expireQuote = internalMutation({
  args: { quoteId: v.id("quotes") },
  handler: async (ctx, args) => {
    const quote = await ctx.db.get(args.quoteId);
    if (!quote || quote.status !== "open") return false;
    await ctx.db.patch(quote._id, { status: "expired" });
    return true;
  },
});

type OwnerRecipient = Pick<
  Doc<"owners">,
  "_id" | "resendApiKey" | "fromName" | "fromEmail"
>;

// fetch is action-only, so the daily chase runs here and touches the database
// through internal queries and mutations.
export const runDueChases = internalAction({
  args: { today: v.optional(v.string()) },
  handler: async (ctx, args): Promise<CronSummary> => {
    const today = args.today ?? new Date().toISOString().slice(0, 10);
    const origin = baseUrl();
    const summary: CronSummary = { sent: [], expired: [], errors: [] };
    const owners = await ctx.runQuery(internal.cron.listOwners);

    for (const owner of owners) {
      const quotes = await ctx.runQuery(internal.cron.listOpenQuotes, { ownerId: owner._id });
      for (const quote of quotes) {
        try {
          const sentSteps = quote.sentSteps ?? [];
          const evaluation = await Effect.runPromise(evaluateQuote({
            today,
            quotedOn: quote.quotedOn,
            status: quote.status,
            sentSteps,
          }));

          if (evaluation.expired) {
            if (await ctx.runMutation(internal.cron.expireQuote, { quoteId: quote._id })) {
              summary.expired.push(quote._id);
            }
            continue;
          }
          if (evaluation.dueSteps.length === 0) continue;

          const token = await Effect.runPromise(deriveAcceptToken(tokenSecret(), quote.acceptTokenSalt));
          const acceptLink = `${origin}/accept/${token}`;
          const recipient: OwnerRecipient = {
            _id: owner._id,
            resendApiKey: owner.resendApiKey,
            fromName: owner.fromName,
            fromEmail: owner.fromEmail,
          };
          for (const step of evaluation.dueSteps) {
            // The customer can accept while this loop runs. Re-read the status
            // right before each send instead of trusting the loop-start read.
            const status = await ctx.runQuery(internal.cron.quoteStatus, { quoteId: quote._id });
            if (status !== "open") break;
            const resendId = await sendChaseEmail(recipient, quote, step, acceptLink);
            await ctx.runMutation(internal.sends.record, {
              quoteId: quote._id,
              step,
              resendId,
              sentAt: new Date().toISOString(),
            });
            summary.sent.push({ quoteId: quote._id, step, resendId });
          }
        } catch (error) {
          summary.errors.push({
            quoteId: quote._id,
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }
    }
    console.log(`QUOTECHASE_CRON_RESULT ${JSON.stringify(summary)}`);
    return summary;
  },
});

import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { chaseStep } from "./schema";
import type { Step } from "./domain";

export async function sentStepsFor(ctx: QueryCtx | MutationCtx, quoteId: Id<"quotes">) {
  const rows = await ctx.db
    .query("sends")
    .withIndex("by_quote", (q) => q.eq("quoteId", quoteId))
    .collect();
  return rows.map((row) => row.step).sort((a: Step, b: Step) => a - b);
}

export async function sendsFor(ctx: QueryCtx | MutationCtx, quoteId: Id<"quotes">) {
  const rows = await ctx.db
    .query("sends")
    .withIndex("by_quote", (q) => q.eq("quoteId", quoteId))
    .collect();
  return rows.sort((a, b) => a.step - b.step);
}

// Convex has no UNIQUE index. This runs in one transaction, so a second call
// for the same (quoteId, step) sees the first row and returns it instead of
// inserting a duplicate.
export async function recordSendOnce(
  ctx: MutationCtx,
  args: { quoteId: Id<"quotes">; step: Step; resendId: string; sentAt: string },
): Promise<Id<"sends">> {
  const existing = await ctx.db
    .query("sends")
    .withIndex("by_quote_step", (q) => q.eq("quoteId", args.quoteId).eq("step", args.step))
    .unique();
  const quote = await ctx.db.get(args.quoteId);
  if (existing) {
    if (quote && !(quote.sentSteps ?? []).includes(args.step)) {
      await patchSentSteps(ctx, args.quoteId, args.step);
    }
    return existing._id;
  }
  const id = await ctx.db.insert("sends", args);
  if (quote) await patchSentSteps(ctx, args.quoteId, args.step);
  return id;
}

// Keeps the quote's sent-steps summary in step order.
async function patchSentSteps(ctx: MutationCtx, quoteId: Id<"quotes">, step: Step) {
  const quote = await ctx.db.get(quoteId);
  if (!quote) return;
  const next = [...new Set([...(quote.sentSteps ?? []), step])].sort((a, b) => a - b);
  await ctx.db.patch(quoteId, { sentSteps: next });
}

// One-off backfill for quotes created before the summary existed.
export const backfillSentSteps = internalMutation({
  args: {},
  handler: async (ctx) => {
    let patched = 0;
    for (const quote of await ctx.db.query("quotes").collect()) {
      const rows = await ctx.db
        .query("sends")
        .withIndex("by_quote", (q) => q.eq("quoteId", quote._id))
        .collect();
      const next = rows.map((r) => r.step).sort((a, b) => a - b);
      const current = quote.sentSteps ?? [];
      if (next.join(",") !== current.join(",")) {
        await ctx.db.patch(quote._id, { sentSteps: next });
        patched++;
      }
    }
    return { patched };
  },
});

export const record = internalMutation({
  args: {
    quoteId: v.id("quotes"),
    step: chaseStep,
    resendId: v.string(),
    sentAt: v.string(),
  },
  handler: async (ctx, args) => recordSendOnce(ctx, args),
});

export const listAll = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("sends").collect();
    return rows.sort((a, b) => a.sentAt.localeCompare(b.sentAt));
  },
});

export const sentSteps = internalQuery({
  args: { quoteId: v.id("quotes") },
  handler: async (ctx, args) => sentStepsFor(ctx, args.quoteId),
});

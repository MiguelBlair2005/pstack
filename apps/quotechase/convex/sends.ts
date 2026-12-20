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
  if (existing) return existing._id;
  return ctx.db.insert("sends", args);
}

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

import { v } from "convex/values";
import { Effect } from "effect";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { tokenSecret } from "./config";
import { deriveAcceptToken, sha256Hex } from "./crypto";
import { ownerForMutation, ownerForQuery } from "./owners";
import { sendsFor } from "./sends";

const quoteFields = {
  name: v.string(),
  email: v.string(),
  amountCents: v.number(),
  job: v.string(),
  quotedOn: v.string(),
};

type Quote = Doc<"quotes">;

function publicQuote(quote: Quote) {
  return {
    _id: quote._id,
    name: quote.name,
    email: quote.email,
    amountCents: quote.amountCents,
    job: quote.job,
    quotedOn: quote.quotedOn,
    status: quote.status,
  };
}

async function ownedQuote(ctx: MutationCtx, id: Id<"quotes">): Promise<Quote> {
  const owner = await ownerForMutation(ctx);
  const quote = await ctx.db.get(id);
  if (!quote || quote.ownerId !== owner._id) throw new Error("Quote not found");
  return quote;
}

async function transition(ctx: MutationCtx, id: Id<"quotes">, next: Quote["status"]): Promise<boolean> {
  const quote = await ownedQuote(ctx, id);
  if (quote.status !== "open") return false;
  await ctx.db.patch(quote._id, { status: next });
  return true;
}

export const create = mutation({
  args: { ...quoteFields, salt: v.string() },
  handler: async (ctx, args) => {
    const owner = await ownerForMutation(ctx);
    const token = await Effect.runPromise(deriveAcceptToken(tokenSecret(), args.salt));
    const acceptTokenHash = await Effect.runPromise(sha256Hex(token));
    const id = await ctx.db.insert("quotes", {
      ownerId: owner._id,
      name: args.name,
      email: args.email,
      amountCents: args.amountCents,
      job: args.job,
      quotedOn: args.quotedOn,
      status: "open",
      acceptTokenSalt: args.salt,
      acceptTokenHash,
    });
    return { id };
  },
});

export const listMine = query({
  args: {},
  handler: async (ctx) => {
    const owner = await ownerForQuery(ctx);
    const quotes = await ctx.db
      .query("quotes")
      .withIndex("by_owner_status", (q) => q.eq("ownerId", owner._id))
      .collect();
    quotes.sort(
      (a, b) =>
        b.amountCents - a.amountCents ||
        a.quotedOn.localeCompare(b.quotedOn) ||
        a._creationTime - b._creationTime,
    );
    // sentSteps comes from the quote document, so this is one range query total.
    let totalOpenCents = 0;
    const rows = quotes.map((quote) => {
      if (quote.status === "open") totalOpenCents += quote.amountCents;
      return { ...publicQuote(quote), sentSteps: quote.sentSteps ?? [] };
    });
    return { quotes: rows, totalOpenCents };
  },
});

export const getMine = query({
  args: { id: v.id("quotes") },
  handler: async (ctx, args) => {
    const owner = await ownerForQuery(ctx);
    const quote = await ctx.db.get(args.id);
    if (!quote || quote.ownerId !== owner._id) return null;
    const sends = await sendsFor(ctx, quote._id);
    const acceptToken = await Effect.runPromise(deriveAcceptToken(tokenSecret(), quote.acceptTokenSalt));
    return {
      quote: publicQuote(quote),
      sends: sends.map((send) => ({
        step: send.step,
        resendId: send.resendId,
        sentAt: send.sentAt,
      })),
      acceptToken,
    };
  },
});

export const getAcceptToken = query({
  args: { id: v.id("quotes") },
  handler: async (ctx, args) => {
    const owner = await ownerForQuery(ctx);
    const quote = await ctx.db.get(args.id);
    if (!quote || quote.ownerId !== owner._id) throw new Error("Quote not found");
    return Effect.runPromise(deriveAcceptToken(tokenSecret(), quote.acceptTokenSalt));
  },
});

export const regenerateAcceptToken = mutation({
  args: { id: v.id("quotes"), salt: v.string() },
  handler: async (ctx, args) => {
    const quote = await ownedQuote(ctx, args.id);
    const token = await Effect.runPromise(deriveAcceptToken(tokenSecret(), args.salt));
    await ctx.db.patch(quote._id, {
      acceptTokenSalt: args.salt,
      acceptTokenHash: await Effect.runPromise(sha256Hex(token)),
    });
    return { acceptToken: token };
  },
});

export const markWon = mutation({
  args: { id: v.id("quotes") },
  handler: async (ctx, args) => transition(ctx, args.id, "won"),
});

export const markLost = mutation({
  args: { id: v.id("quotes") },
  handler: async (ctx, args) => transition(ctx, args.id, "lost"),
});

// Public accept page: no identity, the sha256 of the emailed token is the key.
export const getByAcceptHash = query({
  args: { hash: v.string() },
  handler: async (ctx, args) => {
    const quote = await ctx.db
      .query("quotes")
      .withIndex("by_accept_hash", (q) => q.eq("acceptTokenHash", args.hash))
      .unique();
    if (!quote || quote.status !== "open") {
      return { state: "closed" as const, quote: null };
    }
    return {
      state: "confirm" as const,
      quote: { job: quote.job, amountCents: quote.amountCents, quotedOn: quote.quotedOn },
    };
  },
});

export const acceptByHash = mutation({
  args: { hash: v.string() },
  handler: async (ctx, args) => {
    const quote = await ctx.db
      .query("quotes")
      .withIndex("by_accept_hash", (q) => q.eq("acceptTokenHash", args.hash))
      .unique();
    if (!quote || quote.status !== "open") return { state: "closed" as const };
    await ctx.db.patch(quote._id, { status: "won" });
    await ctx.scheduler.runAfter(0, internal.email.sendWonNotice, {
      quoteId: quote._id,
      ownerId: quote.ownerId,
    });
    return { state: "won" as const };
  },
});

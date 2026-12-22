import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type MutationCtx } from "./_generated/server";
import { ownerForQuery } from "./owners";

// The Convex runtime provides process.env without @types/node.
declare const process: { env: Record<string, string | undefined> };

// The SvelteKit webhook route verifies Polar's signature, then signs the parsed
// fields with the same secret before calling this mutation. Without the secret
// this mutation cannot be called with forged data.
async function handoff(secret: string, fields: Record<string, string | null>): Promise<string> {
  const canonical = Object.keys(fields)
    .sort()
    .map((k) => `${k}=${fields[k] ?? ""}`)
    .join("&");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(canonical));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sameHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function ownerForEmail(ctx: MutationCtx, email: string) {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return undefined;
  const byFrom = await ctx.db
    .query("owners")
    .filter((q) => q.eq(q.field("fromEmail"), normalized))
    .first();
  if (byFrom) return byFrom._id;
  const byEmail = await ctx.db
    .query("owners")
    .filter((q) => q.eq(q.field("email"), normalized))
    .first();
  return byEmail?._id;
}

export const upsertFromWebhook = mutation({
  args: {
    polarSubscriptionId: v.string(),
    organizationId: v.string(),
    customerEmail: v.string(),
    productId: v.string(),
    status: v.string(),
    currentPeriodEnd: v.union(v.string(), v.null()),
    handoff: v.string(),
  },
  handler: async (ctx, args) => {
    const secret = process.env.POLAR_WEBHOOK_SECRET;
    if (!secret) throw new Error("POLAR_WEBHOOK_SECRET is not set on the Convex deployment");
    const expected = await handoff(secret, {
      polarSubscriptionId: args.polarSubscriptionId,
      organizationId: args.organizationId,
      customerEmail: args.customerEmail,
      productId: args.productId,
      status: args.status,
      currentPeriodEnd: args.currentPeriodEnd,
    });
    if (!sameHex(expected, args.handoff)) throw new Error("invalid webhook handoff");

    const ownerId = await ownerForEmail(ctx, args.customerEmail);
    const fields = {
      organizationId: args.organizationId,
      customerEmail: args.customerEmail,
      productId: args.productId,
      status: args.status,
      currentPeriodEnd: args.currentPeriodEnd,
      ownerId,
    };
    const existing = await ctx.db
      .query("subscriptions")
      .withIndex("by_polar_id", (q) => q.eq("polarSubscriptionId", args.polarSubscriptionId))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, fields);
      return { id: existing._id, created: false };
    }
    const id = await ctx.db.insert("subscriptions", {
      polarSubscriptionId: args.polarSubscriptionId,
      ...fields,
    });
    return { id, created: true };
  },
});

export const myPlan = query({
  args: {},
  handler: async (ctx): Promise<Doc<"subscriptions"> | null> => {
    const owner = await ownerForQuery(ctx);
    const forOwner = await ctx.db
      .query("subscriptions")
      .filter((q) => q.eq(q.field("ownerId"), owner._id))
      .first();
    if (forOwner) return forOwner;
    const email = (owner.fromEmail || owner.email).trim().toLowerCase();
    if (!email) return null;
    return ctx.db
      .query("subscriptions")
      .withIndex("by_customer_email", (q) => q.eq("customerEmail", email))
      .first();
  },
});

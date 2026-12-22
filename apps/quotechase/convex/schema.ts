import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const quoteStatus = v.union(
  v.literal("open"),
  v.literal("won"),
  v.literal("lost"),
  v.literal("expired"),
);

export const chaseStep = v.union(v.literal(2), v.literal(7), v.literal(14));

export default defineSchema({
  owners: defineTable({
    subject: v.string(),
    email: v.string(),
    name: v.string(),
    resendApiKey: v.string(),
    fromName: v.string(),
    fromEmail: v.string(),
  }).index("by_subject", ["subject"]),

  quotes: defineTable({
    ownerId: v.id("owners"),
    name: v.string(),
    email: v.string(),
    amountCents: v.number(),
    job: v.string(),
    quotedOn: v.string(),
    status: quoteStatus,
    // Derived from the sends log in the same transaction as each send, so a
    // listing reads one range query instead of one per quote.
    sentSteps: v.optional(v.array(chaseStep)),
    acceptTokenSalt: v.string(),
    acceptTokenHash: v.string(),
  })
    .index("by_owner_status", ["ownerId", "status"])
    .index("by_accept_hash", ["acceptTokenHash"]),

  sends: defineTable({
    quoteId: v.id("quotes"),
    step: chaseStep,
    resendId: v.string(),
    sentAt: v.string(),
  })
    .index("by_quote", ["quoteId"])
    .index("by_quote_step", ["quoteId", "step"]),

  subscriptions: defineTable({
    polarSubscriptionId: v.string(),
    organizationId: v.string(),
    customerEmail: v.string(),
    productId: v.string(),
    status: v.string(),
    currentPeriodEnd: v.union(v.string(), v.null()),
    // Set when the buyer's email matches an owner at write time.
    ownerId: v.optional(v.id("owners")),
  })
    .index("by_polar_id", ["polarSubscriptionId"])
    .index("by_customer_email", ["customerEmail"]),
});

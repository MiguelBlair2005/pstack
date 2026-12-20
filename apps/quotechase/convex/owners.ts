import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

async function identityEmail(ctx: QueryCtx | MutationCtx): Promise<string> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Unauthenticated");
  if (!identity.email) throw new Error("WorkOS identity has no email claim");
  return normalizeEmail(identity.email);
}

// Queries cannot write, so they resolve an existing owner and fail loudly if
// the request hook has not created it yet.
export async function ownerForQuery(ctx: QueryCtx): Promise<Doc<"owners">> {
  const email = await identityEmail(ctx);
  const owner = await ctx.db
    .query("owners")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();
  if (!owner) throw new Error(`No owner row for ${email}`);
  return owner;
}

// Mutations create the owner on first call. Two racing calls cannot both
// insert because a mutation is one transaction: the loser retries and sees
// the winner's row.
export async function ownerForMutation(
  ctx: MutationCtx,
  name = "",
): Promise<Doc<"owners">> {
  const email = await identityEmail(ctx);
  const existing = await ctx.db
    .query("owners")
    .withIndex("by_email", (q) => q.eq("email", email))
    .unique();
  if (existing) return existing;
  const id = await ctx.db.insert("owners", {
    email,
    name: name.trim(),
    resendApiKey: "",
    fromName: "",
    fromEmail: "",
  });
  return (await ctx.db.get(id)) as Doc<"owners">;
}

export const ensureOwner = mutation({
  args: { name: v.optional(v.string()) },
  handler: async (ctx, args) => ownerForMutation(ctx, args.name ?? ""),
});

export const getOwner = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity || !identity.email) return null;
    return ctx.db
      .query("owners")
      .withIndex("by_email", (q) => q.eq("email", normalizeEmail(identity.email as string)))
      .unique();
  },
});

export const updateSettings = mutation({
  args: {
    resendApiKey: v.optional(v.string()),
    fromName: v.string(),
    fromEmail: v.string(),
  },
  handler: async (ctx, args) => {
    const owner = await ownerForMutation(ctx);
    const patch: Partial<Doc<"owners">> = {
      fromName: args.fromName,
      fromEmail: args.fromEmail,
    };
    if (args.resendApiKey !== undefined) patch.resendApiKey = args.resendApiKey;
    await ctx.db.patch(owner._id, patch);
    const updated = (await ctx.db.get(owner._id)) as Doc<"owners">;
    return { hasResendKey: updated.resendApiKey.length > 0 };
  },
});

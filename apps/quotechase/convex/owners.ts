import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";

// WorkOS's default access token carries `sub` but no email claim, so the
// stable owner key is the subject.
async function identitySubject(ctx: QueryCtx | MutationCtx): Promise<string> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("Unauthenticated");
  if (!identity.subject) throw new Error("identity has no subject claim");
  return identity.subject;
}

// Queries cannot write, so they resolve an existing owner and fail loudly if
// the request hook has not created it yet.
export async function ownerForQuery(ctx: QueryCtx): Promise<Doc<"owners">> {
  const subject = await identitySubject(ctx);
  const owner = await ctx.db
    .query("owners")
    .withIndex("by_subject", (q) => q.eq("subject", subject))
    .unique();
  if (!owner) throw new Error(`No owner row for ${subject}`);
  return owner;
}

// Mutations create the owner on first call. Two racing calls cannot both
// insert because a mutation is one transaction: the loser retries and sees
// the winner's row.
export async function ownerForMutation(
  ctx: MutationCtx,
  name = "",
): Promise<Doc<"owners">> {
  const subject = await identitySubject(ctx);
  const existing = await ctx.db
    .query("owners")
    .withIndex("by_subject", (q) => q.eq("subject", subject))
    .unique();
  if (existing) return existing;
  const id = await ctx.db.insert("owners", {
    subject,
    email: "",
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
    if (!identity || !identity.subject) return null;
    return ctx.db
      .query("owners")
      .withIndex("by_subject", (q) => q.eq("subject", identity.subject as string))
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

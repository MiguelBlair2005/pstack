import { beforeEach, describe, expect, test } from "bun:test";
import { convexTest } from "convex-test";
import { Effect } from "effect";
import schema from "../../convex/schema";
import { deriveAcceptToken, sha256Hex } from "../../convex/crypto";
import { api, internal } from "../../convex/_generated/api";
import { addDays, todayISO } from "../../convex/domain";

// bun has no import.meta.glob here, so the module map is explicit.
const modules: Record<string, () => Promise<unknown>> = {
  "./_generated/server.ts": () => import("../../convex/_generated/server"),
  "./_generated/api.ts": () => import("../../convex/_generated/api"),
  "./_generated/dataModel.ts": () => import("../../convex/_generated/dataModel"),
  "./owners.ts": () => import("../../convex/owners"),
  "./quotes.ts": () => import("../../convex/quotes"),
  "./sends.ts": () => import("../../convex/sends"),
  "./subscriptions.ts": () => import("../../convex/subscriptions"),
  "./cron.ts": () => import("../../convex/cron"),
  "./email.ts": () => import("../../convex/email"),
  "./domain.ts": () => import("../../convex/domain"),
  "./crypto.ts": () => import("../../convex/crypto"),
  "./config.ts": () => import("../../convex/config"),
  "./crons.ts": () => import("../../convex/crons"),
};

const identity = { subject: "user_test_1", name: "Test Owner" };
const otherIdentity = { subject: "user_test_2", name: "Other Owner" };
const make = () => convexTest({ schema, modules }) as ReturnType<typeof convexTest<typeof schema>>;

function newQuote(quotedOn = todayISO()) {
  return {
    name: "Quote Customer",
    email: "customer@example.com",
    amountCents: 120000,
    job: "Water heater install",
    quotedOn,
    salt: "test-salt-1",
  };
}

beforeEach(() => {
  process.env.QUOTECHASE_TOKEN_SECRET = "test-secret";
  process.env.QUOTECHASE_BASE_URL = "https://quotechase.test";
  process.env.QUOTECHASE_DRY_RUN = "1";
  process.env.POLAR_WEBHOOK_SECRET = "test-secret";
});

describe("owners", () => {
  test("ensureOwner creates one row per subject and getOwner reads it back", async () => {
    const t = make();
    const first = await t.withIdentity(identity).mutation(api.owners.ensureOwner, { name: "Test" });
    const second = await t.withIdentity(identity).mutation(api.owners.ensureOwner, {});
    expect(second._id).toBe(first._id);
    const read = await t.withIdentity(identity).query(api.owners.getOwner, {});
    expect(read?._id).toBe(first._id);
    const other = await t.withIdentity(otherIdentity).query(api.owners.getOwner, {});
    expect(other).toBeNull();
  });
});

describe("quotes", () => {
  test("create then listMine sums only open quotes", async () => {
    const t = make();
    await t.withIdentity(identity).mutation(api.quotes.create, newQuote());
    const second = await t.withIdentity(identity).mutation(api.quotes.create, {
      ...newQuote(),
      amountCents: 5000,
    });
    await t.withIdentity(identity).mutation(api.quotes.markLost, { id: second.id });
    const list = await t.withIdentity(identity).query(api.quotes.listMine, {});
    expect(list.quotes.length).toBe(2);
    expect(list.totalOpenCents).toBe(120000);
  });

  test("listMine stays correct with many quotes and reads sent steps from the quote", async () => {
    const t = make();
    const ids = [];
    for (let i = 0; i < 30; i++) {
      const { id } = await t.withIdentity(identity).mutation(api.quotes.create, {
        ...newQuote(),
        name: `Customer ${i}`,
        amountCents: 1000 + i,
      });
      ids.push(id);
    }
    await t.mutation(internal.sends.record, { quoteId: ids[0], step: 2, resendId: "r1", sentAt: "2026-12-01T00:00:00Z" });
    await t.mutation(internal.sends.record, { quoteId: ids[0], step: 7, resendId: "r2", sentAt: "2026-12-02T00:00:00Z" });
    await t.mutation(internal.sends.record, { quoteId: ids[29], step: 2, resendId: "r3", sentAt: "2026-12-03T00:00:00Z" });
    const list = await t.withIdentity(identity).query(api.quotes.listMine, {});
    expect(list.quotes.length).toBe(30);
    const byId = new Map(list.quotes.map((q) => [q._id, q.sentSteps]));
    expect(byId.get(ids[0])).toEqual([2, 7]);
    expect(byId.get(ids[29])).toEqual([2]);
    expect(byId.get(ids[1])).toEqual([]);
    expect(list.totalOpenCents).toBe(ids.reduce((sum, _, i) => sum + 1000 + i, 0));
    const stored = await t.run(async (ctx) => await ctx.db.get(ids[0]));
    expect(stored?.sentSteps).toEqual([2, 7]);
  });

  test("getMine refuses another owner's quote", async () => {
    const t = make();
    const { id } = await t.withIdentity(identity).mutation(api.quotes.create, newQuote());
    const mine = await t.withIdentity(identity).query(api.quotes.getMine, { id });
    expect(mine?.quote.job).toBe("Water heater install");
    // hooks.server.ts creates the owner row on every signed-in request, so a
    // subject with no row only exists outside the app. There it fails loudly
    // rather than leaking another owner's quote.
    let threw = false;
    try {
      await t.withIdentity(otherIdentity).query(api.quotes.getMine, { id });
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  });

  test("transition only leaves open", async () => {
    const t = make();
    const { id } = await t.withIdentity(identity).mutation(api.quotes.create, newQuote());
    expect(await t.withIdentity(identity).mutation(api.quotes.markWon, { id })).toBe(true);
    expect(await t.withIdentity(identity).mutation(api.quotes.markLost, { id })).toBe(false);
    expect(await t.withIdentity(identity).mutation(api.quotes.markWon, { id })).toBe(false);
  });

  test("regenerate invalidates the old accept token", async () => {
    const t = make();
    const { id } = await t.withIdentity(identity).mutation(api.quotes.create, newQuote());
    const oldToken = await t.withIdentity(identity).query(api.quotes.getAcceptToken, { id });
    await t.withIdentity(identity).mutation(api.quotes.regenerateAcceptToken, { id, salt: "new-salt" });
    const oldHash = await Effect.runPromise(sha256Hex(oldToken));
    const found = await t.query(api.quotes.getByAcceptHash, { hash: oldHash });
    expect(found.state).toBe("closed");
  });
});

describe("accept path", () => {
  test("accept wins once, then reports closed, and schedules the won notice", async () => {
    const t = make();
    const { id } = await t.withIdentity(identity).mutation(api.quotes.create, newQuote());
    const hash = await Effect.runPromise(
      sha256Hex(await Effect.runPromise(deriveAcceptToken("test-secret", "test-salt-1"))),
    );
    const page = await t.query(api.quotes.getByAcceptHash, { hash });
    expect(page.state).toBe("confirm");
    expect(await t.mutation(api.quotes.acceptByHash, { hash })).toEqual({ state: "won" });
    expect(await t.mutation(api.quotes.acceptByHash, { hash })).toEqual({ state: "closed" });
    const after = await t.query(api.quotes.getByAcceptHash, { hash });
    expect(after.state).toBe("closed");
    const row = await t.run(async (ctx) => await ctx.db.get(id));
    expect(row?.status).toBe("won");
  });
});

describe("subscriptions", () => {
  const fields = {
    polarSubscriptionId: "sub_test_1",
    organizationId: "org_1",
    customerEmail: "buyer@example.com",
    productId: "prod_1",
    status: "active",
    currentPeriodEnd: "2027-01-21T00:00:00Z",
  };
  async function signed(overrides: Partial<typeof fields> = {}) {
    const merged = { ...fields, ...overrides };
    const hmac = await import("node:crypto").then(({ createHmac }) => {
      const canonical = Object.keys(merged)
        .sort()
        .map((k) => `${k}=${(merged as Record<string, string | null>)[k] ?? ""}`)
        .join("&");
      return createHmac("sha256", "test-secret").update(canonical).digest("hex");
    });
    return { ...merged, handoff: hmac };
  }

  test("rejects a forged handoff", async () => {
    const t = make();
    const args = { ...fields, handoff: "00" };
    let threw = false;
    try {
      await t.mutation(api.subscriptions.upsertFromWebhook, args);
    } catch {
      threw = true;
    }
    expect(threw).toBe(true);
  });

  test("duplicate deliveries patch one row instead of inserting two", async () => {
    const t = make();
    const first = await t.mutation(api.subscriptions.upsertFromWebhook, await signed());
    const second = await t.mutation(api.subscriptions.upsertFromWebhook, await signed({ status: "canceled" }));
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.id).toBe(first.id);
    const rows = await t.run(async (ctx) => await ctx.db.query("subscriptions").collect());
    expect(rows.length).toBe(1);
    expect(rows[0].status).toBe("canceled");
  });
});

describe("sends and cron", () => {
  test("recordSendOnce keeps one row per quote and step", async () => {
    const t = make();
    const { id } = await t.withIdentity(identity).mutation(api.quotes.create, newQuote());
    const args = { quoteId: id, step: 2 as const, resendId: "first", sentAt: "2026-12-01T00:00:00Z" };
    const first = await t.mutation(internal.sends.record, args);
    const second = await t.mutation(internal.sends.record, { ...args, resendId: "second" });
    expect(second).toBe(first);
    const rows = await t.run(async (ctx) => await ctx.db.query("sends").collect());
    expect(rows.length).toBe(1);
    expect(rows[0].resendId).toBe("first");
  });

  test("a quote accepted mid-run gets no further sends", async () => {
    const t = make();
    const quotedOn = Effect.runSync(addDays(todayISO(), -15));
    const { id } = await t.withIdentity(identity).mutation(api.quotes.create, newQuote(quotedOn));
    // The action awaits Convex calls between sends, so a mutation scheduled
    // after it starts interleaves inside the loop. 15 days old means steps 2,
    // 7, and 14 are all due at the loop start.
    const run = t.action(internal.cron.runDueChases, { today: todayISO() });
    await new Promise((resolve) => setTimeout(resolve, 5));
    await t.withIdentity(identity).mutation(api.quotes.markWon, { id });
    await run;
    const quote = await t.run(async (ctx) => await ctx.db.get(id));
    const rows = await t.run(async (ctx) => await ctx.db.query("sends").collect());
    const mine = rows.filter((row) => row.quoteId === id);
    expect(quote?.status).toBe("won");
    expect(mine.length).toBeLessThan(3);
  });

  test("cron sends day 2 for a 3 day old quote in dry run and is idempotent", async () => {
    const t = make();
    const quotedOn = Effect.runSync(addDays(todayISO(), -3));
    const { id } = await t.withIdentity(identity).mutation(api.quotes.create, newQuote(quotedOn));
    const first = await t.action(internal.cron.runDueChases, { today: todayISO() });
    expect(first.sent.map((s) => s.quoteId)).toContain(id);
    const second = await t.action(internal.cron.runDueChases, { today: todayISO() });
    expect(second.sent).toEqual([]);
    const rows = await t.run(async (ctx) => await ctx.db.query("sends").collect());
    expect(rows.filter((r) => r.quoteId === id).map((r) => r.step)).toEqual([2]);
  });
});

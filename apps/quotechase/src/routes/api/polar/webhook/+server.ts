import { json } from "@sveltejs/kit";
import { ConvexHttpClient } from "convex/browser";
import { env } from "$env/dynamic/private";
import { env as publicEnv } from "$env/dynamic/public";
import { api } from "../../../../../convex/_generated/api";
import { verifyWebhook } from "$lib/webhookSignature";
import type { RequestHandler } from "./$types";

interface PolarEvent {
  type: string;
  data?: Record<string, unknown>;
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function customerEmail(data: Record<string, unknown>): string {
  const customer = data.customer as Record<string, unknown> | undefined;
  return str(customer?.email) || str(data.customerEmail);
}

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

export const POST: RequestHandler = async ({ request }) => {
  const secret = env.POLAR_WEBHOOK_SECRET;
  const convexUrl = publicEnv.PUBLIC_CONVEX_URL;
  const organizationId = env.POLAR_ORGANIZATION_ID ?? "";
  if (!secret || !convexUrl) {
    return json({ error: "webhook not configured" }, { status: 503 });
  }

  const body = await request.text();
  const verdict = await verifyWebhook(secret, request.headers, body);
  if (!verdict.ok) {
    console.log(`[polar] webhook rejected: ${verdict.reason}`);
    return json({ error: "invalid signature" }, { status: 403 });
  }

  let event: PolarEvent;
  try {
    event = JSON.parse(body) as PolarEvent;
  } catch {
    return json({ error: "invalid body" }, { status: 400 });
  }
  const data = (event.data ?? {}) as Record<string, unknown>;

  const isSubscription = event.type === "subscription.created" || event.type === "subscription.updated";
  const isOrder = event.type === "order.paid";
  if (!isSubscription && !isOrder) {
    return json({ ok: true, ignored: event.type });
  }

  const polarSubscriptionId = isSubscription ? str(data.id) : str(data.subscriptionId);
  if (!polarSubscriptionId) {
    return json({ ok: true, ignored: "no subscription on event" });
  }
  const fields = {
    polarSubscriptionId,
    organizationId: str(data.organizationId) || organizationId,
    customerEmail: customerEmail(data).trim().toLowerCase(),
    productId: str(data.productId),
    status: str(data.status) || (isOrder ? "active" : ""),
    currentPeriodEnd: str(data.currentPeriodEnd) || null,
  };
  const signed = await handoff(secret, fields);

  const client = new ConvexHttpClient(convexUrl);
  await client.mutation(api.subscriptions.upsertFromWebhook, { ...fields, handoff: signed });
  console.log(`[polar] webhook ${event.type} subscription=${polarSubscriptionId} status=${fields.status}`);
  return json({ ok: true });
};

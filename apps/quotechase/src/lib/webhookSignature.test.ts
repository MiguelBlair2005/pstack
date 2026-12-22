import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { verifyWebhook } from "./webhookSignature";

const rawSecret = "test-secret";
const secret = `whsec_${Buffer.from(rawSecret).toString("base64")}`;
const id = "msg_1";
const ts = 1_800_000_000;
const body = JSON.stringify({ type: "subscription.created", data: { id: "sub_1" } });

function headers(signature: string, timestamp = ts) {
  return new Headers({
    "webhook-id": id,
    "webhook-timestamp": String(timestamp),
    "webhook-signature": `v1,${signature}`,
  });
}

function sign(text: string): string {
  return createHmac("sha256", rawSecret).update(text).digest("base64");
}

describe("verifyWebhook", () => {
  test("accepts a correctly signed delivery", async () => {
    const verdict = await verifyWebhook(secret, headers(sign(`${id}.${ts}.${body}`)), body, ts);
    expect(verdict).toEqual({ ok: true });
  });

  test("rejects a tampered body", async () => {
    const verdict = await verifyWebhook(
      secret,
      headers(sign(`${id}.${ts}.${body}`)),
      body.replace("sub_1", "sub_2"),
      ts,
    );
    expect(verdict.ok).toBe(false);
  });

  test("rejects a stale timestamp", async () => {
    const verdict = await verifyWebhook(secret, headers(sign(`${id}.${ts}.${body}`)), body, ts + 600);
    expect(verdict).toEqual({ ok: false, reason: "timestamp out of tolerance" });
  });

  test("rejects missing headers", async () => {
    const verdict = await verifyWebhook(secret, new Headers(), body, ts);
    expect(verdict.ok).toBe(false);
  });
});

// Standard Webhooks signature check, as Polar sends it.
// Signed content is `${id}.${timestamp}.${body}`, HMAC-SHA256 with the base64
// secret behind the `whsec_` prefix, sent as `webhook-signature: v1,<base64>`.

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

export function secretKey(secret: string): Uint8Array {
  return base64ToBytes(secret.replace(/^whsec_/, ""));
}

export async function expectedSignature(
  secret: string,
  id: string,
  timestamp: string,
  body: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    secretKey(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = new TextEncoder().encode(`${id}.${timestamp}.${body}`);
  const sig = await crypto.subtle.sign("HMAC", key, signed);
  return bytesToBase64(new Uint8Array(sig));
}

export interface VerifyResult {
  ok: boolean;
  reason?: string;
}

export async function verifyWebhook(
  secret: string,
  headers: Headers,
  body: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
  toleranceSeconds = 300,
): Promise<VerifyResult> {
  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signatures = headers.get("webhook-signature");
  if (!id || !timestamp || !signatures) return { ok: false, reason: "missing webhook headers" };
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return { ok: false, reason: "bad timestamp" };
  if (Math.abs(nowSeconds - ts) > toleranceSeconds) return { ok: false, reason: "timestamp out of tolerance" };

  const expected = await expectedSignature(secret, id, timestamp, body);
  const offered = signatures
    .split(" ")
    .map((part) => part.split(","))
    .filter(([version]) => version === "v1")
    .map(([, value]) => value);
  if (offered.length === 0) return { ok: false, reason: "no v1 signature" };
  if (!offered.includes(expected)) return { ok: false, reason: "signature mismatch" };
  return { ok: true };
}

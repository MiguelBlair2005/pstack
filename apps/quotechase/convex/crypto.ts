import { Effect } from "effect";

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function sha256Hex(value: string): Effect.Effect<string, Error> {
  return Effect.tryPromise({
    try: async () => {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
      return toHex(new Uint8Array(digest));
    },
    catch: (cause) => new Error(`sha256 failed: ${String(cause)}`),
  });
}

export function randomTokenHex(bytes = 32): string {
  return toHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

export function deriveAcceptToken(secret: string, salt: string): Effect.Effect<string, Error> {
  return Effect.tryPromise({
    try: async () => {
      const key = await crypto.subtle.importKey(
        "raw",
        new TextEncoder().encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"],
      );
      const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(salt));
      return toHex(new Uint8Array(signature));
    },
    catch: (cause) => new Error(`accept token derivation failed: ${String(cause)}`),
  });
}

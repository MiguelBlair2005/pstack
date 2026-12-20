// process.env is the documented way to read deployment environment variables
// in Convex functions; the Convex runtime provides it without @types/node.
declare const process: { env: Record<string, string | undefined> };

export function tokenSecret(): string {
  const secret = process.env.QUOTECHASE_TOKEN_SECRET?.trim();
  if (!secret) {
    throw new Error("QUOTECHASE_TOKEN_SECRET is not set on the Convex deployment");
  }
  return secret;
}

export function baseUrl(): string {
  return (process.env.QUOTECHASE_BASE_URL?.trim() || "http://localhost:8787").replace(/\/$/, "");
}

export function isDryRun(): boolean {
  return process.env.QUOTECHASE_DRY_RUN === "1";
}

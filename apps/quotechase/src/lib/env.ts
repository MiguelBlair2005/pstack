export interface Env {
  DB: D1Database;
  QUOTECHASE_DRY_RUN?: string;
  QUOTECHASE_BASE_URL?: string;
  QUOTECHASE_TOKEN_SECRET?: string;
  WORKOS_CLIENT_ID?: string;
  WORKOS_API_KEY?: string;
  WORKOS_COOKIE_PASSWORD?: string;
  WORKOS_REDIRECT_URI?: string;
}

export function tokenSecret(env: Env): string {
  const secret = env.QUOTECHASE_TOKEN_SECRET?.trim();
  if (!secret) {
    throw new Error(
      "QUOTECHASE_TOKEN_SECRET is not set. Set it as a Worker secret (local proof: wrangler --var or .dev.vars).",
    );
  }
  return secret;
}

export function isDryRun(env: Env): boolean {
  return env.QUOTECHASE_DRY_RUN === "1";
}

export function baseUrl(env: Env, requestOrigin?: string): string {
  const configured = env.QUOTECHASE_BASE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  return requestOrigin ?? "http://localhost:8787";
}

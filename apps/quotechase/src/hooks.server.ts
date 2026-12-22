import * as Sentry from "@sentry/sveltekit";
import { sequence } from "@sveltejs/kit/hooks";
import { env } from "$env/dynamic/private";
import { handleAuth } from "$lib/auth";
import { isProtectedPath, protectPublic } from "$lib/arcjet";
import type { Handle } from "@sveltejs/kit";

Sentry.init({
  dsn: env.SENTRY_DSN,
  tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE
    ? Number(env.SENTRY_TRACES_SAMPLE_RATE)
    : 1.0,
});

const guard: Handle = async ({ event, resolve }) => {
  if (isProtectedPath(event.url.pathname)) {
    const blocked = await protectPublic(event);
    if (blocked) return blocked;
  }
  return resolve(event);
};

// No CSP here on purpose: SvelteKit inlines hydration data and styles, and a
// wrong CSP silently breaks the app. These headers are safe for every route.
const securityHeaders: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  // Pages must not come back out of the back-forward cache after logout.
  // Static assets are not HTML, so they keep their caching.
  if (headers.get("content-type")?.includes("text/html")) {
    headers.set("Cache-Control", "no-store");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
};

export const handle = sequence(
  Sentry.sentryHandle(),
  securityHeaders,
  guard,
  handleAuth,
);
export const handleError = Sentry.handleErrorWithSentry();

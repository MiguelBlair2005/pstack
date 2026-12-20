import { ConvexHttpClient } from "convex/browser";
import type { RequestEvent } from "@sveltejs/kit";
import { env as publicEnv } from "$env/dynamic/public";
import type { Doc, Id } from "../../convex/_generated/dataModel";

export type { Doc, Id };
export type Owner = Doc<"owners">;

// Server-side Convex client for SvelteKit. WorkOS AuthKit's sealed session
// exposes the access token; passing it lets Convex functions read the same
// identity via ctx.auth.getUserIdentity().
export function convexClient(event: RequestEvent): ConvexHttpClient {
  const platformUrl = (event.platform?.env as { PUBLIC_CONVEX_URL?: string } | undefined)
    ?.PUBLIC_CONVEX_URL;
  const url = platformUrl || publicEnv.PUBLIC_CONVEX_URL;
  if (!url) throw new Error("PUBLIC_CONVEX_URL is not set");
  const client = new ConvexHttpClient(url);
  const token = event.locals.auth?.accessToken;
  if (token) client.setAuth(token);
  return client;
}

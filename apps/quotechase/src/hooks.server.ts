import type { Handle } from "@sveltejs/kit";
import { getSessionOwner } from "$lib/db";
import type { Env } from "$lib/env";
import { tokenFromCookieHeader } from "$lib/session";

export const handle: Handle = async ({ event, resolve }) => {
  const env = event.platform?.env as Env | undefined;
  event.locals.owner = null;
  if (env) {
    const token = tokenFromCookieHeader(event.request.headers.get("cookie"));
    if (token) {
      try {
        event.locals.owner = await getSessionOwner(env, token);
      } catch (error) {
        console.log(`[session] lookup failed: ${error instanceof Error ? error.message : String(error)}`);
        event.locals.owner = null;
      }
    }
  }
  return resolve(event);
};

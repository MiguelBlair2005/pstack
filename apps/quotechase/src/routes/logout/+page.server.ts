import { redirect } from "@sveltejs/kit";
import { deleteSession } from "$lib/db";
import type { Env } from "$lib/env";
import { SESSION_COOKIE, tokenFromCookieHeader } from "$lib/session";
import type { Actions } from "./$types";

export const actions: Actions = {
  default: async (event) => {
    const env = event.platform?.env as Env | undefined;
    const token = tokenFromCookieHeader(event.request.headers.get("cookie"));
    if (env && token) await deleteSession(env, token);
    event.cookies.delete(SESSION_COOKIE, { path: "/" });
    redirect(303, "/login");
  },
};

import { fail, redirect } from "@sveltejs/kit";
import { countOwners, createOwner, createSession } from "$lib/db";
import { hashPassword } from "$lib/crypto";
import type { Env } from "$lib/env";
import { sessionCookie } from "$lib/session";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  const env = event.platform?.env as Env;
  if ((await countOwners(env)) > 0) redirect(303, "/login");
  if (event.locals.owner) redirect(303, "/");
  return {};
};

export const actions: Actions = {
  default: async (event) => {
    const env = event.platform?.env as Env;
    if ((await countOwners(env)) > 0) redirect(303, "/login");
    const data = await event.request.formData();
    const email = String(data.get("email") ?? "").trim().toLowerCase();
    const name = String(data.get("name") ?? "").trim();
    const password = String(data.get("password") ?? "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(400, { error: "Enter a valid email." });
    if (password.length < 8) return fail(400, { error: "Password must be at least 8 characters." });
    const owner = await createOwner(env, {
      email,
      name,
      passwordHash: await hashPassword(password),
    });
    const token = await createSession(env, owner.id);
    const secure = event.url.protocol === "https:";
    event.cookies.set("qc_session", token, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30,
      secure,
    });
    void sessionCookie;
    redirect(303, "/");
  },
};

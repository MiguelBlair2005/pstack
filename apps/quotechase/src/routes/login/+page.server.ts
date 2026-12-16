import { fail, redirect } from "@sveltejs/kit";
import { countOwners, createSession, getOwnerByEmail } from "$lib/db";
import { verifyPassword } from "$lib/crypto";
import type { Env } from "$lib/env";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  const env = event.platform?.env as Env;
  if ((await countOwners(env)) === 0) redirect(303, "/setup");
  if (event.locals.owner) redirect(303, "/");
  return {};
};

export const actions: Actions = {
  default: async (event) => {
    const env = event.platform?.env as Env;
    const data = await event.request.formData();
    const email = String(data.get("email") ?? "").trim().toLowerCase();
    const password = String(data.get("password") ?? "");
    const owner = await getOwnerByEmail(env, email);
    if (!owner || !(await verifyPassword(password, owner.password_hash))) {
      return fail(400, { error: "Email or password is wrong." });
    }
    const token = await createSession(env, owner.id);
    event.cookies.set("qc_session", token, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 30,
      secure: event.url.protocol === "https:",
    });
    redirect(303, "/");
  },
};

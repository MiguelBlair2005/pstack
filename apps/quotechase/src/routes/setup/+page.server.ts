import { redirect } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";

// One entry point. WorkOS creates the account on first sign in, so a separate
// sign up page only confuses people.
export const load: PageServerLoad = async (event) => {
  if (event.locals.owner) redirect(303, "/");
  redirect(303, "/login");
};

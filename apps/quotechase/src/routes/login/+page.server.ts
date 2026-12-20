import { redirect } from "@sveltejs/kit";
import { signInResponse } from "$lib/auth";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  if (event.locals.owner) redirect(303, "/");
  return {};
};

export const actions: Actions = {
  default: async (event) => {
    return signInResponse(event, "/");
  },
};

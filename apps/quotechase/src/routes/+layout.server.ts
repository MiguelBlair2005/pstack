import { countOwners } from "$lib/db";
import type { Env } from "$lib/env";
import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async (event) => {
  const env = event.platform?.env as Env | undefined;
  let hasOwner = false;
  if (env) {
    try {
      hasOwner = (await countOwners(env)) > 0;
    } catch {
      hasOwner = false;
    }
  }
  const owner = event.locals.owner;
  return {
    owner: owner ? { email: owner.email, name: owner.name } : null,
    hasOwner,
  };
};

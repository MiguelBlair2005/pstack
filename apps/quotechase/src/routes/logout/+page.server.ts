import { signOut } from "$lib/auth";
import type { Actions } from "./$types";

export const actions: Actions = {
  default: async (event) => {
    return signOut(event);
  },
};

import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async (event) => {
  const owner = event.locals.owner;
  return {
    owner: owner
      ? { email: owner.email || owner.fromEmail || owner.name || "owner", name: owner.name }
      : null,
    hasOwner: owner !== null,
  };
};

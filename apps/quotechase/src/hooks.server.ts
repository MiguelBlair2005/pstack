import type { Handle } from "@sveltejs/kit";
import { handleAuth } from "$lib/auth";

export const handle: Handle = handleAuth;

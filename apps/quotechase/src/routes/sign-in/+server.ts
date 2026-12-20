import { signInResponse } from "$lib/auth";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  return signInResponse(event, "/");
};

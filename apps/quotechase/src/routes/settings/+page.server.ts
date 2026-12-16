import { fail, redirect } from "@sveltejs/kit";
import { getOwnerById, updateOwnerSettings } from "$lib/db";
import { isValidEmail } from "$lib/domain";
import type { Env } from "$lib/env";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  if (!event.locals.owner) redirect(303, "/login");
  const owner = event.locals.owner;
  return {
    fromName: owner.from_name,
    fromEmail: owner.from_email,
    hasResendKey: owner.resend_api_key.length > 0,
    resendKeyLast4: owner.resend_api_key ? owner.resend_api_key.slice(-4) : "",
  };
};

export const actions: Actions = {
  default: async (event) => {
    const env = event.platform?.env as Env;
    if (!event.locals.owner) redirect(303, "/login");
    const data = await event.request.formData();
    const resendApiKey = String(data.get("resend_api_key") ?? "").trim();
    const fromName = String(data.get("from_name") ?? "").trim();
    const fromEmail = String(data.get("from_email") ?? "").trim();
    if (fromEmail && !isValidEmail(fromEmail)) return fail(400, { error: "From email is not valid." });
    const clearKey = String(data.get("clear_key") ?? "") === "1";
    if (clearKey) {
      await updateOwnerSettings(env, event.locals.owner.id, {
        resendApiKey: "",
        fromName,
        fromEmail,
      });
    } else if (resendApiKey) {
      await updateOwnerSettings(env, event.locals.owner.id, { resendApiKey, fromName, fromEmail });
    } else {
      await updateOwnerSettings(env, event.locals.owner.id, { fromName, fromEmail });
    }
    const owner = await getOwnerById(env, event.locals.owner.id);
    return { saved: true, hasResendKey: !!owner?.resend_api_key };
  },
};

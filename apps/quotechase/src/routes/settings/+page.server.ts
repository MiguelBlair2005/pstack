import { fail, redirect } from "@sveltejs/kit";
import { api } from "../../../convex/_generated/api";
import { convexClient } from "$lib/convex";
import { isValidEmail } from "$lib/domain";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  if (!event.locals.owner) redirect(303, "/login");
  const owner = event.locals.owner;
  const plan = await convexClient(event).query(api.subscriptions.myPlan, {});
  return {
    fromName: owner.fromName,
    fromEmail: owner.fromEmail,
    hasResendKey: owner.resendApiKey.length > 0,
    resendKeyLast4: owner.resendApiKey ? owner.resendApiKey.slice(-4) : "",
    plan: plan
      ? { status: plan.status, productId: plan.productId, currentPeriodEnd: plan.currentPeriodEnd }
      : null,
  };
};

export const actions: Actions = {
  default: async (event) => {
    if (!event.locals.owner) redirect(303, "/login");
    const client = convexClient(event);
    const data = await event.request.formData();
    const resendApiKey = String(data.get("resend_api_key") ?? "").trim();
    const fromName = String(data.get("from_name") ?? "").trim();
    const fromEmail = String(data.get("from_email") ?? "").trim();
    if (fromEmail && !isValidEmail(fromEmail)) return fail(400, { error: "From email is not valid." });
    const clearKey = String(data.get("clear_key") ?? "") === "1";
    const { hasResendKey } = await client.mutation(api.owners.updateSettings, {
      resendApiKey: clearKey ? "" : resendApiKey || undefined,
      fromName,
      fromEmail,
    });
    return { saved: true, hasResendKey };
  },
};

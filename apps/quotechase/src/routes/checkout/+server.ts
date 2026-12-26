import { redirect } from "@sveltejs/kit";
import { env } from "$env/dynamic/private";
import { requireUser } from "$lib/auth";
import { polarApiBaseUrl } from "$lib/polar";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  requireUser(event);

  const token = env.POLAR_ACCESS_TOKEN;
  const organizationId = env.POLAR_ORGANIZATION_ID;
  const productId = env.POLAR_PRODUCT_SOLO_ID;
  if (!token || !organizationId || !productId) {
    return new Response("Polar is not configured", { status: 503 });
  }

  const response = await fetch(`${polarApiBaseUrl(env)}/v1/checkouts/`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      organization_id: organizationId,
      products: [productId],
      success_url: `${env.QUOTECHASE_BASE_URL?.replace(/\/$/, "") || event.url.origin}/?checkout=success`,
    }),
  });
  const text = await response.text();
  if (!response.ok) {
    console.log(`[polar] checkout failed (${response.status}): ${text.slice(0, 300)}`);
    return new Response("Polar checkout failed", { status: 502 });
  }
  let checkout: { url?: string };
  try {
    checkout = JSON.parse(text) as { url?: string };
  } catch {
    console.log(`[polar] checkout response was not JSON: ${text.slice(0, 300)}`);
    return new Response("Polar checkout failed", { status: 502 });
  }
  if (!checkout.url) {
    console.log("[polar] checkout response had no url");
    return new Response("Polar checkout failed", { status: 502 });
  }
  redirect(303, checkout.url);
};

import arcjet, { detectBot, fixedWindow, shield } from "@arcjet/sveltekit";
import { env } from "$env/dynamic/private";
import type { RequestEvent } from "@sveltejs/kit";

// The accept link is the customer's money moment, so a false bot block costs a
// deal. Abuse there is covered by the rate limit and shield, and the bot rule
// only logs. Checkout sits behind owner login, so it keeps the live bot block.
function rules(botMode: "LIVE" | "DRY_RUN") {
  return [
    shield({ mode: "LIVE" }),
    detectBot({ mode: botMode, allow: ["CATEGORY:SEARCH_ENGINE"] }),
    fixedWindow({ mode: "LIVE", window: "1m", max: 20 }),
  ];
}

const acceptGuard = arcjet({ key: env.ARCJET_KEY ?? "", rules: rules("DRY_RUN") });
const checkoutGuard = arcjet({ key: env.ARCJET_KEY ?? "", rules: rules("LIVE") });

export function isProtectedPath(pathname: string): boolean {
  return pathname.startsWith("/accept/") || pathname === "/checkout" || pathname.startsWith("/checkout/");
}

function deniedPage(title: string, message: string, status: number): Response {
  return new Response(
    `<!doctype html><html lang="en" class="dark"><head><meta charset="utf-8"><title>${title}</title>
<style>body{font-family:system-ui,sans-serif;background:#121212;color:#e6e6e6;margin:0;padding:40px}
a{color:#81c784}</style></head>
<body><h1>${title}</h1><p>${message}</p><p><a href="/">Go to QuoteChase</a></p></body></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8" } },
  );
}

// Returns a response when the request must stop, or null to let it through.
export async function protectPublic(event: RequestEvent): Promise<Response | null> {
  if (!env.ARCJET_KEY) return null;
  const guard = event.url.pathname.startsWith("/accept/") ? acceptGuard : checkoutGuard;
  let decision;
  try {
    decision = await guard.protect(event, { requested: 1 });
  } catch (error) {
    // Fail open: an Arcjet outage must never block a customer's accept link.
    console.log(
      `[arcjet] protect failed, allowing request: ${error instanceof Error ? error.message : String(error)}`,
    );
    return null;
  }
  if (decision.isDenied()) {
    if (decision.reason.isRateLimit()) {
      return deniedPage(
        "Too many requests",
        "You are sending requests faster than this page allows. Wait a minute, then try again.",
        429,
      );
    }
    if (decision.reason.isBot()) {
      return deniedPage("Automated request blocked", "This request looked automated. Open the link in your browser.", 403);
    }
    return deniedPage("Request blocked", "This request was blocked for security reasons.", 403);
  }
  return null;
}

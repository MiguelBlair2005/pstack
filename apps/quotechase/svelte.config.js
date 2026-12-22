import adapter from "@sveltejs/adapter-vercel";

/** @type {import('@sveltejs/kit').Config} */
const config = {
  kit: {
    adapter: adapter(),
    csp: {
      // SvelteKit adds a nonce to its own inline scripts in "auto" mode.
      mode: "auto",
      directives: {
        "default-src": ["self"],
        "script-src": ["self"],
        // Inline style attributes cannot carry a nonce, and the UI uses them.
        "style-src": ["self", "unsafe-inline"],
        "img-src": ["self", "data:"],
        "font-src": ["self"],
        // The browser Sentry SDK posts to the US ingest host.
        "connect-src": ["self", "https://o4512641575092224.ingest.us.sentry.io"],
        "object-src": ["none"],
        "base-uri": ["self"],
        // Sign in and sign up post here, then redirect to WorkOS. Chrome checks
        // the redirect target against form-action, so WorkOS must be allowed.
        "form-action": [
          "self",
          "https://api.workos.com",
          "https://signin.workos.com",
          "https://grounded-silence-73-staging.authkit.app",
        ],
        "frame-ancestors": ["none"],
      },
    },
  },
};

export default config;

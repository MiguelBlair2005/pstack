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
        "form-action": ["self"],
        "frame-ancestors": ["none"],
      },
    },
  },
};

export default config;

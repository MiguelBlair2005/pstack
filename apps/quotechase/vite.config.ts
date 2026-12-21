import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import { defineConfig } from "vite";

// Upload runs only where the Vercel build provides an auth token, so local
// builds keep working without secrets.
const authToken = process.env.SENTRY_AUTH_TOKEN;

export default defineConfig({
  build: {
    // "hidden" emits maps without the sourceMappingURL comment, so they are
    // never served to browsers, and the Sentry plugin deletes them after upload.
    sourcemap: authToken ? "hidden" : false,
  },
  plugins: [
    tailwindcss(),
    sveltekit(),
    ...(authToken
      ? [
          sentryVitePlugin({
            org: process.env.SENTRY_ORG,
            project: process.env.SENTRY_PROJECT,
            authToken,
            sourcemaps: { filesToDeleteAfterUpload: [".vercel/output/**/*.map"] },
            telemetry: false,
          }),
        ]
      : []),
  ],
});

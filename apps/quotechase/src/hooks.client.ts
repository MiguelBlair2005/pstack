import * as Sentry from "@sentry/sveltekit";
import { env } from "$env/dynamic/public";

Sentry.init({
  dsn: env.PUBLIC_SENTRY_DSN,
  tracesSampleRate: env.PUBLIC_SENTRY_TRACES_SAMPLE_RATE
    ? Number(env.PUBLIC_SENTRY_TRACES_SAMPLE_RATE)
    : 1.0,
});

// The client bundle exports no sentryHandle; error capture is the client hook.
export const handleError = Sentry.handleErrorWithSentry();

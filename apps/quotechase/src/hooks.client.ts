import * as Sentry from "@sentry/sveltekit";
import { env } from "$env/dynamic/public";

Sentry.init({
  dsn: env.PUBLIC_SENTRY_DSN,
  tracesSampleRate: env.PUBLIC_SENTRY_TRACES_SAMPLE_RATE
    ? Number(env.PUBLIC_SENTRY_TRACES_SAMPLE_RATE)
    : 1.0,
});

export const handle = Sentry.sentryHandle();
export const handleError = Sentry.handleErrorWithSentry();

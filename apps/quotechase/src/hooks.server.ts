import * as Sentry from "@sentry/sveltekit";
import { sequence } from "@sveltejs/kit/hooks";
import { env } from "$env/dynamic/private";
import { handleAuth } from "$lib/auth";

Sentry.init({
  dsn: env.SENTRY_DSN,
  tracesSampleRate: env.SENTRY_TRACES_SAMPLE_RATE
    ? Number(env.SENTRY_TRACES_SAMPLE_RATE)
    : 1.0,
});

export const handle = sequence(Sentry.sentryHandle(), handleAuth);
export const handleError = Sentry.handleErrorWithSentry();

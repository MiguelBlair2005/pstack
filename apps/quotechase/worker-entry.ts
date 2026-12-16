import handler from "./.svelte-kit/cloudflare/_worker.js";
import { runDueChases } from "./src/lib/cron.ts";
import type { Env } from "./src/lib/env.ts";

export default {
  fetch: (request: Request, env: Env, ctx: ExecutionContext) =>
    handler.fetch(request, env, ctx),
  scheduled: (event: ScheduledEvent, env: Env, ctx: ExecutionContext) => {
    ctx.waitUntil(
      runDueChases(env).catch((error: unknown) => {
        console.log(
          `QUOTECHASE_CRON_ERROR ${error instanceof Error ? error.message : String(error)}`,
        );
      }),
    );
    void event;
  },
};

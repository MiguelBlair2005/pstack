import type { Owner } from "$lib/db";
import type { Env } from "$lib/env";

declare global {
  namespace App {
    interface Error {}
    interface Locals {
      owner: Owner | null;
    }
    interface PageData {
      owner: { email: string; name: string } | null;
      hasOwner: boolean;
    }
    interface PageState {}
    interface Platform {
      env: Env;
      ctx: ExecutionContext;
      caches: CacheStorage;
      cf?: IncomingRequestCfProperties;
    }
  }
}

export {};

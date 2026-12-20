import type { Owner } from "$lib/convex";
import type { Env } from "$lib/env";
import type { AuthKitAuth } from "$lib/auth";

declare global {
  namespace App {
    interface Error {}
    interface Locals {
      owner: Owner | null;
      auth: AuthKitAuth;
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

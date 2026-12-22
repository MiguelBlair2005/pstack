/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as config from "../config.js";
import type * as cron from "../cron.js";
import type * as crons from "../crons.js";
import type * as crypto from "../crypto.js";
import type * as domain from "../domain.js";
import type * as email from "../email.js";
import type * as owners from "../owners.js";
import type * as quotes from "../quotes.js";
import type * as sends from "../sends.js";
import type * as subscriptions from "../subscriptions.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  config: typeof config;
  cron: typeof cron;
  crons: typeof crons;
  crypto: typeof crypto;
  domain: typeof domain;
  email: typeof email;
  owners: typeof owners;
  quotes: typeof quotes;
  sends: typeof sends;
  subscriptions: typeof subscriptions;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};

import {
  redirect,
  type CookieSerializeOptions,
  type Handle,
  type RequestEvent,
} from "@sveltejs/kit";
import {
  configure,
  CookieSessionStorage,
  createAuthService,
  type AuthKitConfig,
  type HeadersBag,
} from "@workos/authkit-session";
import { convexClient } from "$lib/convex";
import { api } from "../../convex/_generated/api";
import type { Env } from "$lib/env";
import { env as privateEnv } from "$env/dynamic/private";

export interface SessionUser {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  name: string;
}

export interface AuthKitAuth {
  user: SessionUser | null;
  organizationId?: string | null;
  role?: string | null;
  permissions?: string[];
  sessionId?: string;
  accessToken?: string;
}

// The SvelteKit wrapper package imports node:async_hooks, which the Worker
// runtime rejected without a nodejs_compat flag when this ran on Cloudflare.
// The session core it wraps is runtime portable, so this module adapts it to
// SvelteKit directly.
// This is still the only module that imports WorkOS.
class SvelteKitStorage extends CookieSessionStorage<Request, Headers> {
  async getCookie(request: Request, name: string): Promise<string | null> {
    const header = request.headers.get("cookie");
    if (!header) return null;
    for (const part of header.split(";")) {
      const trimmed = part.trim();
      const eq = trimmed.indexOf("=");
      if (eq < 0) continue;
      if (trimmed.slice(0, eq) !== name) continue;
      const raw = trimmed.slice(eq + 1);
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
    return null;
  }
}

type Service = ReturnType<typeof createService>;

function createService() {
  return createAuthService<Request, Headers>({
    sessionStorageFactory: (config: AuthKitConfig) => new SvelteKitStorage(config),
  });
}

function configFor(env: Env | undefined, origin: string): AuthKitConfig {
  const pick = (key: keyof Env & string) =>
    env?.[key]?.trim() || (privateEnv[key] as string | undefined)?.trim() || "";
  return {
    clientId: pick("WORKOS_CLIENT_ID"),
    apiKey: pick("WORKOS_API_KEY"),
    redirectUri: pick("WORKOS_REDIRECT_URI") || `${origin}/callback`,
    cookiePassword: pick("WORKOS_COOKIE_PASSWORD"),
    apiHttps: true,
    cookieMaxAge: 60 * 60 * 24 * 400,
    cookieName: "wos-session",
    cookieSameSite: "lax",
  };
}

let cachedKey = "";
let cachedService: Service | null = null;

function serviceFor(event: RequestEvent): Service {
  const env = event.platform?.env as Env | undefined;
  const config = configFor(env, event.url.origin);
  const key = JSON.stringify(config);
  if (key !== cachedKey) {
    cachedKey = key;
    configure(config);
    cachedService = createService();
  }
  return cachedService as Service;
}

function appendHeaders(target: Headers, bag: HeadersBag | undefined): void {
  if (!bag) return;
  for (const [name, value] of Object.entries(bag)) {
    const values = Array.isArray(value) ? value : [value];
    for (const v of values) target.append(name, v);
  }
}

function userName(user: {
  firstName?: string | null;
  lastName?: string | null;
  email: string;
}): string {
  const parts = [user.firstName, user.lastName].filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : user.email;
}

export function getSessionUser(event: RequestEvent): SessionUser | null {
  return event.locals.auth?.user ?? null;
}

export function requireUser(event: RequestEvent): SessionUser {
  const user = getSessionUser(event);
  if (!user) redirect(303, "/login");
  return user;
}

async function populateOwner(event: RequestEvent): Promise<void> {
  event.locals.owner = null;
  const user = getSessionUser(event);
  if (!user || !event.locals.auth?.accessToken) return;
  try {
    event.locals.owner = await convexClient(event).mutation(api.owners.ensureOwner, {
      name: user.firstName || user.lastName ? user.name : "",
    });
  } catch (error) {
    console.log(
      `[auth] owner mapping failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    event.locals.owner = null;
  }
}

const emptyAuth: AuthKitAuth = { user: null, organizationId: null, role: null, permissions: [] };

export const handleAuth: Handle = async ({ event, resolve }) => {
  event.locals.owner = null;
  event.locals.auth = emptyAuth;
  let refreshed: HeadersBag | undefined;
  try {
    const service = serviceFor(event);
    const { auth, refreshedSessionData } = await service.withAuth(event.request);
    if (auth.user) {
      const name = userName(auth.user);
      event.locals.auth = {
        user: {
          id: auth.user.id,
          email: auth.user.email,
          firstName: auth.user.firstName ?? null,
          lastName: auth.user.lastName ?? null,
          name,
        },
        organizationId: auth.organizationId ?? null,
        role: auth.role ?? null,
        permissions: auth.permissions ?? [],
        sessionId: auth.sessionId,
        accessToken: auth.accessToken,
      };
      await populateOwner(event);
    }
    if (refreshedSessionData) {
      const saved = await service.saveSession(undefined, refreshedSessionData);
      refreshed = saved.headers;
    }
  } catch (error) {
    console.log(
      `[auth] session check failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    event.locals.auth = emptyAuth;
    event.locals.owner = null;
  }
  const response = await resolve(event);
  appendHeaders(response.headers, refreshed);
  return response;
};

export async function handleCallback(event: RequestEvent): Promise<Response> {
  const service = serviceFor(event);
  const code = event.url.searchParams.get("code") ?? "";
  const state = event.url.searchParams.get("state") ?? undefined;
  const oauthError = event.url.searchParams.get("error");
  if (oauthError || !code) redirect(303, "/login");
  try {
    const result = await service.handleCallback(event.request, new Headers(), {
      code,
      state,
    });
    const headers = new Headers({ Location: result.returnPathname || "/" });
    appendHeaders(headers, result.headers);
    return new Response(null, { status: 302, headers });
  } catch (error) {
    console.log(
      `[auth] callback failed: ${error instanceof Error ? error.message : String(error)}`,
    );
    redirect(303, "/login");
  }
}

export async function signInResponse(
  event: RequestEvent,
  returnTo = "/",
): Promise<never> {
  return authUrlRedirect(event, "createSignIn", returnTo);
}

export async function signUpResponse(
  event: RequestEvent,
  returnTo = "/",
): Promise<never> {
  return authUrlRedirect(event, "createSignUp", returnTo);
}

function applySetCookies(event: RequestEvent, bag: HeadersBag | undefined): void {
  if (!bag) return;
  const raw = bag["Set-Cookie"] ?? bag["set-cookie"];
  const values = raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
  for (const header of values) {
    const parts = header.split(";");
    const first = parts[0];
    const eq = first.indexOf("=");
    if (eq < 0) continue;
    const name = first.slice(0, eq).trim();
    const value = first.slice(eq + 1).trim();
    const options: CookieSerializeOptions = { path: "/" };
    for (const part of parts.slice(1)) {
      const trimmed = part.trim();
      const attrEq = trimmed.indexOf("=");
      const attrName = (attrEq < 0 ? trimmed : trimmed.slice(0, attrEq)).toLowerCase();
      const attrValue = attrEq < 0 ? "" : trimmed.slice(attrEq + 1).trim();
      if (attrName === "path") options.path = attrValue;
      else if (attrName === "domain") options.domain = attrValue;
      else if (attrName === "max-age") options.maxAge = Number(attrValue);
      else if (attrName === "expires") options.expires = new Date(attrValue);
      else if (attrName === "httponly") options.httpOnly = true;
      else if (attrName === "secure") options.secure = true;
      else if (attrName === "samesite") {
        const v = attrValue.toLowerCase();
        if (v === "lax" || v === "strict" || v === "none") options.sameSite = v;
      }
    }
    event.cookies.set(name, value, options);
  }
}

async function authUrlRedirect(
  event: RequestEvent,
  method: "createSignIn" | "createSignUp",
  returnTo: string,
): Promise<never> {
  const service = serviceFor(event);
  const { url, headers } = await service[method](undefined, {
    returnPathname: returnTo,
  });
  applySetCookies(event, headers);
  redirect(302, url);
}

export async function signOut(event: RequestEvent): Promise<never> {
  const sessionId = event.locals.auth?.sessionId;
  if (sessionId) {
    try {
      const service = serviceFor(event);
      const result = await service.signOut(sessionId, { returnTo: "/login" });
      applySetCookies(event, result.headers);
      void result.logoutUrl;
    } catch (error) {
      console.log(
        `[auth] sign out failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  event.cookies.delete("wos-session", { path: "/" });
  event.cookies.delete("qc_session", { path: "/" });
  redirect(303, "/login");
}

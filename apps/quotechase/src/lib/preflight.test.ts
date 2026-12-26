import { describe, expect, test } from "bun:test";
import { checkPreflight } from "./preflight";

const BASE = "https://quotechase.example.com";

function completeVercel(): Record<string, string> {
  return {
    WORKOS_CLIENT_ID: "client_test_123",
    WORKOS_API_KEY: "sk_test_SECRETVALUE123",
    WORKOS_COOKIE_PASSWORD: "cookie-secret-SECRETVALUE123",
    WORKOS_REDIRECT_URI: `${BASE}/callback`,
    PUBLIC_CONVEX_URL: "https://agreeable-toad-988.convex.cloud",
    ARCJET_KEY: "aj_test_SECRETVALUE123",
    QUOTECHASE_BASE_URL: BASE,
    POLAR_ACCESS_TOKEN: "polar_oat_SECRETVALUE123",
    POLAR_ORGANIZATION_ID: "org_test_123",
    POLAR_PRODUCT_SOLO_ID: "prod_test_123",
    POLAR_WEBHOOK_SECRET: "whsec_SECRETVALUE123",
    SENTRY_DSN: "https://public@sentry.example.com/1",
    PUBLIC_SENTRY_DSN: "https://public@sentry.example.com/1",
  };
}

function completeConvex(): Record<string, string> {
  return {
    WORKOS_CLIENT_ID: "client_test_123",
    QUOTECHASE_TOKEN_SECRET: "token-secret-SECRETVALUE123",
    QUOTECHASE_BASE_URL: BASE,
    POLAR_WEBHOOK_SECRET: "whsec_SECRETVALUE123",
    QUOTECHASE_DRY_RUN: "1",
  };
}

describe("checkPreflight", () => {
  test("complete sandbox env passes with only the dry-run warning", () => {
    const report = checkPreflight({ vercel: completeVercel(), convex: completeConvex() });
    expect(report.ok).toBe(true);
    expect(report.polarMode).toBe("sandbox");
    expect(report.errors).toEqual([]);
    expect(report.warnings.join("\n")).toContain("QUOTECHASE_DRY_RUN=1");
  });

  test("missing variables are named by side and value never leaks", () => {
    const vercel = completeVercel();
    delete vercel.POLAR_ACCESS_TOKEN;
    const convex = completeConvex();
    delete convex.QUOTECHASE_TOKEN_SECRET;
    const report = checkPreflight({ vercel, convex });
    expect(report.ok).toBe(false);
    expect(report.errors).toContain("vercel POLAR_ACCESS_TOKEN is missing or empty");
    expect(report.errors).toContain("convex QUOTECHASE_TOKEN_SECRET is missing or empty");
    expect(JSON.stringify(report)).not.toContain("SECRETVALUE123");
    expect(JSON.stringify(report)).not.toContain("client_test_123");
  });

  test("empty and whitespace values count as missing", () => {
    const vercel = completeVercel();
    vercel.ARCJET_KEY = "   ";
    const report = checkPreflight({ vercel, convex: completeConvex() });
    expect(report.errors).toContain("vercel ARCJET_KEY is missing or empty");
  });

  test("shared values must match across vercel and convex", () => {
    const convex = completeConvex();
    convex.POLAR_WEBHOOK_SECRET = "whsec_other";
    convex.WORKOS_CLIENT_ID = "client_other";
    convex.QUOTECHASE_BASE_URL = "https://other.example.com";
    const report = checkPreflight({ vercel: completeVercel(), convex });
    expect(report.ok).toBe(false);
    expect(report.errors.some((e) => e.startsWith("POLAR_WEBHOOK_SECRET differs"))).toBe(true);
    expect(report.errors.some((e) => e.startsWith("WORKOS_CLIENT_ID differs"))).toBe(true);
    expect(report.errors.some((e) => e.startsWith("QUOTECHASE_BASE_URL differs"))).toBe(true);
  });

  test("base url trailing slash does not count as a mismatch", () => {
    const convex = completeConvex();
    convex.QUOTECHASE_BASE_URL = `${BASE}/`;
    const report = checkPreflight({ vercel: completeVercel(), convex });
    expect(report.errors.some((e) => e.startsWith("QUOTECHASE_BASE_URL differs"))).toBe(false);
  });

  test("redirect uri must be a callback URL on the base origin", () => {
    const wrongPath = completeVercel();
    wrongPath.WORKOS_REDIRECT_URI = `${BASE}/login`;
    expect(checkPreflight({ vercel: wrongPath, convex: completeConvex() }).errors).toContain(
      "vercel WORKOS_REDIRECT_URI does not end at /callback",
    );

    const wrongOrigin = completeVercel();
    wrongOrigin.WORKOS_REDIRECT_URI = "https://other.example.com/callback";
    expect(checkPreflight({ vercel: wrongOrigin, convex: completeConvex() }).errors).toContain(
      "vercel WORKOS_REDIRECT_URI origin does not match QUOTECHASE_BASE_URL",
    );

    const invalid = completeVercel();
    invalid.WORKOS_REDIRECT_URI = "not a url";
    expect(checkPreflight({ vercel: invalid, convex: completeConvex() }).errors).toContain(
      "vercel WORKOS_REDIRECT_URI is not a valid URL",
    );
  });

  test("live mode conflicts with a sandbox base url and the reverse", () => {
    const liveVsSandbox = completeVercel();
    liveVsSandbox.POLAR_ENV = "live";
    liveVsSandbox.POLAR_API_BASE_URL = "https://sandbox-api.polar.sh";
    const a = checkPreflight({ vercel: liveVsSandbox, convex: completeConvex() });
    expect(a.polarMode).toBe("sandbox");
    expect(a.errors).toContain("POLAR_ENV selects live but POLAR_API_BASE_URL points at the sandbox API");

    const sandboxVsLive = completeVercel();
    sandboxVsLive.POLAR_ENV = "sandbox";
    sandboxVsLive.POLAR_API_BASE_URL = "https://api.polar.sh/";
    const b = checkPreflight({ vercel: sandboxVsLive, convex: completeConvex() });
    expect(b.polarMode).toBe("live");
    expect(b.errors).toContain("POLAR_ENV selects sandbox but POLAR_API_BASE_URL points at the live API");
  });

  test("polar mode derives from POLAR_ENV alone when no base url is set", () => {
    const live = completeVercel();
    live.POLAR_ENV = "production";
    expect(checkPreflight({ vercel: live, convex: completeConvex() }).polarMode).toBe("live");

    const unknown = completeVercel();
    unknown.POLAR_ENV = "staging";
    const report = checkPreflight({ vercel: unknown, convex: completeConvex() });
    expect(report.polarMode).toBe("sandbox");
    expect(report.warnings.join("\n")).toContain("POLAR_ENV is not live, production, or sandbox");
  });

  test("custom polar base url warns instead of guessing the mode", () => {
    const vercel = completeVercel();
    vercel.POLAR_API_BASE_URL = "https://proxy.example.com/polar";
    const report = checkPreflight({ vercel, convex: completeConvex() });
    expect(report.polarMode).toBe("custom");
    expect(report.warnings.join("\n")).toContain("custom endpoint");
  });

  test("dry run warnings cover unset and unexpected values", () => {
    const unset = completeConvex();
    delete unset.QUOTECHASE_DRY_RUN;
    expect(checkPreflight({ vercel: completeVercel(), convex: unset }).warnings.join("\n")).toContain(
      "QUOTECHASE_DRY_RUN is not set; chase sends are live",
    );

    const weird = completeConvex();
    weird.QUOTECHASE_DRY_RUN = "yes";
    expect(checkPreflight({ vercel: completeVercel(), convex: weird }).warnings.join("\n")).toContain(
      "QUOTECHASE_DRY_RUN is not 0 or 1",
    );
  });

  test("missing sentry dsn warns but does not fail", () => {
    const vercel = completeVercel();
    delete vercel.SENTRY_DSN;
    delete vercel.PUBLIC_SENTRY_DSN;
    const report = checkPreflight({ vercel, convex: completeConvex() });
    expect(report.ok).toBe(true);
    expect(report.warnings.join("\n")).toContain("vercel SENTRY_DSN is not set");
  });
});

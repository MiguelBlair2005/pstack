export interface PreflightInput {
  vercel: Record<string, string | undefined>;
  convex: Record<string, string | undefined>;
}

export type PolarMode = "sandbox" | "live" | "custom";

export interface PreflightReport {
  ok: boolean;
  polarMode: PolarMode;
  errors: string[];
  warnings: string[];
}

const SANDBOX_API = "https://sandbox-api.polar.sh";
const LIVE_API = "https://api.polar.sh";

const VERCEL_REQUIRED = [
  "WORKOS_CLIENT_ID",
  "WORKOS_API_KEY",
  "WORKOS_COOKIE_PASSWORD",
  "WORKOS_REDIRECT_URI",
  "PUBLIC_CONVEX_URL",
  "ARCJET_KEY",
  "QUOTECHASE_BASE_URL",
  "POLAR_ACCESS_TOKEN",
  "POLAR_ORGANIZATION_ID",
  "POLAR_PRODUCT_SOLO_ID",
  "POLAR_WEBHOOK_SECRET",
] as const;

const VERCEL_OPTIONAL = ["SENTRY_DSN", "PUBLIC_SENTRY_DSN"] as const;

const CONVEX_REQUIRED = [
  "WORKOS_CLIENT_ID",
  "QUOTECHASE_TOKEN_SECRET",
  "QUOTECHASE_BASE_URL",
  "POLAR_WEBHOOK_SECRET",
] as const;

function present(value: string | undefined): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

function trimmed(value: string | undefined): string {
  return value?.trim() ?? "";
}

function withoutTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

// Go-live env check over plain records. Issue strings name variables and
// sides only. Values never appear in the report, so it is safe to paste into
// issues, logs, and chat.
export function checkPreflight(input: PreflightInput): PreflightReport {
  const { vercel, convex } = input;
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const name of VERCEL_REQUIRED) {
    if (!present(vercel[name])) errors.push(`vercel ${name} is missing or empty`);
  }
  for (const name of CONVEX_REQUIRED) {
    if (!present(convex[name])) errors.push(`convex ${name} is missing or empty`);
  }
  for (const name of VERCEL_OPTIONAL) {
    if (!present(vercel[name])) warnings.push(`vercel ${name} is not set; error reporting is off without it`);
  }

  if (
    present(vercel.POLAR_WEBHOOK_SECRET) &&
    present(convex.POLAR_WEBHOOK_SECRET) &&
    trimmed(vercel.POLAR_WEBHOOK_SECRET) !== trimmed(convex.POLAR_WEBHOOK_SECRET)
  ) {
    errors.push("POLAR_WEBHOOK_SECRET differs between vercel and convex; Polar fulfillment will fail");
  }
  if (
    present(vercel.WORKOS_CLIENT_ID) &&
    present(convex.WORKOS_CLIENT_ID) &&
    trimmed(vercel.WORKOS_CLIENT_ID) !== trimmed(convex.WORKOS_CLIENT_ID)
  ) {
    errors.push("WORKOS_CLIENT_ID differs between vercel and convex; Convex auth will reject app tokens");
  }
  if (
    present(vercel.QUOTECHASE_BASE_URL) &&
    present(convex.QUOTECHASE_BASE_URL) &&
    withoutTrailingSlash(trimmed(vercel.QUOTECHASE_BASE_URL)) !==
      withoutTrailingSlash(trimmed(convex.QUOTECHASE_BASE_URL))
  ) {
    errors.push("QUOTECHASE_BASE_URL differs between vercel and convex; accept links will point at the wrong host");
  }

  if (present(vercel.WORKOS_REDIRECT_URI)) {
    let redirect: URL | null = null;
    try {
      redirect = new URL(trimmed(vercel.WORKOS_REDIRECT_URI));
    } catch {
      errors.push("vercel WORKOS_REDIRECT_URI is not a valid URL");
    }
    if (redirect) {
      if (redirect.pathname !== "/callback") {
        errors.push("vercel WORKOS_REDIRECT_URI does not end at /callback");
      }
      if (present(vercel.QUOTECHASE_BASE_URL)) {
        try {
          const base = new URL(trimmed(vercel.QUOTECHASE_BASE_URL));
          if (redirect.origin !== base.origin) {
            errors.push("vercel WORKOS_REDIRECT_URI origin does not match QUOTECHASE_BASE_URL");
          }
        } catch {
          errors.push("vercel QUOTECHASE_BASE_URL is not a valid URL");
        }
      }
    }
  }

  const dryRun = trimmed(convex.QUOTECHASE_DRY_RUN);
  if (dryRun === "1") {
    warnings.push("convex QUOTECHASE_DRY_RUN=1; chase sends stay in dry run and never reach Resend");
  } else if (!present(convex.QUOTECHASE_DRY_RUN)) {
    warnings.push("convex QUOTECHASE_DRY_RUN is not set; chase sends are live");
  } else if (dryRun !== "0") {
    warnings.push("convex QUOTECHASE_DRY_RUN is not 0 or 1; sends count as live");
  }

  const explicit = withoutTrailingSlash(trimmed(vercel.POLAR_API_BASE_URL));
  const modeName = trimmed(vercel.POLAR_ENV).toLowerCase();
  const modeIsLive = modeName === "live" || modeName === "production";
  const modeIsSandbox = modeName === "sandbox" || modeName === "";
  let polarMode: PolarMode;
  if (explicit) {
    polarMode = explicit === LIVE_API ? "live" : explicit === SANDBOX_API ? "sandbox" : "custom";
    if (modeIsLive && explicit === SANDBOX_API) {
      errors.push("POLAR_ENV selects live but POLAR_API_BASE_URL points at the sandbox API");
    }
    if (modeIsSandbox && modeName === "sandbox" && explicit === LIVE_API) {
      errors.push("POLAR_ENV selects sandbox but POLAR_API_BASE_URL points at the live API");
    }
    if (polarMode === "custom") {
      warnings.push("vercel POLAR_API_BASE_URL is a custom endpoint; Polar mode cannot be verified from env alone");
    }
  } else {
    polarMode = modeIsLive ? "live" : "sandbox";
    if (!modeIsLive && !modeIsSandbox) {
      warnings.push("vercel POLAR_ENV is not live, production, or sandbox; the sandbox API will be used");
    }
  }

  return { ok: errors.length === 0, polarMode, errors, warnings };
}

export interface PolarEnv {
  POLAR_ENV?: string;
  POLAR_API_BASE_URL?: string;
}

const SANDBOX_API = "https://sandbox-api.polar.sh";
const LIVE_API = "https://api.polar.sh";

// An explicit base URL wins. Otherwise POLAR_ENV selects the mode, and any
// value other than live or production falls back to sandbox, so a typo can
// never point checkout at the live API by accident.
export function polarApiBaseUrl(env: PolarEnv): string {
  const explicit = env.POLAR_API_BASE_URL?.trim().replace(/\/+$/, "");
  if (explicit) return explicit;
  const mode = env.POLAR_ENV?.trim().toLowerCase();
  return mode === "live" || mode === "production" ? LIVE_API : SANDBOX_API;
}

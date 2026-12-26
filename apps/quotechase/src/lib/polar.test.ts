import { describe, expect, test } from "bun:test";
import { polarApiBaseUrl } from "./polar";

const SANDBOX = "https://sandbox-api.polar.sh";
const LIVE = "https://api.polar.sh";

describe("polarApiBaseUrl", () => {
  test("defaults to sandbox with no env", () => {
    expect(polarApiBaseUrl({})).toBe(SANDBOX);
  });

  test("sandbox and unknown modes fall back to sandbox", () => {
    expect(polarApiBaseUrl({ POLAR_ENV: "sandbox" })).toBe(SANDBOX);
    expect(polarApiBaseUrl({ POLAR_ENV: "staging" })).toBe(SANDBOX);
    expect(polarApiBaseUrl({ POLAR_ENV: "" })).toBe(SANDBOX);
  });

  test("live and production modes select the live API", () => {
    expect(polarApiBaseUrl({ POLAR_ENV: "live" })).toBe(LIVE);
    expect(polarApiBaseUrl({ POLAR_ENV: "production" })).toBe(LIVE);
    expect(polarApiBaseUrl({ POLAR_ENV: " Live " })).toBe(LIVE);
  });

  test("explicit base URL wins over the mode and drops trailing slashes", () => {
    expect(polarApiBaseUrl({ POLAR_API_BASE_URL: "https://example.test/api/", POLAR_ENV: "live" })).toBe(
      "https://example.test/api",
    );
    expect(polarApiBaseUrl({ POLAR_API_BASE_URL: "  " })).toBe(SANDBOX);
  });
});

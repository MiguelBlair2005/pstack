import { describe, expect, test } from "bun:test";
import { acceptBaseUrl } from "./links";

describe("acceptBaseUrl", () => {
  test("uses the configured base URL when set", () => {
    expect(acceptBaseUrl("http://[::1]:46239", "https://quotechase-ruddy.vercel.app")).toBe(
      "https://quotechase-ruddy.vercel.app",
    );
  });

  test("strips trailing slashes from the configured value", () => {
    expect(acceptBaseUrl("http://localhost:8787", "https://quotechase.com///")).toBe(
      "https://quotechase.com",
    );
  });

  test("falls back to the request origin when unset or blank", () => {
    expect(acceptBaseUrl("http://localhost:8787")).toBe("http://localhost:8787");
    expect(acceptBaseUrl("http://localhost:8787", "  ")).toBe("http://localhost:8787");
  });
});

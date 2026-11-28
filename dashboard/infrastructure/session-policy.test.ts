import { afterEach, describe, expect, it, vi } from "vitest";

import { sessionCookieOptions } from "./session-policy";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("sessionCookieOptions", () => {
  it("uses Secure cookies in production by default", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SESSION_COOKIE_SECURE", "");
    expect(sessionCookieOptions().secure).toBe(true);
  });

  it("allows an explicit local HTTP override", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SESSION_COOKIE_SECURE", "false");
    expect(sessionCookieOptions().secure).toBe(false);
  });

  it("honours an explicit secure override in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SESSION_COOKIE_SECURE", "true");
    expect(sessionCookieOptions().secure).toBe(true);
  });
});

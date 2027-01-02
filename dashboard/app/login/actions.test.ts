/** Flow 03: login/role-home landing, error mapping and logout cleanup. */

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class ApiError extends Error {
    status: number;
    code: string;

    constructor(message: string, status = 500, code = "UNKNOWN") {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
    }
  }
  return {
    ApiError,
    apiPost: vi.fn(),
    cookies: vi.fn(),
    redirect: vi.fn(),
    store: { set: vi.fn(), delete: vi.fn() },
  };
});

vi.mock("next/headers", () => ({
  cookies: (...args: unknown[]) => mocks.cookies(...args),
}));
vi.mock("next/navigation", () => ({
  redirect: (...args: unknown[]) => mocks.redirect(...args),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.ApiError,
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));

import {
  IDP_TOKEN_COOKIE,
  OIDC_NONCE_COOKIE,
  OIDC_PKCE_COOKIE,
  OIDC_STATE_COOKIE,
} from "@/infrastructure/oidc";
import {
  SESSION_ABSOLUTE_SECONDS,
  SESSION_COOKIE,
  sessionCookieOptions,
} from "@/infrastructure/session-policy";
import {
  INITIAL_LOGIN_FORM_STATE,
  LOGIN_ERROR_COPY,
  type LoginFormState,
} from "@/lib/login";

import { loginAction, logoutAction } from "./actions";

async function captureRedirect(run: () => Promise<unknown>): Promise<string> {
  let target = "";
  vi.mocked(mocks.redirect).mockImplementation((url: unknown) => {
    target = String(url);
    throw new Error("NEXT_REDIRECT");
  });
  await expect(run()).rejects.toThrow("NEXT_REDIRECT");
  return target;
}

function loginForm(phone = "+919812345678", password = "secret") {
  const form = new FormData();
  form.set("phone", phone);
  form.set("password", password);
  return form;
}

function runLogin(
  phone: string,
  password = "secret",
  previous: LoginFormState = INITIAL_LOGIN_FORM_STATE,
) {
  return loginAction(previous, loginForm(phone, password));
}

beforeEach(() => {
  mocks.apiPost.mockReset();
  mocks.cookies.mockReset();
  mocks.cookies.mockResolvedValue(mocks.store);
  mocks.store.set.mockReset();
  mocks.store.delete.mockReset();
  mocks.redirect.mockReset();
});

describe("loginAction (Flow 03)", () => {
  it.each([
    ["reporting_manager", "/queue"],
    ["master_data_admin", "/queue"],
    ["system_admin", "/queue"],
    ["accounts", "/commercial/approvals"],
    ["inventory_user", "/inventory"],
    ["website_admin", "/notifications"],
    ["field_visitor", "/notifications"],
  ])("lands a newly signed-in %s account on %s", async (role, home) => {
    mocks.apiPost.mockResolvedValue({
      access_token: "session-token",
      token_type: "bearer",
      expires_in: 600,
      user: {
        id: "user-1",
        name: "Test User",
        phone: "+919812345678",
        status: "active",
        roles: [role],
        team: null,
      },
    });
    const target = await captureRedirect(() =>
      runLogin("+919812345678"),
    );
    expect(mocks.apiPost).toHaveBeenCalledWith("/v1/auth/login", {
      phone: "+919812345678",
      password: "secret",
    });
    expect(mocks.store.set).toHaveBeenCalledWith(
      SESSION_COOKIE,
      "session-token",
      sessionCookieOptions(Math.min(600, SESSION_ABSOLUTE_SECONDS)),
    );
    expect(target).toBe(home);
  });

  it("returns the approved generic copy for invalid credentials without redirecting", async () => {
    mocks.apiPost.mockRejectedValue(
      new mocks.ApiError("raw backend detail", 401, "INVALID_CREDENTIALS"),
    );
    const state = await runLogin("+919812345678", "wrong");
    expect(state.error).toEqual(LOGIN_ERROR_COPY.invalid_credentials);
    expect(state.error?.title).toBe(
      "The phone number or password is incorrect.",
    );
    expect(state.error?.detail).toBe("Check both and try again.");
    expect(state.phone).toBe("+919812345678");
    expect(state.attempt).toBe(1);
    expect(JSON.stringify(state)).not.toContain("raw backend detail");
    expect(mocks.store.set).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("maps rate limiting and OIDC-required errors to approved copy", async () => {
    mocks.apiPost.mockRejectedValue(
      new mocks.ApiError("Rate limit exceeded.", 429, "RATE_LIMITED"),
    );
    const limited = await runLogin("+919812345678");
    expect(limited.error).toEqual(LOGIN_ERROR_COPY.rate_limited);

    mocks.apiPost.mockRejectedValue(
      new mocks.ApiError("OIDC required", 409, "USER_OIDC_REQUIRED"),
    );
    const oidc = await runLogin("+919812345678");
    expect(oidc.error).toEqual(LOGIN_ERROR_COPY.oidc_required);
  });

  it("falls back to generic copy for unexpected backend failures", async () => {
    mocks.apiPost.mockRejectedValue(
      new mocks.ApiError("database exploded", 500, "INTERNAL"),
    );
    const state = await runLogin("+919812345678");
    expect(state.error).toEqual(LOGIN_ERROR_COPY.sign_in_failed);
    expect(state.error?.title).toBe("Sign in failed.");
    expect(JSON.stringify(state)).not.toContain("database exploded");
  });

  it("rejects invalid input before calling the backend and retains the phone", async () => {
    const state = await runLogin("not a phone");
    expect(mocks.apiPost).not.toHaveBeenCalled();
    expect(state.error).toMatchObject({
      kind: "validation",
      title: "Enter a valid phone number.",
    });
    expect(state.phone).toBe("not a phone");
    expect(state.attempt).toBe(1);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("increments the attempt counter across repeated failures", async () => {
    mocks.apiPost.mockRejectedValue(
      new mocks.ApiError("invalid", 401, "INVALID_CREDENTIALS"),
    );
    const first = await runLogin("+919812345678", "bad");
    const second = await loginAction(first, loginForm("+919812345678", "bad"));
    expect(second.attempt).toBe(2);
    expect(second.phone).toBe("+919812345678");
  });
});

describe("logoutAction (Flow 03)", () => {
  it("deletes session, IdP and transient OIDC cookies then returns to sign-in", async () => {
    const target = await captureRedirect(() => logoutAction());
    for (const cookieName of [
      SESSION_COOKIE,
      IDP_TOKEN_COOKIE,
      OIDC_PKCE_COOKIE,
      OIDC_STATE_COOKIE,
      OIDC_NONCE_COOKIE,
    ]) {
      expect(mocks.store.delete).toHaveBeenCalledWith(cookieName);
    }
    expect(target).toBe("/login?loggedout=1");
  });
});

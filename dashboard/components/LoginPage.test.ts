// @vitest-environment jsdom
/** Flow 03: sign-in card, brand panel, safe error codes and role-home redirect. */

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: null as null | {
    userId: string;
    name: string;
    phone: string;
    roles: string[];
  },
  oidcConfigured: false,
  redirect: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (...args: unknown[]) => mocks.redirect(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  getSession: async () => mocks.session,
}));

vi.mock("@/infrastructure/oidc", () => ({
  isOidcConfigured: () => mocks.oidcConfigured,
}));

vi.mock("@/app/login/actions", () => ({
  loginAction: vi.fn(),
  oidcLoginAction: vi.fn(),
}));

import LoginPage from "../app/login/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.session = null;
  mocks.oidcConfigured = false;
  mocks.redirect.mockReset();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function render(searchParams: { error?: string; loggedout?: string } = {}) {
  const element = (await LoginPage({
    searchParams: Promise.resolve(searchParams),
  })) as ReactElement;
  await act(async () => root.render(element));
}

describe("Login page Flow 03 states", () => {
  it("renders the Flow 03 brand panel, story points and sign-in card fields", async () => {
    await render();
    expect(container.textContent).toContain("Anita Medical");
    expect(container.textContent).toContain("Operations console");
    expect(container.textContent).toContain("Field service operations");
    expect(container.querySelector("h1")?.textContent).toBe(
      "Service operations, from first visit to final report.",
    );
    expect(container.textContent).not.toContain(
      "Every service visit starts with a verified centre.",
    );
    expect(container.querySelectorAll(".login-points li")).toHaveLength(4);
    expect(container.textContent).toContain(
      "Centre approvals and the trusted centre directory",
    );
    expect(container.textContent).toContain(
      "Field visits are captured in the Anita Android app.",
    );
    expect(
      container.querySelector<HTMLInputElement>("#phone")?.placeholder,
    ).toBe("+91 98123 45678");
    expect(container.textContent).toContain(
      "Include your country code — for example +91 or +44.",
    );
    expect(
      container.querySelector<HTMLInputElement>("#password")?.placeholder,
    ).toBe("Enter your password");
    expect(container.textContent).toContain("Show");
    expect(container.textContent).toContain(
      "Forgot password? Contact your administrator.",
    );
    expect(container.textContent).toContain(
      "Sign-in errors never reveal whether a phone number exists.",
    );
  });

  it("shows a role=status signed-out banner only when loggedout=1 and no error", async () => {
    await render({ loggedout: "1" });
    const banner = container.querySelector(".form-info");
    expect(banner?.getAttribute("role")).toBe("status");
    expect(banner?.textContent).toContain(
      "You have been signed out. Sign in with another account.",
    );
    expect(container.querySelector(".login-error")).toBeNull();
    expect(
      container.querySelector<HTMLInputElement>("#phone")?.value,
    ).toBe("");
    expect(
      container.querySelector<HTMLInputElement>("#password")?.value,
    ).toBe("");

    await render({});
    expect(container.querySelector(".form-info")).toBeNull();

    await render({ loggedout: "1", error: "sign_in_failed" });
    expect(container.querySelector(".form-info")).toBeNull();
    expect(container.querySelector(".login-error")?.textContent).toContain(
      "Sign in failed.",
    );
  });

  it("maps known error codes and ignores raw or unknown query text", async () => {
    await render({ error: "invalid_credentials" });
    const alert = container.querySelector(".login-error");
    expect(alert?.getAttribute("role")).toBe("alert");
    expect(alert?.textContent).toContain(
      "The phone number or password is incorrect.",
    );
    expect(alert?.textContent).toContain("Check both and try again.");
    expect(
      container.querySelector<HTMLInputElement>("#password")?.getAttribute(
        "aria-invalid",
      ),
    ).toBe("true");

    await render({ error: "Call 555-0100 for your password" });
    expect(container.querySelector(".login-error")).toBeNull();
    expect(container.textContent).not.toContain("Call 555-0100");
  });

  it("shows only the identity-provider option when OIDC is configured", async () => {
    mocks.oidcConfigured = true;
    await render();
    expect(container.querySelector("form button")?.textContent).toBe(
      "Sign in with identity provider",
    );
    expect(container.querySelector("#phone")).toBeNull();
    expect(container.querySelector("#password")).toBeNull();
    expect(container.textContent).toContain(
      "Forgot password? Contact your administrator.",
    );
  });

  it("hides the identity-provider option when OIDC is not configured", async () => {
    await render();
    expect(container.querySelector("#phone")).not.toBeNull();
    expect(container.textContent).not.toContain(
      "Sign in with identity provider",
    );
  });

  it("redirects an existing session to its role home instead of always /queue", async () => {
    const cases: Array<[string[], string]> = [
      [["reporting_manager"], "/queue"],
      [["master_data_admin"], "/queue"],
      [["system_admin"], "/queue"],
      [["accounts"], "/commercial/approvals"],
      [["inventory_user"], "/inventory"],
      [["website_admin"], "/notifications"],
      [["field_visitor"], "/notifications"],
      [["unexpected_role"], "/no-access"],
      [[], "/no-access"],
    ];
    for (const [roles, target] of cases) {
      mocks.redirect.mockReset();
      mocks.session = {
        userId: "user-1",
        name: "Test User",
        phone: "+919812345678",
        roles,
      };
      await render({});
      expect(mocks.redirect).toHaveBeenCalledWith(target);
    }
  });
});

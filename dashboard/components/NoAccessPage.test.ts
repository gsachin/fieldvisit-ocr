// @vitest-environment jsdom
/** Flow 03: no-access explanation, validated role pills and real switch-account action. */

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  session: {
    userId: "user-1",
    name: "Rohan Mehta",
    phone: "+919812345678",
    roles: ["field_visitor"],
  },
}));

vi.mock("@/infrastructure/auth", () => ({
  requireSession: async () => mocks.session,
}));

vi.mock("@/app/login/actions", () => ({
  logoutAction: vi.fn(),
}));

import NoAccessPage from "../app/(app)/no-access/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.session.roles = ["field_visitor"];
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function render(params: { required?: string } = {}) {
  const element = (await NoAccessPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => root.render(element));
}

describe("No access page (Flow 03)", () => {
  it("explains access, shows current/allowed role pills and only known role codes", async () => {
    await render({
      required: "reporting_manager,system_admin,unknown_role",
    });
    expect(container.querySelector("h1")?.textContent).toBe(
      "No access to this page",
    );
    expect(container.textContent).toContain("Current role: Field visitor");
    expect(container.textContent).toContain(
      "Allowed on this page: Reporting manager or System admin",
    );
    expect(container.textContent).not.toContain("unknown_role");
    expect(container.textContent).toContain(
      "For field visits, use the Anita field app.",
    );
  });

  it("shows a valid workspace link and a real Sign out / switch account form", async () => {
    await render({ required: "reporting_manager" });
    const workspace = Array.from(
      container.querySelectorAll<HTMLAnchorElement>("a"),
    ).find((link) => link.textContent?.trim() === "Go to your workspace");
    expect(workspace?.getAttribute("href")).toBe("/notifications");
    const form = container.querySelector("form");
    expect(form).not.toBeNull();
    const button = form?.querySelector<HTMLButtonElement>("button[type=submit]");
    expect(button?.textContent?.trim()).toBe("Sign out / switch account");
    expect(
      container.querySelector('a[href="/login"]'),
      "switch account must not be a dead /login link",
    ).toBeNull();
  });

  it("names Flow 17 admin allowed roles without exposing records or unknown roles", async () => {
    await render({ required: "master_data_admin,system_admin,hidden_role" });
    expect(container.textContent).toContain("Current role: Field visitor");
    expect(container.textContent).toContain(
      "Allowed on this page: Master data admin or System admin",
    );
    expect(container.textContent).not.toContain("hidden_role");
    expect(container.textContent).not.toContain("Accounts user");
    expect(container.querySelector("table")).toBeNull();
  });

  it("hides the workspace action when no role has a valid landing page", async () => {
    mocks.session.roles = [];
    await render({});
    expect(container.textContent).toContain("Current role: No assigned role");
    expect(
      Array.from(container.querySelectorAll("a")).some(
        (link) => link.textContent?.trim() === "Go to your workspace",
      ),
    ).toBe(false);
    expect(
      container.querySelector("form button[type=submit]")?.textContent?.trim(),
    ).toBe("Sign out / switch account");
  });
});

// @vitest-environment jsdom
/** Flow 03: branded app-wide 404 state and role-safe next-step actions. */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  session: null as null | {
    userId: string;
    name: string;
    phone: string;
    roles: string[];
  },
}));

vi.mock("@/infrastructure/auth", () => ({
  getSession: (...args: unknown[]) => mocks.getSession(...args),
}));

import NotFound from "../app/not-found";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.getSession.mockReset();
  mocks.getSession.mockResolvedValue(null);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderNotFound() {
  const element = (await NotFound()) as ReactElement;
  await act(async () => root.render(element));
}

function actionLinks() {
  return Array.from(container.querySelectorAll<HTMLAnchorElement>(".state-actions a"));
}

describe("Branded 404 page (Flow 03)", () => {
  it("renders the branded panel with eyebrow, heading and explanation", async () => {
    await renderNotFound();
    const main = container.querySelector("main.state-page");
    expect(main).not.toBeNull();
    const card = main?.querySelector("section.state-card");
    expect(card?.getAttribute("aria-labelledby")).toBe("not-found-title");
    expect(card?.querySelector(".state-eyebrow")?.textContent).toBe("Error 404");
    expect(card?.querySelector("h1#not-found-title")?.textContent).toBe(
      "We couldn’t find that page",
    );
    expect(card?.textContent).toContain(
      "The link may be out of date, or the page may have moved. Check the address, or return to your workspace.",
    );
    expect(card?.querySelector(".state-icon svg")).not.toBeNull();
  });

  it("shows role-home workspace action plus Sign in for signed-in roles", async () => {
    const cases: Array<[string, string]> = [
      ["reporting_manager", "/queue"],
      ["master_data_admin", "/queue"],
      ["system_admin", "/queue"],
      ["accounts", "/commercial/approvals"],
      ["inventory_user", "/inventory"],
      ["website_admin", "/notifications"],
      ["field_visitor", "/notifications"],
    ];
    for (const [role, home] of cases) {
      mocks.getSession.mockResolvedValue({
        userId: "user-1",
        name: "Test User",
        phone: "+919812345678",
        roles: [role],
      });
      await renderNotFound();
      expect(
        actionLinks().map((link) => [
          link.textContent?.trim(),
          link.getAttribute("href"),
        ]),
      ).toEqual([
        ["Go to your workspace", home],
        ["Sign in", "/login"],
      ]);
    }
  });

  it("shows only Sign in when signed out or the session has no permitted home", async () => {
    await renderNotFound();
    expect(
      actionLinks().map((link) => [
        link.textContent?.trim(),
        link.getAttribute("href"),
      ]),
    ).toEqual([["Sign in", "/login"]]);

    mocks.getSession.mockResolvedValue({
      userId: "user-1",
      name: "Test User",
      phone: "+919812345678",
      roles: [],
    });
    await renderNotFound();
    expect(actionLinks().map((link) => link.textContent?.trim())).toEqual([
      "Sign in",
    ]);

    mocks.getSession.mockResolvedValue({
      userId: "user-1",
      name: "Test User",
      phone: "+919812345678",
      roles: ["unexpected_role"],
    });
    await renderNotFound();
    expect(actionLinks().map((link) => link.textContent?.trim())).toEqual([
      "Sign in",
    ]);
    expect(container.querySelector(".state-hint")?.textContent).toContain(
      "Your workspace link is based on your role.",
    );
  });
});

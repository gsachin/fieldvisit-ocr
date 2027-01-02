// @vitest-environment jsdom
/** G01 MDA-315: skip-to-main link and focusable main landmark. */

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiGet: vi.fn() }));

vi.mock("@/components/Sidebar", () => ({
  Sidebar: () => createElement("aside", { className: "sidebar" }, "sidebar"),
}));

vi.mock("@/components/Topbar", () => ({
  Topbar: (props: { roles: string[]; name: string; unreadCount?: number | null }) =>
    createElement(
      "header",
      {
        className: "topbar",
        "data-roles": props.roles.join(","),
        "data-name": props.name,
        "data-unread": String(props.unreadCount),
      },
      "topbar",
    ),
}));

vi.mock("@/infrastructure/auth", () => ({
  APPROVER_ROLES: ["reporting_manager", "master_data_admin", "system_admin"],
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  MODEL_REVIEW_ROLES: ["master_data_admin", "system_admin"],
  hasRole: () => false,
  requireSession: async () => ({
    userId: "user-1",
    name: "Meera Joshi",
    phone: "+919812345678",
    roles: ["reporting_manager"],
    expiresAt: "2099-01-01T00:00:00Z",
  }),
}));

vi.mock("@/infrastructure/api", () => ({
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

import AppLayout from "../app/(app)/layout";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("AppLayout shell accessibility", () => {
  it("renders the skip link first and a focusable main-content landmark", async () => {
    const element = (await AppLayout({
      children: createElement("section", { id: "child" }, "Page content"),
    })) as ReactElement;
    await act(async () => root.render(element));
    const first = container.firstElementChild;
    expect(first?.tagName).toBe("A");
    expect(first?.className).toBe("skip-link");
    expect(first?.getAttribute("href")).toBe("#main-content");
    expect(first?.textContent).toBe("Skip to main content");
    const main = container.querySelector("main#main-content");
    expect(main).not.toBeNull();
    expect(main?.getAttribute("tabindex")).toBe("-1");
    expect(main?.textContent).toContain("Page content");
  });

  it("renders the shared top bar in the app column with session claims and unread count", async () => {
    mocks.apiGet.mockResolvedValue({ unread_count: 3 });
    const element = (await AppLayout({
      children: createElement("section", { id: "child" }, "Page content"),
    })) as ReactElement;
    await act(async () => root.render(element));
    const column = container.querySelector(".app-column");
    expect(column).not.toBeNull();
    const topbar = column?.querySelector("header.topbar");
    expect(topbar?.getAttribute("data-roles")).toBe("reporting_manager");
    expect(topbar?.getAttribute("data-name")).toBe("Meera Joshi");
    expect(topbar?.getAttribute("data-unread")).toBe("3");
    expect(column?.querySelector("main#main-content")).not.toBeNull();
    // Topbar reuses the existing unread fetch; it adds no new API calls.
    expect(mocks.apiGet).toHaveBeenCalledTimes(1);
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/notifications/unread-count",
      "+919812345678",
    );
  });
});

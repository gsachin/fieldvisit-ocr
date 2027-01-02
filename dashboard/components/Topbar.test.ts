// @vitest-environment jsdom
/** Flow 03 row 10: shared top bar, role-safe breadcrumbs, bell and user menu. */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navState = vi.hoisted(() => ({ pathname: "/queue" }));

vi.mock("next/navigation", () => ({
  usePathname: () => navState.pathname,
}));

const logoutAction = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock("@/app/login/actions", () => ({
  logoutAction,
}));

import { Topbar } from "./Topbar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  navState.pathname = "/queue";
  logoutAction.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderTopbar(props: Parameters<typeof Topbar>[0]) {
  await act(async () => {
    root.render(createElement(Topbar, props));
  });
}

describe("Topbar (Flow 03 row 10)", () => {
  it("renders the role-safe landing breadcrumb on /queue", async () => {
    await renderTopbar({
      roles: ["reporting_manager"],
      name: "Arjun Deshmukh",
      unreadCount: 0,
    });
    const header = container.querySelector("header.topbar");
    expect(header).not.toBeNull();
    const nav = header?.querySelector('nav[aria-label="Breadcrumb"]');
    expect(nav).not.toBeNull();
    const links = Array.from(nav?.querySelectorAll("a") ?? []);
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Home", "/"],
    ]);
    const current = nav?.querySelector(".crumb-current");
    expect(current?.textContent).toBe("Centre approvals");
    expect(current?.getAttribute("aria-current")).toBe("page");
  });

  it("omits the topbar breadcrumb on dynamic detail routes handled by page Breadcrumbs", async () => {
    navState.pathname = "/queue/abc123";
    await renderTopbar({
      roles: ["reporting_manager"],
      name: "Arjun Deshmukh",
      unreadCount: 0,
    });
    const header = container.querySelector("header.topbar");
    expect(header).not.toBeNull();
    expect(header?.querySelector('nav[aria-label="Breadcrumb"]')).toBeNull();
    expect(header?.querySelector('a[href="/notifications"]')).not.toBeNull();
  });

  it("links the bell to notifications with an unread badge and count label", async () => {
    await renderTopbar({
      roles: ["accounts"],
      name: "Kavita Rao",
      unreadCount: 3,
    });
    const bell = container.querySelector<HTMLAnchorElement>(
      'a[href="/notifications"]',
    );
    expect(bell).not.toBeNull();
    expect(bell?.getAttribute("aria-label")).toBe(
      "Notifications, 3 unread notifications",
    );
    expect(bell?.querySelector(".topbar-badge")?.textContent).toBe("3");

    await renderTopbar({
      roles: ["accounts"],
      name: "Kavita Rao",
      unreadCount: 0,
    });
    const cleanBell = container.querySelector<HTMLAnchorElement>(
      'a[href="/notifications"]',
    );
    expect(cleanBell?.getAttribute("aria-label")).toBe("Notifications");
    expect(cleanBell?.querySelector(".topbar-badge")).toBeNull();
  });

  it("shows the user menu with name, role labels and one sign-out form", async () => {
    await renderTopbar({
      roles: ["reporting_manager"],
      name: "Arjun Deshmukh",
      unreadCount: null,
    });
    const menu = container.querySelector("details.topbar-user");
    expect(menu).not.toBeNull();
    const summary = menu?.querySelector("summary");
    expect(summary?.textContent).toContain("AD");
    expect(summary?.getAttribute("aria-label")).toContain("Arjun Deshmukh");
    expect(menu?.querySelector(".topbar-user-name")?.textContent).toBe(
      "Arjun Deshmukh",
    );
    expect(menu?.querySelector(".topbar-user-roles")?.textContent).toBe(
      "Reporting manager",
    );
    const form = menu?.querySelector("form");
    expect(form).not.toBeNull();
    const button = form?.querySelector("button[type='submit']");
    expect(button?.textContent?.trim()).toBe("Sign out");
  });
});

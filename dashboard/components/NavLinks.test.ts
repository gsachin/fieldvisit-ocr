// @vitest-environment jsdom
/**
 * G10/MDA-023: model reviewers see a pending equipment review badge.
 * MDA-309 / NAV-UX-02: grouped, collapsible, role-filtered navigation with
 * Locations/Holds entries and active highlighting.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const navState = vi.hoisted(() => ({ pathname: "/equipment/review" }));

vi.mock("next/navigation", () => ({
  usePathname: () => navState.pathname,
}));

import { NAV_COLLAPSED_STORAGE_KEY, NavLinks } from "./NavLinks";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  navState.pathname = "/equipment/review";
  window.localStorage.removeItem(NAV_COLLAPSED_STORAGE_KEY);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
  window.localStorage.removeItem(NAV_COLLAPSED_STORAGE_KEY);
});

async function render(props: Parameters<typeof NavLinks>[0]) {
  await act(async () => {
    root.render(createElement(NavLinks, props));
  });
}

describe("NavLinks G10 equipment review badge", () => {
  it("shows the pending equipment count for model reviewers and hides zero", async () => {
    await render({
      roles: ["master_data_admin"],
      equipmentPendingCount: 7,
    });
    const link = container.querySelector<HTMLAnchorElement>(
      'a[href="/equipment/review"]',
    );
    expect(link?.getAttribute("aria-current")).toBe("page");
    const badge = link?.querySelector(".nav-badge");
    expect(badge?.textContent).toBe("7");
    expect(badge?.getAttribute("aria-label")).toBe(
      "7 pending equipment reviews",
    );

    await render({
      roles: ["master_data_admin"],
      equipmentPendingCount: 0,
    });
    expect(
      container.querySelector('a[href="/equipment/review"] .nav-badge'),
    ).toBeNull();
  });

  it("shows the pending queue badge for approver roles and hides zero", async () => {
    navState.pathname = "/queue";
    await render({
      roles: ["reporting_manager"],
      queuePendingCount: 4,
    });
    const link = container.querySelector<HTMLAnchorElement>('a[href="/queue"]');
    expect(link?.getAttribute("aria-current")).toBe("page");
    const badge = link?.querySelector(".nav-badge");
    expect(badge?.textContent).toBe("4");
    expect(badge?.getAttribute("aria-label")).toBe("4 pending centre approvals");

    await render({
      roles: ["reporting_manager"],
      queuePendingCount: 0,
    });
    expect(container.querySelector('a[href="/queue"] .nav-badge')).toBeNull();
  });

  it("does not show the link to roles without model-review access", async () => {
    await render({
      roles: ["reporting_manager"],
      equipmentPendingCount: 7,
    });
    expect(container.querySelector('a[href="/equipment/review"]')).toBeNull();
  });

  it("keeps tickets and commercial links without unapproved badges (Flow 03 row 12)", async () => {
    await render({
      roles: ["reporting_manager"],
      queuePendingCount: 5,
      equipmentPendingCount: 2,
      pendingCount: 3,
      unreadCount: 4,
    });
    for (const href of ["/tickets", "/commercial", "/commercial/approvals"]) {
      const link = container.querySelector<HTMLAnchorElement>(
        `a[href="${href}"]`,
      );
      expect(link, href).not.toBeNull();
      expect(link?.querySelector(".nav-badge"), href).toBeNull();
    }
    // Existing approved badges still render from their existing counts only.
    expect(
      container.querySelector('a[href="/queue"] .nav-badge')?.textContent,
    ).toBe("5");
    expect(
      container.querySelector('a[href="/notifications"] .nav-badge')
        ?.textContent,
    ).toBe("4");
  });

  it("keeps a dense role menu in a labelled nav and renders bounded links", async () => {
    await render({
      roles: [
        "system_admin",
        "master_data_admin",
        "inventory_user",
        "reporting_manager",
      ],
      pendingCount: 3,
      queuePendingCount: 5,
      equipmentPendingCount: 2,
      unreadCount: 4,
    });

    const nav = container.querySelector('nav[aria-label="Main"]');
    expect(nav).not.toBeNull();
    const links = nav?.querySelectorAll("a") ?? [];
    expect(links.length).toBeGreaterThan(8);
    expect(Array.from(links).every((link) => link.textContent?.trim())).toBe(true);
  });
});

describe("NavLinks MDA-309 grouped navigation", () => {
  it("renders section headings and groups links in order for a full role", async () => {
    navState.pathname = "/admin/users";
    await render({ roles: ["system_admin"] });

    const groups = Array.from(
      container.querySelectorAll<HTMLElement>(".nav-group"),
    );
    expect(
      groups.map((group) =>
        group.querySelector(".nav-group-title")?.textContent?.trim(),
      ),
    ).toEqual(["Work", "Inventory", "Master data", "Insight", "Administration"]);
    const hrefs = (index: number) =>
      Array.from(groups[index].querySelectorAll("a")).map((link) =>
        link.getAttribute("href"),
      );
    expect(hrefs(0)).toEqual([
      "/queue",
      "/tickets",
      "/commercial",
      "/commercial/approvals",
    ]);
    expect(hrefs(1)).toEqual([
      "/inventory",
      "/inventory/materials",
      "/inventory/receipts",
      "/inventory/transfers",
      "/inventory/cycle-counts",
      "/inventory/locations",
      "/inventory/holds",
    ]);
    expect(hrefs(2)).toEqual([
      "/centres",
      "/admin/models",
      "/admin/service-types",
      "/admin/services",
      "/equipment/review",
      "/admin/import",
    ]);
    expect(hrefs(3)).toEqual(["/reports", "/audit", "/notifications"]);
    expect(hrefs(4)).toEqual(["/admin/users", "/admin/teams", "/admin/config"]);
    for (const group of groups) {
      expect(group.querySelector(".nav-group-icon svg")).not.toBeNull();
      for (const link of Array.from(group.querySelectorAll("a"))) {
        expect(link.querySelector(".nav-link-icon svg")).not.toBeNull();
        expect(link.querySelector(".nav-link-label")?.textContent?.trim()).toBeTruthy();
      }
      const toggle = group.querySelector<HTMLButtonElement>(
        ".nav-group-toggle",
      );
      expect(toggle?.getAttribute("aria-expanded")).toBe("true");
      const listId = toggle?.getAttribute("aria-controls");
      expect(listId).toBeTruthy();
      expect(group.querySelector(`#${listId}`)).not.toBeNull();
    }
  });

  it("omits groups the role cannot open", async () => {
    navState.pathname = "/notifications";
    await render({ roles: ["field_visitor"] });

    const groups = Array.from(
      container.querySelectorAll<HTMLElement>(".nav-group"),
    );
    expect(groups).toHaveLength(1);
    expect(
      groups[0].querySelector(".nav-group-title")?.textContent?.trim(),
    ).toBe("Insight");
    expect(
      Array.from(groups[0].querySelectorAll("a")).map((link) =>
        link.getAttribute("href"),
      ),
    ).toEqual(["/notifications"]);
  });

  it("shows Locations and Holds and highlights them when active", async () => {
    navState.pathname = "/inventory/holds";
    await render({ roles: ["inventory_user"] });

    const holds = container.querySelector<HTMLAnchorElement>(
      'a[href="/inventory/holds"]',
    );
    const locations = container.querySelector<HTMLAnchorElement>(
      'a[href="/inventory/locations"]',
    );
    const overview = container.querySelector<HTMLAnchorElement>(
      'a[href="/inventory"]',
    );
    expect(locations).not.toBeNull();
    expect(locations?.getAttribute("aria-current")).toBeNull();
    expect(holds?.getAttribute("aria-current")).toBe("page");
    expect(overview?.getAttribute("aria-current")).toBeNull();

    await render({ roles: ["reporting_manager"] });
    expect(
      container.querySelector('a[href="/inventory/locations"]'),
    ).toBeNull();
    expect(container.querySelector('a[href="/inventory/holds"]')).toBeNull();
  });

  it("collapses and expands a group with aria-expanded and persists state", async () => {
    navState.pathname = "/admin/users";
    await render({ roles: ["system_admin"] });

    const toggle = container.querySelector<HTMLButtonElement>(
      'button[aria-controls="nav-group-inventory"]',
    );
    const list = container.querySelector<HTMLElement>("#nav-group-inventory");
    expect(toggle?.getAttribute("aria-expanded")).toBe("true");
    expect(list?.hasAttribute("hidden")).toBe(false);

    await act(async () => {
      toggle?.click();
    });
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    expect(list?.hasAttribute("hidden")).toBe(true);
    expect(
      JSON.parse(
        window.localStorage.getItem(NAV_COLLAPSED_STORAGE_KEY) ?? "[]",
      ),
    ).toEqual(["inventory"]);

    await act(async () => {
      toggle?.click();
    });
    expect(toggle?.getAttribute("aria-expanded")).toBe("true");
    expect(list?.hasAttribute("hidden")).toBe(false);
    expect(window.localStorage.getItem(NAV_COLLAPSED_STORAGE_KEY)).toBeNull();
  });

  it("restores persisted collapsed groups but expands the active route group", async () => {
    window.localStorage.setItem(
      NAV_COLLAPSED_STORAGE_KEY,
      JSON.stringify(["inventory"]),
    );
    navState.pathname = "/admin/users";
    await render({ roles: ["system_admin"] });
    expect(
      container
        .querySelector('button[aria-controls="nav-group-inventory"]')
        ?.getAttribute("aria-expanded"),
    ).toBe("false");

    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    window.localStorage.setItem(
      NAV_COLLAPSED_STORAGE_KEY,
      JSON.stringify(["inventory"]),
    );
    navState.pathname = "/inventory/materials";
    await render({ roles: ["system_admin"] });
    expect(
      container
        .querySelector('button[aria-controls="nav-group-inventory"]')
        ?.getAttribute("aria-expanded"),
    ).toBe("true");
    expect(
      container
        .querySelector("#nav-group-inventory")
        ?.hasAttribute("hidden"),
    ).toBe(false);
  });

  it("ignores invalid persisted group ids", async () => {
    window.localStorage.setItem(
      NAV_COLLAPSED_STORAGE_KEY,
      JSON.stringify(["bogus", 42]),
    );
    navState.pathname = "/admin/users";
    await render({ roles: ["system_admin"] });
    for (const group of Array.from(
      container.querySelectorAll<HTMLButtonElement>(".nav-group-toggle"),
    )) {
      expect(group.getAttribute("aria-expanded")).toBe("true");
    }
  });
});

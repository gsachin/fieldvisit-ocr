// @vitest-environment jsdom
/** G10/MDA-023: model reviewers see a pending equipment review badge. */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/equipment/review",
}));

import { NavLinks } from "./NavLinks";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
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

  it("does not show the link to roles without model-review access", async () => {
    await render({
      roles: ["reporting_manager"],
      equipmentPendingCount: 7,
    });
    expect(container.querySelector('a[href="/equipment/review"]')).toBeNull();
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

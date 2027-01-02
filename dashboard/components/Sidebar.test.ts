// @vitest-environment jsdom
/** G01 NAV-UX-03/05/07/08: role-aware brand link, human role labels and shell nav. */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/login/actions", () => ({
  logoutAction: vi.fn(),
}));

vi.mock("./NavLinks", () => ({
  NavLinks: (props: { roles: string[] }) =>
    createElement("nav", { "aria-label": "Main" }, props.roles.join(",")),
}));

vi.mock("./NotificationBadgeRefresher", () => ({
  NotificationBadgeRefresher: () => null,
}));

import type { Session } from "@/domain/types";
import { Sidebar } from "./Sidebar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const base: Session = {
  userId: "user-1",
  name: "Meera Joshi",
  phone: "+919812345678",
  roles: ["inventory_user"],
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderSidebar(roles: string[]) {
  await act(async () => {
    root.render(createElement(Sidebar, { session: { ...base, roles } }));
  });
}

describe("Sidebar shell (G01)", () => {
  it("links the brand to the role home and uses human role labels", async () => {
    await renderSidebar(["inventory_user"]);
    const brand = container.querySelector<HTMLAnchorElement>("a.brand-link");
    expect(brand?.getAttribute("href")).toBe("/inventory");
    expect(brand?.getAttribute("aria-label")).toBe(
      "Anita Medical Operations console",
    );
    expect(container.querySelector(".sidebar-user .roles")?.textContent).toBe(
      "Inventory user",
    );
    // Flow 03 row 10: Sign out lives once in the shared topbar user menu.
    expect(container.querySelector(".sidebar-user form")).toBeNull();

    await renderSidebar(["field_visitor"]);
    expect(
      container.querySelector("a.brand-link")?.getAttribute("href"),
    ).toBe("/notifications");
    expect(container.querySelector(".sidebar-user .roles")?.textContent).toBe(
      "Field visitor",
    );

    await renderSidebar(["field_visitor", "inventory_user"]);
    expect(
      container.querySelector("a.brand-link")?.getAttribute("href"),
    ).toBe("/inventory");
    expect(container.querySelector(".sidebar-user .roles")?.textContent).toBe(
      "Field visitor · Inventory user",
    );
  });

  it("shows human names for master-data, reporting and website roles", async () => {
    await renderSidebar([
      "master_data_admin",
      "reporting_manager",
      "website_admin",
    ]);
    expect(container.querySelector(".sidebar-user .roles")?.textContent).toBe(
      "Master data admin · Reporting manager · Website admin",
    );
  });
});

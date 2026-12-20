import { describe, expect, it } from "vitest";

import {
  APPROVER_ROLES,
  INTERNAL_ROLES,
  INVENTORY_ROLES,
  NAV_LINKS,
  REPORT_VIEW_ROLES,
  TICKET_APPROVER_ROLES,
  activeNavHref,
  canAccessPath,
  homeRouteForRoles,
  visibleNavLinks,
} from "./access";

const ALL_ROLES = [
  "field_visitor",
  "website_admin",
  "reporting_manager",
  "inventory_user",
  "master_data_admin",
  "system_admin",
];

const AUDIT_ROLES = ["master_data_admin", "system_admin"];

const MATRIX: Record<string, string[]> = {
  "/inventory/materials": INVENTORY_ROLES,
  "/inventory/materials/new": INVENTORY_ROLES,
  "/inventory": INVENTORY_ROLES,
  "/inventory/locations": INVENTORY_ROLES,
  "/queue": APPROVER_ROLES,
  "/tickets": TICKET_APPROVER_ROLES,
  "/commercial": APPROVER_ROLES,
  "/centres": INTERNAL_ROLES,
  "/reports": REPORT_VIEW_ROLES,
  "/audit": AUDIT_ROLES,
  "/admin/import": AUDIT_ROLES,
};

describe("MW-06 route role matrix", () => {
  for (const route of Object.keys(MATRIX)) {
    it(`${route} allows only its role set`, () => {
      for (const role of ALL_ROLES) {
        expect(canAccessPath([role], route)).toBe(MATRIX[route].includes(role));
      }
    });
  }

  it("nested routes inherit the longest matching prefix", () => {
    expect(canAccessPath(["inventory_user"], "/inventory/materials/new")).toBe(
      true,
    );
    expect(
      canAccessPath(["inventory_user"], "/inventory/materials/abc/edit"),
    ).toBe(true);
    expect(canAccessPath(["reporting_manager"], "/inventory/materials")).toBe(
      false,
    );
    expect(canAccessPath(["field_visitor"], "/inventory/materials")).toBe(false);
    expect(canAccessPath(["system_admin"], "/inventory/materials")).toBe(true);
  });
});

describe("MW-06 truthful navigation", () => {
  it("renders only links the role can open (no /no-access dead links)", () => {
    for (const role of ALL_ROLES) {
      const links = visibleNavLinks([role]);
      for (const link of links) {
        expect(link.roles).toContain(role);
        expect(canAccessPath([role], link.href)).toBe(true);
      }
    }
  });

  it("matches the role link expectations", () => {
    const hrefs = (roles: string[]) =>
      visibleNavLinks(roles).map((link) => link.href);

    expect(hrefs(["field_visitor"])).toEqual([]);
    expect(hrefs(["website_admin"])).toEqual(["/centres"]);
    expect(hrefs(["inventory_user"])).toEqual([
      "/inventory",
      "/inventory/materials",
      "/centres",
      "/reports",
    ]);
    expect(hrefs(["reporting_manager"])).toEqual([
      "/queue",
      "/tickets",
      "/commercial",
      "/centres",
      "/reports",
    ]);
    expect(hrefs(["master_data_admin"])).toEqual([
      "/queue",
      "/commercial",
      "/inventory",
      "/inventory/materials",
      "/centres",
      "/reports",
      "/equipment/review",
      "/admin/models",
      "/admin/service-types",
    ]);
    expect(hrefs(["system_admin"])).toEqual(
      NAV_LINKS.map((link) => link.href),
    );
  });

  it("never includes legacy /admin/materials", () => {
    expect(NAV_LINKS.some((link) => link.href === "/admin/materials")).toBe(
      false,
    );
  });

  it("picks the longest matching link as active", () => {
    const inventoryLinks = visibleNavLinks(["inventory_user"]);
    expect(activeNavHref("/inventory/materials/new", inventoryLinks)).toBe(
      "/inventory/materials",
    );
    expect(activeNavHref("/inventory/materials/abc", inventoryLinks)).toBe(
      "/inventory/materials",
    );
    expect(activeNavHref("/inventory/holds", inventoryLinks)).toBe("/inventory");
    expect(activeNavHref("/queue/123", visibleNavLinks(["reporting_manager"]))).toBe(
      "/queue",
    );
  });

  it("lands each role on a permitted home (or /no-access for field visitors)", () => {
    expect(homeRouteForRoles(["field_visitor"])).toBe("/no-access");
    expect(homeRouteForRoles(["website_admin"])).toBe("/centres");
    expect(homeRouteForRoles(["inventory_user"])).toBe("/inventory");
    expect(homeRouteForRoles(["reporting_manager"])).toBe("/queue");
    expect(homeRouteForRoles(["master_data_admin"])).toBe("/queue");
    expect(homeRouteForRoles(["system_admin"])).toBe("/queue");

    for (const role of ALL_ROLES) {
      const home = homeRouteForRoles([role]);
      if (home !== "/no-access") {
        expect(canAccessPath([role], home)).toBe(true);
      }
    }
  });
});

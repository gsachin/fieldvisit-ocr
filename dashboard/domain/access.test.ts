import { describe, expect, it } from "vitest";

import {
  APPROVER_ROLES,
  AUTHENTICATED_ROLES,
  AUDIT_ROLES as AUDIT_ROLE_SET,
  CENTRE_ROLES,
  INVENTORY_ROLES,
  NAV_LINKS,
  OVERRIDE_ROLES,
  RECEIPT_ROLES,
  REPORT_VIEW_ROLES,
  TRANSFER_ROLES,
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
  "/inventory/receipts": INVENTORY_ROLES,
  "/inventory/transfers": INVENTORY_ROLES,
  "/inventory/cycle-counts": INVENTORY_ROLES,
  "/inventory/locations": INVENTORY_ROLES,
  "/queue": APPROVER_ROLES,
  "/tickets": TICKET_APPROVER_ROLES,
  "/commercial": APPROVER_ROLES,
  "/centres": CENTRE_ROLES,
  "/reports": REPORT_VIEW_ROLES,
  "/notifications": AUTHENTICATED_ROLES,
  "/audit": AUDIT_ROLE_SET,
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

describe("MW-14 global audit roles", () => {
  it("allows only master_data_admin and system_admin", () => {
    expect(AUDIT_ROLE_SET).toEqual(["master_data_admin", "system_admin"]);
    expect(visibleNavLinks(["inventory_user"]).map((l) => l.href)).not.toContain(
      "/audit",
    );
    expect(visibleNavLinks(["reporting_manager"]).map((l) => l.href)).not.toContain(
      "/audit",
    );
    expect(visibleNavLinks(["master_data_admin"]).map((l) => l.href)).toContain(
      "/audit",
    );
  });
});

describe("MW-19 stock transfer roles", () => {
  it("dispatches/receives/cancels only for inventory_user and system_admin", () => {
    expect(TRANSFER_ROLES).toEqual(["inventory_user", "system_admin"]);
    expect(TRANSFER_ROLES).not.toContain("master_data_admin");
  });
});

describe("MW-18 supplier receipt roles", () => {
  it("direct-posts only for inventory_user and system_admin", () => {
    expect(RECEIPT_ROLES).toEqual(["inventory_user", "system_admin"]);
    expect(RECEIPT_ROLES).not.toContain("master_data_admin");
  });
});

describe("MW-07 negative-stock override roles", () => {
  it("allows only inventory_user and system_admin", () => {
    expect(OVERRIDE_ROLES).toEqual(["inventory_user", "system_admin"]);
    expect(OVERRIDE_ROLES).not.toContain("master_data_admin");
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

    expect(hrefs(["field_visitor"])).toEqual(["/notifications"]);
    expect(hrefs(["website_admin"])).toEqual(["/notifications"]);
    expect(hrefs(["inventory_user"])).toEqual([
      "/inventory",
      "/inventory/materials",
      "/inventory/receipts",
      "/inventory/transfers",
      "/inventory/cycle-counts",
      "/centres",
      "/reports",
      "/notifications",
    ]);
    expect(hrefs(["reporting_manager"])).toEqual([
      "/queue",
      "/tickets",
      "/commercial",
      "/centres",
      "/reports",
      "/notifications",
    ]);
    expect(hrefs(["master_data_admin"])).toEqual([
      "/queue",
      "/commercial",
      "/inventory",
      "/inventory/materials",
      "/inventory/receipts",
      "/inventory/transfers",
      "/inventory/cycle-counts",
      "/centres",
      "/reports",
      "/notifications",
      "/audit",
      "/equipment/review",
      "/admin/models",
      "/admin/service-types",
      "/admin/import",
    ]);
    expect(hrefs(["system_admin"])).toEqual(
      NAV_LINKS.map((link) => link.href),
    );
  });

  it("denies website_admin centre master access (MDA-263/MDA-269)", () => {
    expect(CENTRE_ROLES).not.toContain("website_admin");
    expect(canAccessPath(["website_admin"], "/centres")).toBe(false);
    expect(canAccessPath(["website_admin"], "/centres/abc")).toBe(false);
    expect(
      visibleNavLinks(["website_admin"]).map((link) => link.href),
    ).not.toContain("/centres");
    expect(homeRouteForRoles(["website_admin"])).not.toBe("/centres");
    for (const role of [
      "reporting_manager",
      "master_data_admin",
      "inventory_user",
      "system_admin",
    ]) {
      expect(canAccessPath([role], "/centres")).toBe(true);
    }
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
    expect(activeNavHref("/inventory/receipts", inventoryLinks)).toBe(
      "/inventory/receipts",
    );
    expect(activeNavHref("/inventory/transfers", inventoryLinks)).toBe(
      "/inventory/transfers",
    );
    expect(activeNavHref("/queue/123", visibleNavLinks(["reporting_manager"]))).toBe(
      "/queue",
    );
  });

  it("lands each role on a permitted home (all authenticated roles can open notifications)", () => {
    expect(homeRouteForRoles(["field_visitor"])).toBe("/notifications");
    expect(homeRouteForRoles(["website_admin"])).toBe("/notifications");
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

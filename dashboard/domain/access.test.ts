import { describe, expect, it } from "vitest";

import {
  APPROVER_ROLES,
  AUTHENTICATED_ROLES,
  AUDIT_ROLES as AUDIT_ROLE_SET,
  CENTRE_ROLES,
  COMMERCIAL_ROLES,
  INVENTORY_ROLES,
  MASTER_DATA_ROLES,
  NAV_GROUPS,
  NAV_LINKS,
  OVERRIDE_ROLES,
  RECEIPT_ROLES,
  REPORT_VIEW_ROLES,
  ROUTE_ACCESS,
  SYSTEM_ADMIN_ROLES,
  ROLE_HOME,
  ROLE_HOME_PRIORITY,
  TRANSFER_ROLES,
  TICKET_APPROVER_ROLES,
  activeNavHref,
  canAccessPath,
  homeRouteForRoles,
  rolesAllow,
  visibleNavGroups,
  visibleNavLinks,
} from "./access";

const ALL_ROLES = [
  "field_visitor",
  "website_admin",
  "reporting_manager",
  "inventory_user",
  "master_data_admin",
  "system_admin",
  "accounts",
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
  "/commercial": COMMERCIAL_ROLES,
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

describe("Flow 17 admin route access matrix", () => {
  const adminMatrix: Record<string, string[]> = {
    "/admin/users": SYSTEM_ADMIN_ROLES,
    "/admin/teams": SYSTEM_ADMIN_ROLES,
    "/admin/service-types": MASTER_DATA_ROLES,
    "/admin/services": MASTER_DATA_ROLES,
    "/admin/models": MASTER_DATA_ROLES,
  };

  for (const [route, allowed] of Object.entries(adminMatrix)) {
    it(`${route} matches its exact role set`, () => {
      expect(new Set(ROUTE_ACCESS[route])).toEqual(new Set(allowed));
      for (const role of ALL_ROLES) {
        expect(canAccessPath([role], route)).toBe(allowed.includes(role));
      }
    });
  }

  it("keeps Users/Teams system-admin only and catalogue pages master-data/system-admin", () => {
    expect(MASTER_DATA_ROLES).toEqual(["master_data_admin", "system_admin"]);
    expect(SYSTEM_ADMIN_ROLES).toEqual(["system_admin"]);
    for (const route of ["/admin/service-types", "/admin/services", "/admin/models"]) {
      expect(canAccessPath(["master_data_admin"], route)).toBe(true);
      expect(canAccessPath(["system_admin"], route)).toBe(true);
      expect(canAccessPath(["reporting_manager"], route)).toBe(false);
      expect(canAccessPath(["inventory_user"], route)).toBe(false);
      expect(canAccessPath(["accounts"], route)).toBe(false);
      expect(canAccessPath(["website_admin"], route)).toBe(false);
      expect(canAccessPath(["field_visitor"], route)).toBe(false);
    }
    for (const route of ["/admin/users", "/admin/teams"]) {
      expect(canAccessPath(["system_admin"], route)).toBe(true);
      expect(canAccessPath(["master_data_admin"], route)).toBe(false);
      expect(canAccessPath(["reporting_manager"], route)).toBe(false);
    }
  });

  it("keeps admin nav links aligned with the route guards", () => {
    const adminLinks = NAV_LINKS.filter((link) =>
      Object.prototype.hasOwnProperty.call(adminMatrix, link.href),
    );
    expect(adminLinks.map((link) => link.href).sort()).toEqual(
      Object.keys(adminMatrix).sort(),
    );
    for (const link of adminLinks) {
      expect(new Set(link.roles)).toEqual(new Set(adminMatrix[link.href]));
    }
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
      "/inventory/locations",
      "/inventory/holds",
      "/centres",
      "/reports",
      "/notifications",
    ]);
    expect(hrefs(["reporting_manager"])).toEqual([
      "/queue",
      "/tickets",
      "/commercial",
      "/commercial/approvals",
      "/centres",
      "/reports",
      "/notifications",
    ]);
    // T14/D7: accounts approves quotations commercially; it reaches the
    // register, approval inbox and own notifications only.
    expect(hrefs(["accounts"])).toEqual([
      "/commercial",
      "/commercial/approvals",
      "/notifications",
    ]);
    // T14/D7: master_data_admin is removed from commercial authority.
    expect(hrefs(["master_data_admin"])).toEqual([
      "/queue",
      "/inventory",
      "/inventory/materials",
      "/inventory/receipts",
      "/inventory/transfers",
      "/inventory/cycle-counts",
      "/inventory/locations",
      "/inventory/holds",
      "/centres",
      "/admin/models",
      "/admin/service-types",
      "/admin/services",
      "/equipment/review",
      "/admin/import",
      "/reports",
      "/audit",
      "/notifications",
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

  it("shows Reports only to REPORT_VIEW_ROLES", () => {
    for (const role of ALL_ROLES) {
      const visible = visibleNavLinks([role]).some(
        (link) => link.href === "/reports",
      );
      expect(visible).toBe(REPORT_VIEW_ROLES.includes(role));
      expect(canAccessPath([role], "/reports")).toBe(
        REPORT_VIEW_ROLES.includes(role),
      );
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
    expect(activeNavHref("/inventory/locations", inventoryLinks)).toBe(
      "/inventory/locations",
    );
    expect(activeNavHref("/inventory/holds", inventoryLinks)).toBe(
      "/inventory/holds",
    );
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
    expect(homeRouteForRoles(["accounts"])).toBe("/commercial/approvals");

    for (const role of ALL_ROLES) {
      const home = homeRouteForRoles([role]);
      if (home !== "/no-access") {
        expect(canAccessPath([role], home)).toBe(true);
      }
    }
  });

  it("uses an explicit role home map with deterministic multi-role precedence", () => {
    expect(Object.keys(ROLE_HOME).sort()).toEqual([...ALL_ROLES].sort());
    expect(ROLE_HOME_PRIORITY).toEqual([
      "reporting_manager",
      "accounts",
      "master_data_admin",
      "system_admin",
      "inventory_user",
      "website_admin",
      "field_visitor",
    ]);
    for (const role of ALL_ROLES) {
      expect(homeRouteForRoles([role])).toBe(ROLE_HOME[role]);
      expect(canAccessPath([role], ROLE_HOME[role])).toBe(true);
    }
    // Multi-role combinations keep the previous priority order.
    expect(homeRouteForRoles(["field_visitor", "inventory_user"])).toBe(
      "/inventory",
    );
    expect(homeRouteForRoles(["inventory_user", "reporting_manager"])).toBe(
      "/queue",
    );
    expect(homeRouteForRoles(["website_admin", "master_data_admin"])).toBe(
      "/queue",
    );
    expect(homeRouteForRoles(["inventory_user", "website_admin"])).toBe(
      "/inventory",
    );
    expect(homeRouteForRoles([])).toBe("/no-access");
    expect(homeRouteForRoles(["unknown_role"])).toBe("/no-access");
  });
});

describe("MDA-309 grouped role-filtered navigation", () => {
  it("defines every link in a declared group and keeps group order coherent", () => {
    expect(NAV_GROUPS.map((group) => group.label)).toEqual([
      "Work",
      "Inventory",
      "Master data",
      "Insight",
      "Administration",
    ]);
    const groupIds = new Set(NAV_GROUPS.map((group) => group.id));
    for (const link of NAV_LINKS) {
      expect(groupIds.has(link.group)).toBe(true);
    }
    const hrefs = NAV_LINKS.map((link) => link.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);

    const order = (href: string) => hrefs.indexOf(href);
    // Model review sits with Models/Service types and Import stays in the
    // master-data section (not far from Materials across the flat list).
    expect(order("/equipment/review")).toBeGreaterThan(order("/admin/models"));
    expect(order("/admin/service-types")).toBeGreaterThan(
      order("/admin/models"),
    );
    expect(order("/equipment/review")).toBeLessThan(order("/admin/import"));
    expect(order("/admin/import")).toBeLessThan(order("/reports"));
    // Inventory workflow links stay contiguous.
    for (const href of [
      "/inventory",
      "/inventory/materials",
      "/inventory/receipts",
      "/inventory/transfers",
      "/inventory/cycle-counts",
      "/inventory/locations",
      "/inventory/holds",
    ]) {
      expect(order(href)).toBeGreaterThan(order("/commercial"));
      expect(order(href)).toBeLessThan(order("/centres"));
    }
  });

  it("includes Locations and Holds as inventory links with the same role gate", () => {
    for (const role of INVENTORY_ROLES) {
      const hrefs = visibleNavLinks([role]).map((link) => link.href);
      expect(hrefs).toContain("/inventory/locations");
      expect(hrefs).toContain("/inventory/holds");
    }
    for (const role of ALL_ROLES.filter(
      (role) => !INVENTORY_ROLES.includes(role),
    )) {
      const hrefs = visibleNavLinks([role]).map((link) => link.href);
      expect(hrefs).not.toContain("/inventory/locations");
      expect(hrefs).not.toContain("/inventory/holds");
    }
  });

  it("drops empty groups and preserves the visible links in each group", () => {
    expect(visibleNavGroups(["field_visitor"])).toEqual([
      {
        id: "insight",
        label: "Insight",
        links: [expect.objectContaining({ href: "/notifications" })],
      },
    ]);

    const groups = visibleNavGroups(["inventory_user"]);
    expect(groups.map((group) => group.label)).toEqual([
      "Inventory",
      "Master data",
      "Insight",
    ]);
    expect(groups[0].links.map((link) => link.href)).toEqual([
      "/inventory",
      "/inventory/materials",
      "/inventory/receipts",
      "/inventory/transfers",
      "/inventory/cycle-counts",
      "/inventory/locations",
      "/inventory/holds",
    ]);
    expect(groups[1].links.map((link) => link.href)).toEqual(["/centres"]);
    expect(groups.flatMap((group) => group.links).map((link) => link.href)).toEqual(
      visibleNavLinks(["inventory_user"]).map((link) => link.href),
    );

    const systemGroups = visibleNavGroups(["system_admin"]);
    expect(systemGroups.map((group) => group.label)).toEqual([
      "Work",
      "Inventory",
      "Master data",
      "Insight",
      "Administration",
    ]);
    expect(systemGroups[2].links.map((link) => link.href)).toEqual([
      "/centres",
      "/admin/models",
      "/admin/service-types",
      "/admin/services",
      "/equipment/review",
      "/admin/import",
    ]);
  });

  it("highlights the Locations/Holds link rather than Inventory for nested inventory routes", () => {
    const inventoryLinks = visibleNavLinks(["inventory_user"]);
    for (const pathname of [
      "/inventory/locations",
      "/inventory/locations/loc-1",
      "/inventory/holds",
      "/inventory/holds/hold-1",
    ]) {
      const active = activeNavHref(pathname, inventoryLinks);
      expect(active).not.toBe("/inventory");
      expect(active).toBe(
        pathname.startsWith("/inventory/locations")
          ? "/inventory/locations"
          : "/inventory/holds",
      );
    }
  });
});

describe("G07 Materials persona access (MDA-148)", () => {
  it("hides Materials navigation and routes from field_visitor and website_admin", () => {
    for (const role of ["field_visitor", "website_admin"]) {
      const hrefs = visibleNavLinks([role]).map((link) => link.href);
      expect(hrefs).not.toContain("/inventory");
      expect(hrefs).not.toContain("/inventory/materials");
      expect(
        visibleNavGroups([role])
          .flatMap((group) => group.links)
          .map((link) => link.href),
      ).toEqual(["/notifications"]);
      for (const pathname of [
        "/inventory/materials",
        "/inventory/materials/new",
        "/inventory/materials/11111111-1111-4111-8111-111111111111",
        "/inventory/materials/11111111-1111-4111-8111-111111111111/edit",
      ]) {
        expect(canAccessPath([role], pathname)).toBe(false);
      }
      expect(homeRouteForRoles([role])).toBe("/notifications");
    }
    for (const role of INVENTORY_ROLES) {
      expect(visibleNavLinks([role]).map((link) => link.href)).toContain(
        "/inventory/materials",
      );
      expect(canAccessPath([role], "/inventory/materials/new")).toBe(true);
    }
    expect(
      visibleNavLinks(["reporting_manager"]).map((link) => link.href),
    ).not.toContain("/inventory/materials");
    expect(canAccessPath(["reporting_manager"], "/inventory/materials")).toBe(
      false,
    );
  });
});
describe("G07 single-role Inventory UAT boundary (IU-011)", () => {
  it("isolates the inventory_user-only allowance from field_visitor-only denial", () => {
    const inventoryPaths = [
      "/inventory",
      "/inventory/materials",
      "/inventory/locations",
      "/inventory/holds",
      "/inventory/receipts",
      "/inventory/transfers",
      "/inventory/cycle-counts",
    ];
    for (const pathname of inventoryPaths) {
      expect(canAccessPath(["inventory_user"], pathname)).toBe(true);
      expect(canAccessPath(["field_visitor"], pathname)).toBe(false);
    }

    const inventoryHrefs = visibleNavLinks(["inventory_user"]).map(
      (link) => link.href,
    );
    const fieldHrefs = visibleNavLinks(["field_visitor"]).map(
      (link) => link.href,
    );
    expect(inventoryHrefs).toEqual(
      expect.arrayContaining(["/inventory", "/inventory/materials"]),
    );
    expect(fieldHrefs).not.toContain("/inventory");
    expect(fieldHrefs).not.toContain("/inventory/materials");

    expect(rolesAllow(["inventory_user"], INVENTORY_ROLES)).toBe(true);
    expect(rolesAllow(["field_visitor"], INVENTORY_ROLES)).toBe(false);
    // Any matching role passes the gate, so a dual-role session is not valid
    // proof of either single-role boundary.
    expect(
      rolesAllow(["field_visitor", "inventory_user"], INVENTORY_ROLES),
    ).toBe(true);
    expect(
      canAccessPath(["field_visitor", "inventory_user"], "/inventory"),
    ).toBe(true);
  });
});

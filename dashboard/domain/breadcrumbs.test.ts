import { describe, expect, it } from "vitest";

import {
  APPROVER_ROLES,
  INTERNAL_ROLES,
  canAccessPath,
} from "./access";
import {
  BREADCRUMB_ROUTES,
  breadcrumbTrail,
  breadcrumbTrailForPathname,
  safeBreadcrumbHref,
  type BreadcrumbRoute,
  type BreadcrumbRouteDefinition,
} from "./breadcrumbs";

const ROUTES = Object.keys(BREADCRUMB_ROUTES) as BreadcrumbRoute[];
const ALL_ROLES = [
  "field_visitor",
  "website_admin",
  "reporting_manager",
  "inventory_user",
  "master_data_admin",
  "system_admin",
  "accounts",
];

describe("Flow 03 shared breadcrumb route map", () => {
  it("defines a non-empty label and valid parent for every mapped route", () => {
    for (const route of ROUTES) {
      const entry: BreadcrumbRouteDefinition = BREADCRUMB_ROUTES[route];
      expect(entry.label.trim().length, route).toBeGreaterThan(0);
      if (entry.parent) {
        expect(
          Object.prototype.hasOwnProperty.call(BREADCRUMB_ROUTES, entry.parent),
          `${route} parent ${entry.parent}`,
        ).toBe(true);
      }
    }
  });

  it("resolves topbar crumbs for exact static pathnames only", () => {
    expect(
      breadcrumbTrailForPathname("/queue", ["reporting_manager"]),
    ).toEqual([
      { label: "Home", href: "/" },
      { label: "Centre approvals", current: true },
    ]);
    expect(
      breadcrumbTrailForPathname("/commercial/approvals/", ["accounts"]),
    ).toEqual([
      { label: "Home", href: "/" },
      { label: "Commercial register", href: "/commercial" },
      { label: "Commercial approvals", current: true },
    ]);
    // Dynamic detail routes keep their page-level entity-specific Breadcrumbs.
    expect(
      breadcrumbTrailForPathname("/queue/req-1", ["reporting_manager"]),
    ).toEqual([]);
    expect(breadcrumbTrailForPathname("/unknown", ["system_admin"])).toEqual(
      [],
    );
  });

  it("builds the Centre approvals landing trail with Home first", () => {
    expect(
      breadcrumbTrail("/queue", ["reporting_manager"], { includeHome: true }),
    ).toEqual([
      { label: "Home", href: "/" },
      { label: "Centre approvals", current: true },
    ]);
  });

  it("uses the shared hierarchy for detail routes", () => {
    const cases: Array<{
      route: BreadcrumbRoute;
      currentLabel: string;
      labels: string[];
      hrefs: Array<string | undefined>;
    }> = [
      {
        route: "/queue/[id]",
        currentLabel: "Create centre",
        labels: ["Centre approvals", "Create centre"],
        hrefs: ["/queue", undefined],
      },
      {
        route: "/tickets/[id]",
        currentLabel: "TKT-1",
        labels: ["Service tickets", "TKT-1"],
        hrefs: ["/tickets", undefined],
      },
      {
        route: "/centres/[id]",
        currentLabel: "Sunrise Diagnostic Centre",
        labels: ["Centre directory", "Sunrise Diagnostic Centre"],
        hrefs: ["/centres", undefined],
      },
      {
        route: "/inventory/[id]",
        currentLabel: "MAT-1",
        labels: ["Inventory", "MAT-1"],
        hrefs: ["/inventory", undefined],
      },
      {
        route: "/inventory/materials/[id]",
        currentLabel: "MAT-1",
        labels: ["Materials", "MAT-1"],
        hrefs: ["/inventory/materials", undefined],
      },
      {
        route: "/inventory/transfers/new",
        currentLabel: "New transfer",
        labels: ["Stock transfers", "New transfer"],
        hrefs: ["/inventory/transfers", undefined],
      },
      {
        route: "/inventory/transfers/[id]",
        currentLabel: "TRF-1",
        labels: ["Stock transfers", "TRF-1"],
        hrefs: ["/inventory/transfers", undefined],
      },
      {
        route: "/submissions/[id]",
        currentLabel: "Submission",
        labels: ["Centre approvals", "Submission"],
        hrefs: ["/queue", undefined],
      },
    ];
    for (const entry of cases) {
      const trail = breadcrumbTrail(entry.route, ["system_admin"], {
        currentLabel: entry.currentLabel,
      });
      expect(trail.map((item) => item.label), entry.route).toEqual(entry.labels);
      expect(trail.map((item) => item.href), entry.route).toEqual(entry.hrefs);
      expect(trail.at(-1)?.current).toBe(true);
    }
  });

  it("preserves a validated filtered list returnTo as the direct parent href", () => {
    const trail = breadcrumbTrail("/queue/[id]", ["reporting_manager"], {
      currentLabel: "Update centre",
      parentHref: "/queue?status=approved&cursor=cur-1",
    });
    expect(trail).toEqual([
      {
        label: "Centre approvals",
        href: "/queue?status=approved&cursor=cur-1",
      },
      { label: "Update centre", current: true },
    ]);
  });
});

describe("Flow 03 role-safe breadcrumb links", () => {
  it("links only ancestors the current roles can open", () => {
    for (const route of ROUTES) {
      for (const role of ALL_ROLES) {
        const trail = breadcrumbTrail(route, [role], {
          includeHome: true,
          currentLabel: "Current",
        });
        for (const item of trail) {
          if (!item.href || item.href === "/") continue;
          const pathname = item.href.split(/[?#]/, 1)[0];
          expect(
            canAccessPath([role], pathname),
            `${role} ${route} -> ${item.href}`,
          ).toBe(true);
        }
        const current = trail.at(-1);
        expect(current?.current).toBe(true);
        expect(current?.href).toBeUndefined();
      }
    }
  });

  it("renders inaccessible parent crumbs as plain text instead of /no-access links", () => {
    const parentOf = (route: BreadcrumbRoute, role: string) =>
      breadcrumbTrail(route, [role], { currentLabel: "Current" })[0];

    // Submissions: approvers can open /queue; inventory and website admins cannot.
    for (const role of APPROVER_ROLES) {
      expect(parentOf("/submissions/[id]", role)).toEqual({
        label: "Centre approvals",
        href: "/queue",
      });
    }
    for (const role of ["inventory_user", "website_admin"]) {
      expect(INTERNAL_ROLES).toContain(role);
      expect(canAccessPath([role], "/queue")).toBe(false);
      expect(parentOf("/submissions/[id]", role)).toEqual({
        label: "Centre approvals",
        href: undefined,
      });
    }

    // Other detail parents follow the same rule.
    expect(parentOf("/tickets/[id]", "reporting_manager")).toEqual({
      label: "Service tickets",
      href: "/tickets",
    });
    expect(parentOf("/tickets/[id]", "field_visitor")).toEqual({
      label: "Service tickets",
      href: undefined,
    });
    expect(parentOf("/centres/[id]", "reporting_manager")).toEqual({
      label: "Centre directory",
      href: "/centres",
    });
    expect(parentOf("/centres/[id]", "website_admin")).toEqual({
      label: "Centre directory",
      href: undefined,
    });
    expect(parentOf("/inventory/materials/[id]", "inventory_user")).toEqual({
      label: "Materials",
      href: "/inventory/materials",
    });
    expect(parentOf("/inventory/materials/[id]", "reporting_manager")).toEqual({
      label: "Materials",
      href: undefined,
    });
    expect(parentOf("/inventory/transfers/[id]", "inventory_user")).toEqual({
      label: "Stock transfers",
      href: "/inventory/transfers",
    });
  });

  it("keeps filtered returnTo hrefs only for roles that can open the queue", () => {
    const travel = (role: string) =>
      breadcrumbTrail("/queue/[id]", [role], {
        currentLabel: "Update centre",
        parentHref: "/queue?status=approved&cursor=cur-1",
      })[0];
    expect(travel("reporting_manager")).toEqual({
      label: "Centre approvals",
      href: "/queue?status=approved&cursor=cur-1",
    });
    expect(travel("inventory_user")).toEqual({
      label: "Centre approvals",
      href: undefined,
    });
  });

  it("shows Home as plain text when the session has no permitted role home", () => {
    expect(safeBreadcrumbHref(["reporting_manager"], "/")).toBe("/");
    expect(safeBreadcrumbHref([], "/")).toBeUndefined();
    expect(safeBreadcrumbHref(["unexpected_role"], "/")).toBeUndefined();
    expect(safeBreadcrumbHref(["system_admin"], "//evil.example")).toBeUndefined();
    expect(safeBreadcrumbHref(["system_admin"], "https://evil.example")).toBeUndefined();
  });
});

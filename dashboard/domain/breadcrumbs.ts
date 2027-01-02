// Shared route → label + parent map for breadcrumbs (Flow 03).
//
// Pure domain module: no API calls. Pages pass the current session roles to
// the Breadcrumbs component so inaccessible ancestors render as plain text;
// server-side requireRole remains the authorization source of truth.

import { canAccessPath, homeRouteForRoles } from "./access";

export interface BreadcrumbRouteDefinition {
  label: string;
  parent?: string;
}

export const BREADCRUMB_ROUTES = {
  "/queue": { label: "Centre approvals" },
  "/queue/[id]": { label: "Change request", parent: "/queue" },
  "/tickets": { label: "Service tickets" },
  "/tickets/[id]": { label: "Ticket", parent: "/tickets" },
  "/commercial": { label: "Commercial register" },
  "/commercial/approvals": {
    label: "Commercial approvals",
    parent: "/commercial",
  },
  "/commercial/finance-export": {
    label: "Finance export",
    parent: "/commercial",
  },
  "/commercial/quotations/[id]": {
    label: "Quotation",
    parent: "/commercial",
  },
  "/commercial/quotations/new": {
    label: "New quotation",
    parent: "/commercial",
  },
  "/inventory": { label: "Inventory" },
  "/inventory/[id]": { label: "Material movement", parent: "/inventory" },
  "/inventory/materials": { label: "Materials" },
  "/inventory/materials/[id]": {
    label: "Material",
    parent: "/inventory/materials",
  },
  "/inventory/materials/new": {
    label: "New material",
    parent: "/inventory/materials",
  },
  "/inventory/materials/[id]/edit": {
    label: "Edit material",
    parent: "/inventory/materials",
  },
  "/inventory/receipts": { label: "Supplier receipts" },
  "/inventory/transfers": { label: "Stock transfers" },
  "/inventory/transfers/new": {
    label: "New transfer",
    parent: "/inventory/transfers",
  },
  "/inventory/transfers/[id]": {
    label: "Transfer",
    parent: "/inventory/transfers",
  },
  "/inventory/cycle-counts": { label: "Cycle counts" },
  "/inventory/cycle-counts/new": {
    label: "New cycle count",
    parent: "/inventory/cycle-counts",
  },
  "/inventory/cycle-counts/[id]": {
    label: "Cycle count",
    parent: "/inventory/cycle-counts",
  },
  "/inventory/locations": { label: "Stock locations" },
  "/inventory/holds": { label: "Stock holds" },
  "/centres": { label: "Centre directory" },
  "/centres/[id]": { label: "Centre", parent: "/centres" },
  "/submissions/[id]": { label: "Submission", parent: "/queue" },
  "/reports": { label: "Reports" },
  "/equipment/review": { label: "Model review" },
  "/equipment/[id]": { label: "Equipment history", parent: "/equipment/review" },
  "/audit": { label: "Audit trail" },
  "/notifications": { label: "Notifications" },
  "/admin/models": { label: "Catalogue models" },
  "/admin/service-types": { label: "Service types" },
  "/admin/services": { label: "Services" },
  "/admin/users": { label: "Users" },
  "/admin/teams": { label: "Teams" },
  "/admin/config": { label: "Configuration" },
  "/admin/import": { label: "Bulk import" },
} satisfies Record<string, BreadcrumbRouteDefinition>;

export type BreadcrumbRoute = keyof typeof BREADCRUMB_ROUTES;

export interface BreadcrumbItem {
  label: string;
  href?: string;
  current?: boolean;
}

export interface BreadcrumbOptions {
  /** Override the dynamic final crumb (e.g. a ticket code). */
  currentLabel?: string;
  /** Preserve a validated filtered list URL for the direct parent. */
  parentHref?: string;
  /** Prefix a Home crumb for top-level landing pages. */
  includeHome?: boolean;
}

const ROUTES: Record<string, BreadcrumbRouteDefinition> = BREADCRUMB_ROUTES;

// Only emit an href when the current roles can actually open the ancestor.
// Root "/" is role-safe when the session has a permitted role home (it
// redirects to homeRouteForRoles). Query strings are preserved on safe links.
export function safeBreadcrumbHref(
  roles: string[],
  target: string | undefined,
): string | undefined {
  if (!target || !target.startsWith("/") || target.startsWith("//")) {
    return undefined;
  }
  if (target === "/") {
    return homeRouteForRoles(roles) !== "/no-access" ? "/" : undefined;
  }
  const pathname = target.split(/[?#]/, 1)[0];
  if (!pathname) return undefined;
  return canAccessPath(roles, pathname) ? target : undefined;
}

const STATIC_ROUTE_KEYS = Object.keys(BREADCRUMB_ROUTES).filter(
  (route) => !route.includes("["),
) as BreadcrumbRoute[];

// Flow 03 row 10: resolve a topbar breadcrumb from the current pathname for
// exact static routes only. Dynamic detail routes return an empty trail so the
// entity-specific page-level <Breadcrumbs> remains the single trail there.
export function breadcrumbTrailForPathname(
  pathname: string,
  roles: string[] = [],
  options: { includeHome?: boolean } = {},
): BreadcrumbItem[] {
  const clean = pathname.split(/[?#]/, 1)[0] ?? "";
  const normalised =
    clean.length > 1 && clean.endsWith("/") ? clean.slice(0, -1) : clean;
  const route = STATIC_ROUTE_KEYS.find((key) => key === normalised);
  if (!route) return [];
  return breadcrumbTrail(route, roles, {
    includeHome: options.includeHome ?? true,
  });
}

export function breadcrumbTrail(
  route: BreadcrumbRoute,
  roles: string[] = [],
  options: BreadcrumbOptions = {},
): BreadcrumbItem[] {
  const chain: Array<{
    pattern: BreadcrumbRoute;
    definition: BreadcrumbRouteDefinition;
  }> = [];
  const seen = new Set<string>();
  let cursor: string | undefined = route;
  while (cursor && !seen.has(cursor)) {
    seen.add(cursor);
    const definition: BreadcrumbRouteDefinition | undefined = ROUTES[cursor];
    if (!definition) break;
    chain.unshift({
      pattern: cursor as BreadcrumbRoute,
      definition,
    });
    cursor = definition.parent;
  }
  if (chain.length === 0) return [];

  const items: BreadcrumbItem[] = [];
  if (options.includeHome) {
    items.push({ label: "Home", href: safeBreadcrumbHref(roles, "/") });
  }
  chain.forEach((entry, index) => {
    const isCurrent = index === chain.length - 1;
    if (isCurrent) {
      items.push({
        label: options.currentLabel ?? entry.definition.label,
        current: true,
      });
      return;
    }
    const isDirectParent = index === chain.length - 2;
    const href =
      isDirectParent && options.parentHref !== undefined
        ? options.parentHref
        : entry.pattern;
    items.push({
      label: entry.definition.label,
      href: safeBreadcrumbHref(roles, href),
    });
  });
  return items;
}

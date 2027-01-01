// Shared role sets, navigation and route access map (MW-06 / DEC-02).
//
// Pure domain module: safe to import from client components (NavLinks) and
// server modules (auth.ts, pages, login/callback). Page guards and the nav
// renderer must agree on these mappings.

export const APPROVER_ROLES = [
  "reporting_manager",
  "master_data_admin",
  "system_admin",
];

export const TICKET_APPROVER_ROLES = ["reporting_manager", "system_admin"];

// T14/D7: Accounts user approves quotations commercially (backend RoleCode.accounts).
export const ACCOUNTS_ROLES = ["accounts"];

// T14/D7 + design §12: commercial pages, the approval decide action and the
// finance export belong to the commercial union of web preparers/approvers
// and accounts. master_data_admin is removed from commercial authority
// (it stays master data / centre approvals; those keep APPROVER_ROLES).
export const COMMERCIAL_ROLES = [
  "reporting_manager",
  "system_admin",
  "accounts",
];

export const INVENTORY_ROLES = ["inventory_user", "master_data_admin", "system_admin"];

export const MODEL_REVIEW_ROLES = ["master_data_admin", "system_admin"];

export const MASTER_DATA_ROLES = ["master_data_admin", "system_admin"];

// MW-14 / DEC-07: global /audit viewer + CSV export (permitted master-data and
// system-admin roles only; operational history stays on MW-11 detail tabs).
export const AUDIT_ROLES = ["master_data_admin", "system_admin"];

// DEC-02 / MW-04: cost price and stock valuation are restricted to these
// roles (mirrors backend COST_ROLES). Commercial fields are edited by the
// same set; inventory_user sees sale price/GST read-only and no cost.
export const COST_ROLES = ["master_data_admin", "system_admin"];

// DEC-01 / MW-01.1: opening stock is direct-posted only by inventory users or
// system admins (mirrors backend OPENING_STOCK_ROLES).
export const OPENING_STOCK_ROLES = ["inventory_user", "system_admin"];

// DEC-01 / MW-18: supplier receipts are direct-posted by inventory users and
// system admins (mirrors backend RECEIPT_ROLES). Read list is INVENTORY_ROLES.
export const RECEIPT_ROLES = ["inventory_user", "system_admin"];

// DEC-01 / MW-19: transfer dispatch/receive/cancel use stock-posting roles.
export const TRANSFER_ROLES = ["inventory_user", "system_admin"];

// T14/Q6: parts release/reversal are inventory functions (mirrors backend
// PARTS_RELEASE_ROLES); T15 release now deducts stock atomically.
export const PARTS_RELEASE_ROLES = ["inventory_user", "system_admin"];

// DEC-09 / MW-07: negative-stock override approval is restricted to these
// roles (mirrors backend OVERRIDE_ROLES; resolved actor only).
export const OVERRIDE_ROLES = ["inventory_user", "system_admin"];

export const SYSTEM_ADMIN_ROLES = ["system_admin"];

// MW-16 / DEC-08: every authenticated role can open its own notification inbox;
// the admin delivery monitor inside /notifications stays system_admin only.
export const AUTHENTICATED_ROLES = [
  "field_visitor",
  "reporting_manager",
  "master_data_admin",
  "inventory_user",
  "website_admin",
  "system_admin",
  "accounts",
];

export const REPORT_VIEW_ROLES = [
  "reporting_manager",
  "master_data_admin",
  "system_admin",
  "inventory_user",
];

export const INTERNAL_ROLES = [
  ...APPROVER_ROLES,
  ...TICKET_APPROVER_ROLES,
  "inventory_user",
  "website_admin",
];

// MDA-263 / MDA-269 / BRD v1.0 §2.3 Centre master matrix: reporting_manager
// (read), master_data_admin, inventory_user (read), system_admin. Website
// admin has NO centre master access (catalogue publication only). Mirrors
// backend CENTRE_READ_ROLES minus the field app role.
export const CENTRE_ROLES = [...APPROVER_ROLES, "inventory_user"];

export const ROLE_LABELS: Record<string, string> = {
  field_visitor: "Field visitor",
  reporting_manager: "Reporting manager",
  master_data_admin: "Master data admin",
  inventory_user: "Inventory user",
  website_admin: "Website admin",
  system_admin: "System admin",
  accounts: "Accounts user",
};

export function roleLabel(role: string): string {
  return ROLE_LABELS[role] ?? role;
}

export type NavGroupId =
  | "work"
  | "inventory"
  | "master_data"
  | "insight"
  | "admin";

export interface NavGroup {
  id: NavGroupId;
  label: string;
}

// MDA-309 / NAV-UX-02: the sidebar is grouped by workflow area instead of one
// flat list. Groups with no role-visible links are omitted by
// visibleNavGroups(); every link still carries its own role set.
export const NAV_GROUPS: NavGroup[] = [
  { id: "work", label: "Work" },
  { id: "inventory", label: "Inventory" },
  { id: "master_data", label: "Master data" },
  { id: "insight", label: "Insight" },
  { id: "admin", label: "Administration" },
];

export interface NavLink {
  href: string;
  label: string;
  roles: string[];
  group: NavGroupId;
}

// Truthful navigation: every link renders only for the roles that can open
// its target page (the page repeats the same gate server-side). Links are
// ordered within their NAV_GROUPS section.
export const NAV_LINKS: NavLink[] = [
  {
    href: "/queue",
    label: "Centre approvals",
    roles: APPROVER_ROLES,
    group: "work",
  },
  {
    href: "/tickets",
    label: "Service tickets",
    roles: TICKET_APPROVER_ROLES,
    group: "work",
  },
  {
    href: "/commercial",
    label: "Commercial register",
    roles: COMMERCIAL_ROLES,
    group: "work",
  },
  {
    href: "/commercial/approvals",
    label: "Commercial approvals",
    roles: COMMERCIAL_ROLES,
    group: "work",
  },
  {
    href: "/inventory",
    label: "Inventory",
    roles: INVENTORY_ROLES,
    group: "inventory",
  },
  {
    href: "/inventory/materials",
    label: "Materials",
    roles: INVENTORY_ROLES,
    group: "inventory",
  },
  {
    href: "/inventory/receipts",
    label: "Supplier receipts",
    roles: INVENTORY_ROLES,
    group: "inventory",
  },
  {
    href: "/inventory/transfers",
    label: "Stock transfers",
    roles: INVENTORY_ROLES,
    group: "inventory",
  },
  {
    href: "/inventory/cycle-counts",
    label: "Cycle counts",
    roles: INVENTORY_ROLES,
    group: "inventory",
  },
  {
    href: "/inventory/locations",
    label: "Stock locations",
    roles: INVENTORY_ROLES,
    group: "inventory",
  },
  {
    href: "/inventory/holds",
    label: "Stock holds",
    roles: INVENTORY_ROLES,
    group: "inventory",
  },
  {
    href: "/centres",
    label: "Centre directory",
    roles: CENTRE_ROLES,
    group: "master_data",
  },
  {
    href: "/admin/models",
    label: "Catalogue models",
    roles: MASTER_DATA_ROLES,
    group: "master_data",
  },
  {
    href: "/admin/service-types",
    label: "Service types",
    roles: MASTER_DATA_ROLES,
    group: "master_data",
  },
  {
    href: "/admin/services",
    label: "Services",
    roles: MASTER_DATA_ROLES,
    group: "master_data",
  },
  {
    href: "/equipment/review",
    label: "Model review",
    roles: MODEL_REVIEW_ROLES,
    group: "master_data",
  },
  {
    href: "/admin/import",
    label: "Bulk import",
    roles: MASTER_DATA_ROLES,
    group: "master_data",
  },
  {
    href: "/reports",
    label: "Reports",
    roles: AUTHENTICATED_ROLES,
    group: "insight",
  },
  {
    href: "/audit",
    label: "Audit",
    roles: AUDIT_ROLES,
    group: "insight",
  },
  {
    href: "/notifications",
    label: "Notifications",
    roles: AUTHENTICATED_ROLES,
    group: "insight",
  },
  {
    href: "/admin/users",
    label: "Users",
    roles: SYSTEM_ADMIN_ROLES,
    group: "admin",
  },
  {
    href: "/admin/teams",
    label: "Teams",
    roles: SYSTEM_ADMIN_ROLES,
    group: "admin",
  },
  {
    href: "/admin/config",
    label: "Configuration",
    roles: SYSTEM_ADMIN_ROLES,
    group: "admin",
  },
];

// Route → allowed roles map for implemented pages (plus the planned /audit
// gate from MW-14; its nav link renders once the page exists). Longer prefixes
// win when matching nested paths.
export const ROUTE_ACCESS: Record<string, readonly string[]> = {
  "/queue": APPROVER_ROLES,
  "/tickets": TICKET_APPROVER_ROLES,
  "/commercial": COMMERCIAL_ROLES,
  "/inventory": INVENTORY_ROLES,
  "/inventory/materials": INVENTORY_ROLES,
  "/inventory/receipts": INVENTORY_ROLES,
  "/inventory/transfers": INVENTORY_ROLES,
  "/inventory/cycle-counts": INVENTORY_ROLES,
  "/inventory/locations": INVENTORY_ROLES,
  "/inventory/holds": INVENTORY_ROLES,
  "/centres": CENTRE_ROLES,
  "/submissions": INTERNAL_ROLES,
  "/reports": AUTHENTICATED_ROLES,
  "/notifications": AUTHENTICATED_ROLES,
  "/equipment": MODEL_REVIEW_ROLES,
  "/equipment/review": MODEL_REVIEW_ROLES,
  "/admin/models": MASTER_DATA_ROLES,
  "/admin/service-types": MASTER_DATA_ROLES,
  "/admin/services": MASTER_DATA_ROLES,
  "/admin/users": SYSTEM_ADMIN_ROLES,
  "/admin/teams": SYSTEM_ADMIN_ROLES,
  "/admin/config": SYSTEM_ADMIN_ROLES,
  "/audit": AUDIT_ROLES,
  "/admin/import": MASTER_DATA_ROLES,
};

export function rolesAllow(roles: string[], allowed: readonly string[]): boolean {
  return allowed.some((role) => roles.includes(role));
}

export function visibleNavLinks(roles: string[] = []): NavLink[] {
  return NAV_LINKS.filter((link) => rolesAllow(roles, link.roles));
}

export interface VisibleNavGroup extends NavGroup {
  links: NavLink[];
}

// Grouped, role-filtered navigation view for the sidebar (MDA-309). Empty
// groups are dropped so a role only sees sections it can actually open.
export function visibleNavGroups(roles: string[] = []): VisibleNavGroup[] {
  const visible = visibleNavLinks(roles);
  const groups: VisibleNavGroup[] = [];
  for (const group of NAV_GROUPS) {
    const links = visible.filter((link) => link.group === group.id);
    if (links.length > 0) groups.push({ ...group, links });
  }
  return groups;
}

export function activeNavHref(
  pathname: string,
  links: NavLink[] = NAV_LINKS,
): string | null {
  let best: string | null = null;
  for (const link of links) {
    const matches =
      pathname === link.href || pathname.startsWith(`${link.href}/`);
    if (matches && (best === null || link.href.length > best.length)) {
      best = link.href;
    }
  }
  return best;
}

export function canAccessPath(roles: string[], pathname: string): boolean {
  let bestRoute: string | null = null;
  for (const route of Object.keys(ROUTE_ACCESS)) {
    const matches = pathname === route || pathname.startsWith(`${route}/`);
    if (matches && (bestRoute === null || route.length > bestRoute.length)) {
      bestRoute = route;
    }
  }
  if (bestRoute === null) return false;
  return rolesAllow(roles, ROUTE_ACCESS[bestRoute]);
}

// MDA-311 / NAV-UX-04: explicit role home mapping instead of deriving the
// landing route from the first visible sidebar link. Destinations preserve the
// existing role homes (no product-level overview page was added); a dedicated
// overview/landing decision remains tracked separately.
export const ROLE_HOME: Record<string, string> = {
  field_visitor: "/notifications",
  website_admin: "/notifications",
  inventory_user: "/inventory",
  reporting_manager: "/queue",
  master_data_admin: "/queue",
  system_admin: "/queue",
  accounts: "/commercial/approvals",
};

// Deterministic precedence when a session holds multiple roles; mirrors the
// previous first-visible-link behaviour (approval queue → inventory → inbox).
export const ROLE_HOME_PRIORITY = [
  "reporting_manager",
  "accounts",
  "master_data_admin",
  "system_admin",
  "inventory_user",
  "website_admin",
  "field_visitor",
] as const;

export function homeRouteForRoles(roles: string[] = []): string {
  for (const role of ROLE_HOME_PRIORITY) {
    if (roles.includes(role)) return ROLE_HOME[role];
  }
  for (const role of roles) {
    const home = ROLE_HOME[role];
    if (home) return home;
  }
  return "/no-access";
}

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  APPROVER_ROLES,
  INTERNAL_ROLES,
  INVENTORY_ROLES,
  MASTER_DATA_ROLES,
  MODEL_REVIEW_ROLES,
  REPORT_VIEW_ROLES,
  ROUTE_ACCESS,
  SYSTEM_ADMIN_ROLES,
  TICKET_APPROVER_ROLES,
} from "../domain/access";

const DASHBOARD_ROOT = fileURLToPath(new URL("../", import.meta.url));

const CONSTANTS: Record<string, string[]> = {
  APPROVER_ROLES,
  INTERNAL_ROLES,
  INVENTORY_ROLES,
  MASTER_DATA_ROLES,
  MODEL_REVIEW_ROLES,
  REPORT_VIEW_ROLES,
  SYSTEM_ADMIN_ROLES,
  TICKET_APPROVER_ROLES,
};

const PAGES: Record<string, string> = {
  "app/(app)/queue/page.tsx": "/queue",
  "app/(app)/queue/[id]/page.tsx": "/queue",
  "app/(app)/tickets/page.tsx": "/tickets",
  "app/(app)/tickets/[id]/page.tsx": "/tickets",
  "app/(app)/commercial/page.tsx": "/commercial",
  "app/(app)/commercial/approvals/page.tsx": "/commercial",
  "app/(app)/commercial/finance-export/page.tsx": "/commercial",
  "app/(app)/inventory/page.tsx": "/inventory",
  "app/(app)/inventory/[id]/page.tsx": "/inventory",
  "app/(app)/inventory/locations/page.tsx": "/inventory/locations",
  "app/(app)/inventory/holds/page.tsx": "/inventory/holds",
  "app/(app)/inventory/materials/page.tsx": "/inventory/materials",
  "app/(app)/inventory/materials/new/page.tsx": "/inventory/materials",
  "app/(app)/inventory/materials/[id]/page.tsx": "/inventory/materials",
  "app/(app)/inventory/materials/[id]/edit/page.tsx": "/inventory/materials",
  "app/(app)/centres/page.tsx": "/centres",
  "app/(app)/centres/[id]/page.tsx": "/centres",
  "app/(app)/submissions/[id]/page.tsx": "/submissions",
  "app/(app)/reports/page.tsx": "/reports",
  "app/(app)/equipment/review/page.tsx": "/equipment/review",
  "app/(app)/admin/models/page.tsx": "/admin/models",
  "app/(app)/admin/service-types/page.tsx": "/admin/service-types",
  "app/(app)/admin/users/page.tsx": "/admin/users",
  "app/(app)/admin/teams/page.tsx": "/admin/teams",
  "app/(app)/admin/config/page.tsx": "/admin/config",
};

const ACTIONS: Record<string, string[]> = {
  "app/(app)/admin/models/actions.ts": MASTER_DATA_ROLES,
  "app/(app)/admin/service-types/actions.ts": MASTER_DATA_ROLES,
  "app/(app)/admin/users/actions.ts": SYSTEM_ADMIN_ROLES,
  "app/(app)/admin/teams/actions.ts": SYSTEM_ADMIN_ROLES,
  "app/(app)/commercial/approvals/actions.ts": APPROVER_ROLES,
  "app/(app)/equipment/review/actions.ts": MODEL_REVIEW_ROLES,
  "app/(app)/inventory/[id]/actions.ts": INVENTORY_ROLES,
  "app/(app)/inventory/holds/actions.ts": INVENTORY_ROLES,
  "app/(app)/inventory/locations/actions.ts": INVENTORY_ROLES,
  "app/(app)/inventory/materials/actions.ts": INVENTORY_ROLES,
  "app/(app)/queue/[id]/actions.ts": APPROVER_ROLES,
  "app/(app)/tickets/[id]/actions.ts": TICKET_APPROVER_ROLES,
};

function requireRoleNames(source: string): string[] {
  return Array.from(
    source.matchAll(/requireRole\(\s*([A-Z_]+)\s*\)/g),
    (match) => match[1],
  );
}

describe("MW-06 page and action guards match the shared route map", () => {
  for (const [file, route] of Object.entries(PAGES)) {
    it(`${file} gates ${route} with the route's allowed roles`, () => {
      const guards = requireRoleNames(
        readFileSync(join(DASHBOARD_ROOT, file), "utf8"),
      );
      expect(guards.length).toBeGreaterThan(0);
      const allowed = ROUTE_ACCESS[route];
      for (const name of guards) {
        const roles = CONSTANTS[name];
        expect(roles, `unknown role constant ${name}`).toBeDefined();
        expect(new Set(roles)).toEqual(new Set(allowed));
      }
    });
  }

  for (const [file, expected] of Object.entries(ACTIONS)) {
    it(`${file} repeats the role gate on every action`, () => {
      const guards = requireRoleNames(
        readFileSync(join(DASHBOARD_ROOT, file), "utf8"),
      );
      expect(guards.length).toBeGreaterThan(0);
      for (const name of guards) {
        expect(new Set(CONSTANTS[name])).toEqual(new Set(expected));
      }
    });
  }
});

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  ACCOUNTS_ROLES,
  APPROVER_ROLES,
  AUTHENTICATED_ROLES,
  AUDIT_ROLES,
  CENTRE_ROLES,
  COMMERCIAL_ROLES,
  INTERNAL_ROLES,
  INVENTORY_ROLES,
  MASTER_DATA_ROLES,
  MODEL_REVIEW_ROLES,
  OPENING_STOCK_ROLES,
  PARTS_RELEASE_ROLES,
  RECEIPT_ROLES,
  REPORT_VIEW_ROLES,
  ROUTE_ACCESS,
  SYSTEM_ADMIN_ROLES,
  TICKET_APPROVER_ROLES,
  TRANSFER_ROLES,
} from "../domain/access";

const DASHBOARD_ROOT = fileURLToPath(new URL("../", import.meta.url));

const CONSTANTS: Record<string, string[]> = {
  ACCOUNTS_ROLES,
  APPROVER_ROLES,
  AUTHENTICATED_ROLES,
  AUDIT_ROLES,
  CENTRE_ROLES,
  COMMERCIAL_ROLES,
  INTERNAL_ROLES,
  INVENTORY_ROLES,
  MASTER_DATA_ROLES,
  MODEL_REVIEW_ROLES,
  OPENING_STOCK_ROLES,
  PARTS_RELEASE_ROLES,
  RECEIPT_ROLES,
  REPORT_VIEW_ROLES,
  SYSTEM_ADMIN_ROLES,
  TICKET_APPROVER_ROLES,
  TRANSFER_ROLES,
};

const PAGES: Record<string, string> = {
  "app/(app)/queue/page.tsx": "/queue",
  "app/(app)/queue/[id]/page.tsx": "/queue",
  "app/(app)/tickets/page.tsx": "/tickets",
  "app/(app)/tickets/[id]/page.tsx": "/tickets",
  "app/(app)/commercial/page.tsx": "/commercial",
  "app/(app)/commercial/approvals/page.tsx": "/commercial",
  "app/(app)/commercial/finance-export/page.tsx": "/commercial",
  "app/(app)/commercial/quotations/[id]/page.tsx": "/commercial",
  "app/(app)/commercial/quotations/new/page.tsx": "/commercial",
  "app/(app)/inventory/page.tsx": "/inventory",
  "app/(app)/inventory/new/page.tsx": "/inventory",
  "app/(app)/inventory/[id]/page.tsx": "/inventory",
  "app/(app)/inventory/locations/page.tsx": "/inventory/locations",
  "app/(app)/inventory/holds/page.tsx": "/inventory/holds",
  "app/(app)/inventory/receipts/page.tsx": "/inventory/receipts",
  "app/(app)/inventory/transfers/page.tsx": "/inventory/transfers",
  "app/(app)/inventory/transfers/new/page.tsx": "/inventory/transfers",
  "app/(app)/inventory/transfers/[id]/page.tsx": "/inventory/transfers",
  "app/(app)/inventory/cycle-counts/page.tsx": "/inventory/cycle-counts",
  "app/(app)/inventory/cycle-counts/new/page.tsx": "/inventory/cycle-counts",
  "app/(app)/inventory/cycle-counts/[id]/page.tsx": "/inventory/cycle-counts",
  "app/(app)/inventory/materials/page.tsx": "/inventory/materials",
  "app/(app)/inventory/materials/new/page.tsx": "/inventory/materials",
  "app/(app)/inventory/materials/[id]/page.tsx": "/inventory/materials",
  "app/(app)/inventory/materials/[id]/edit/page.tsx": "/inventory/materials",
  "app/(app)/centres/page.tsx": "/centres",
  "app/(app)/centres/[id]/page.tsx": "/centres",
  "app/(app)/submissions/[id]/page.tsx": "/submissions",
  "app/(app)/reports/page.tsx": "/reports",
  "app/(app)/audit/page.tsx": "/audit",
  "app/(app)/notifications/page.tsx": "/notifications",
  "app/(app)/equipment/review/page.tsx": "/equipment/review",
  "app/(app)/equipment/[id]/page.tsx": "/equipment",
  "app/(app)/admin/models/page.tsx": "/admin/models",
  "app/(app)/admin/service-types/page.tsx": "/admin/service-types",
  "app/(app)/admin/services/page.tsx": "/admin/services",
  "app/(app)/admin/users/page.tsx": "/admin/users",
  "app/(app)/admin/teams/page.tsx": "/admin/teams",
  "app/(app)/admin/config/page.tsx": "/admin/config",
  "app/(app)/admin/import/page.tsx": "/admin/import",
};

const ACTIONS: Record<string, string[] | Record<string, string[]>> = {
  "app/(app)/admin/import/actions.ts": MASTER_DATA_ROLES,
  "app/(app)/admin/models/actions.ts": MASTER_DATA_ROLES,
  "app/(app)/admin/service-types/actions.ts": MASTER_DATA_ROLES,
  "app/(app)/admin/services/actions.ts": MASTER_DATA_ROLES,
  "app/(app)/admin/users/actions.ts": SYSTEM_ADMIN_ROLES,
  "app/(app)/admin/teams/actions.ts": SYSTEM_ADMIN_ROLES,
  "app/(app)/commercial/approvals/actions.ts": COMMERCIAL_ROLES,
  // T14: quotation lifecycle actions keep the web-preparer gate except
  // verify-stock, which mirrors the backend require_inventory role gate.
  "app/(app)/commercial/quotations/actions.ts": {
    searchQuotationMaterialsAction: TICKET_APPROVER_ROLES,
    searchQuotationServicesAction: TICKET_APPROVER_ROLES,
  },
  "app/(app)/commercial/quotations/[id]/actions.ts": {
    issueQuotationAction: TICKET_APPROVER_ROLES,
    verifyStockAction: INVENTORY_ROLES,
    sendForAcceptanceAction: TICKET_APPROVER_ROLES,
    createQuotationAction: TICKET_APPROVER_ROLES,
    updateQuotationAction: TICKET_APPROVER_ROLES,
    acceptQuotationAction: TICKET_APPROVER_ROLES,
    rejectQuotationAction: TICKET_APPROVER_ROLES,
    amendQuotationAction: TICKET_APPROVER_ROLES,
    generateQuotationPdfAction: TICKET_APPROVER_ROLES,
    sendQuotationAction: TICKET_APPROVER_ROLES,
    savePurchaseOrderAction: TICKET_APPROVER_ROLES,
    approvePurchaseOrderAction: TICKET_APPROVER_ROLES,
    createReleaseAction: PARTS_RELEASE_ROLES,
    reverseReleaseAction: PARTS_RELEASE_ROLES,
  },
  "app/(app)/equipment/review/actions.ts": MODEL_REVIEW_ROLES,
  "app/(app)/inventory/[id]/actions.ts": INVENTORY_ROLES,
  "app/(app)/inventory/actions.ts": INVENTORY_ROLES,
  // MW-01.2: the shared S5 action file has two actions with distinct gates:
  // opening stock (direct-post roles) and adjustment (any inventory role).
  "app/(app)/inventory/new/actions.ts": {
    createOpeningStockAction: OPENING_STOCK_ROLES,
    createAdjustmentAction: INVENTORY_ROLES,
  },
  "app/(app)/inventory/cycle-counts/actions.ts": {
    createCountAction: INVENTORY_ROLES,
    previewCountSetupAction: INVENTORY_ROLES,
    startCountAction: INVENTORY_ROLES,
    saveCountLineAction: INVENTORY_ROLES,
    submitCountAction: INVENTORY_ROLES,
    refreshCountAction: INVENTORY_ROLES,
    previewRefreshCountAction: INVENTORY_ROLES,
    // G06/MDA-250: administrative close is system-admin only.
    adminCloseCountAction: SYSTEM_ADMIN_ROLES,
    cancelCountAction: INVENTORY_ROLES,
  },
  "app/(app)/inventory/holds/actions.ts": INVENTORY_ROLES,
  "app/(app)/inventory/locations/actions.ts": INVENTORY_ROLES,
  "app/(app)/inventory/materials/actions.ts": INVENTORY_ROLES,
  // MW-15: projection drift check/repair is system-admin only.
  "app/(app)/inventory/projection-actions.ts": SYSTEM_ADMIN_ROLES,
  "app/(app)/inventory/receipts/actions.ts": RECEIPT_ROLES,
  "app/(app)/inventory/transfers/new/actions.ts": TRANSFER_ROLES,
  "app/(app)/inventory/transfers/[id]/actions.ts": TRANSFER_ROLES,
  "app/(app)/notifications/actions.ts": {
    markNotificationReadAction: AUTHENTICATED_ROLES,
    markAllNotificationsReadAction: AUTHENTICATED_ROLES,
    dismissNotificationAction: AUTHENTICATED_ROLES,
    restoreNotificationAction: AUTHENTICATED_ROLES,
    retryNotificationOutboxAction: SYSTEM_ADMIN_ROLES,
  },
  "app/(app)/queue/[id]/actions.ts": APPROVER_ROLES,
  "app/(app)/tickets/[id]/actions.ts": TICKET_APPROVER_ROLES,
};

function requireRoleNames(source: string): string[] {
  return Array.from(
    source.matchAll(/requireRole\(\s*([A-Z_]+)\s*\)/g),
    (match) => match[1],
  );
}

function functionsByName(source: string): Record<string, string> {
  const matches = Array.from(
    source.matchAll(/export async function\s+(\w+)\s*\(/g),
  );
  const result: Record<string, string> = {};
  matches.forEach((match, index) => {
    const start = match.index ?? 0;
    const end =
      index + 1 < matches.length
        ? (matches[index + 1].index ?? source.length)
        : source.length;
    result[match[1]] = source.slice(start, end);
  });
  return result;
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
      const source = readFileSync(join(DASHBOARD_ROOT, file), "utf8");
      if (Array.isArray(expected)) {
        const guards = requireRoleNames(source);
        expect(guards.length).toBeGreaterThan(0);
        for (const name of guards) {
          expect(new Set(CONSTANTS[name])).toEqual(new Set(expected));
        }
        return;
      }
      const functions = functionsByName(source);
      let matchedGuards = 0;
      for (const [functionName, roles] of Object.entries(expected)) {
        expect(functions[functionName], `missing ${functionName}`).toBeDefined();
        const guards = requireRoleNames(functions[functionName] ?? "");
        expect(guards.length).toBeGreaterThan(0);
        matchedGuards += guards.length;
        for (const name of guards) {
          expect(new Set(CONSTANTS[name])).toEqual(new Set(roles));
        }
      }
      // Every requireRole call in the file belongs to a mapped action.
      expect(matchedGuards).toBe(requireRoleNames(source).length);
    });
  }
});

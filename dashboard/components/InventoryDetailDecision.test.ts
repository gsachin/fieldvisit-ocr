// @vitest-environment jsdom
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  roles: ["inventory_user"] as string[],
  formProps: null as Record<string, unknown> | null,
}));

vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code: string;
    constructor(message: string, status = 500, code = "UNKNOWN") {
      super(message);
      this.status = status;
      this.code = code;
    }
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));
vi.mock("@/infrastructure/auth", () => ({
  APPROVER_ROLES: ["reporting_manager", "master_data_admin", "system_admin"],
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  OPENING_STOCK_ROLES: ["inventory_user", "system_admin"],
  OVERRIDE_ROLES: ["inventory_user", "system_admin"],
  RECEIPT_ROLES: ["inventory_user", "system_admin"],
  SYSTEM_ADMIN_ROLES: ["system_admin"],
  TICKET_APPROVER_ROLES: ["reporting_manager", "system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => ({
    userId: "user-1",
    name: "Meera Joshi",
    phone: "+919700000001",
    roles: mocks.roles,
  }),
}));
vi.mock("@/components/MaterialDecisionForm", () => ({
  MaterialDecisionForm: (props: Record<string, unknown>) => {
    mocks.formProps = props;
    return createElement("div", { "data-testid": "decision-form" }, "Inventory decision");
  },
}));
vi.mock("@/components/AuditHistory", () => ({
  AuditHistory: ({ events }: { events: Array<{ summary: string; reason?: string | null }> }) =>
    createElement(
      "div",
      { "data-testid": "audit-history" },
      events.map((e) => `${e.summary}${e.reason ? ` · Reason: ${e.reason}` : ""}`).join(" | "),
    ),
}));

import MaterialTransactionPage from "../app/(app)/inventory/[id]/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function tx(overrides: Record<string, unknown> = {}) {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    ticket_id: "ticket-1",
    ticket_code: "TKT-2027-0042",
    material_id: "mat-1",
    material_code: "MAT-XR-001",
    material_name: "X-Ray Tube Fuse 5A",
    transaction_type: "used",
    condition: "used",
    quantity: 2,
    unit: "pcs",
    reason: "Replaced faulty tube fuse",
    decision_comment: null,
    evidence_attachment_id: "att-1",
    status: "proposed",
    submitted_by: "other-user",
    submitted_by_name: "Rohan Mehta",
    approved_by: null,
    approved_by_name: null,
    approved_at: null,
    stock_location: "CENTRAL-STORE",
    location_id: "loc-1",
    override_required: false,
    no_approver_available: false,
    created_at: "2027-01-01T10:42:00Z",
    ...overrides,
  };
}

function availability(overrides: Record<string, unknown> = {}) {
  return {
    material_id: "mat-1",
    material_code: "MAT-XR-001",
    material_name: "X-Ray Tube Fuse 5A",
    part_number: null,
    category: null,
    unit: "pcs",
    location_id: "loc-1",
    location_code: "CENTRAL-STORE",
    location_name: "Central Warehouse",
    location_kind: "warehouse",
    location_active: true,
    on_hand: 12,
    proposed: 2,
    held: 0,
    available: 10,
    new_quantity: 10,
    used_collected_quantity: 0,
    last_activity_at: null,
    effective_minimum: 5,
    stock_status: "in_stock",
    minimum_source: "location",
    minimum_level: 5,
    incoming_pending: 0,
    incoming_in_transit: 0,
    outgoing_in_transit: 0,
    negative_exception: false,
    ...overrides,
  };
}

function auditEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: "evt-1",
    created_at: "2027-01-01T10:51:00Z",
    entity: "inventory_transaction",
    entity_id: "tx",
    action: "inventory.proposed",
    actor_user_id: "other-user",
    actor_name: "Rohan Mehta",
    actor_phone_masked: "***0002",
    actor_roles: ["field_visitor"],
    before: null,
    after: null,
    request_id: null,
    summary: "Proposed material movement",
    reason: null,
    price_visible: false,
    cost_visible: false,
    ...overrides,
  };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.roles = ["inventory_user"];
  mocks.formProps = null;
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderDetail(
  item: Record<string, unknown>,
  options: {
    searchParams?: Record<string, string>;
    stock?: Record<string, unknown> | null;
    stockError?: boolean;
    audit?: Array<Record<string, unknown>>;
    auditError?: boolean;
  } = {},
) {
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/inventory/transactions/")) return item;
    if (path.startsWith("/v1/inventory/availability")) {
      if (options.stockError) throw new Error("stock failed");
      return {
        items: options.stock === null ? [] : [availability(options.stock ?? {})],
        view: null,
        next_cursor: null,
        projection_status: "in_sync",
        projection_checked_at: null,
      };
    }
    if (path.startsWith("/v1/audit/entities/inventory_transaction/")) {
      if (options.auditError) throw new Error("audit failed");
      return { items: options.audit ?? [], next_cursor: null };
    }
    throw new Error(`unexpected apiGet ${path}`);
  });
  const element = (await MaterialTransactionPage({
    params: Promise.resolve({ id: String(item.id) }),
    searchParams: Promise.resolve(options.searchParams ?? {}),
  })) as ReactElement;
  await act(async () => root.render(element));
}

describe("Movement detail proposed rows 101-104, 117-119", () => {
  it("shows movement fields, material slip, stock impact strip/minimum and decision form props", async () => {
    await renderDetail(tx());
    expect(container.textContent).toContain("X-Ray Tube Fuse 5A");
    expect(container.textContent).toContain("Used 2 pcs · TKT-2027-0042");
    expect(container.textContent).toContain("Reason from field");
    expect(container.textContent).toContain("Replaced faulty tube fuse");
    expect(container.textContent).toContain("1 attachment");
    expect(container.textContent).toContain(
      "Material slip for X-Ray Tube Fuse 5A (TKT-2027-0042)",
    );
    expect(container.textContent).toContain("Open full size");
    expect(container.querySelector('a[href="/api/attachments/att-1"]')).not.toBeNull();
    expect(container.textContent).not.toContain("storage");
    expect(container.textContent).toContain("Projected after approval");
    expect(container.textContent).toContain("10 pcs");
    expect(container.textContent).toContain("Minimum level");
    expect(container.textContent).toContain("5 pcs (location override)");
    expect(mocks.formProps?.projectedNegative).toBe(false);
    expect(mocks.formProps?.materialLabel).toContain("X-Ray Tube Fuse 5A");
    expect(mocks.formProps?.movementSummary).toBe("Used 2 pcs");
  });

  it("shows missing material slip fallback", async () => {
    await renderDetail(tx({ evidence_attachment_id: null }));
    expect(container.textContent).toContain("No material slip was attached.");
  });

  it("highlights projected negative stock with warning/options and override eligibility", async () => {
    await renderDetail(
      tx({ quantity: 9, material_id: "mat-2", material_code: "MAT-XR-014", material_name: "Cooling Fan Assembly" }),
      { stock: { on_hand: 8, proposed: 0, available: 0, effective_minimum: 2, minimum_level: 2, on_hand_override: undefined } },
    );
    expect(container.textContent).toContain("Projected after approval · Negative");
    expect(container.textContent).toContain("-1 pcs");
    expect(container.querySelector(".impact-cell--negative")).not.toBeNull();
    expect(container.textContent).toContain("Approving would take on hand to -1 pcs");
    expect(container.textContent).toContain("Record opening stock");
    expect(container.textContent).toContain("Add stock by adjustment");
    expect(mocks.formProps?.projectedNegative).toBe(true);
    expect(mocks.formProps?.canOverride).toBe(true);
    expect(mocks.formProps?.expectedProjected).toBe(-1);
  });

  it("does not offer override-capable wording to master data admin and hides receipt link for negative exception", async () => {
    mocks.roles = ["master_data_admin"];
    await renderDetail(
      tx({ status: "approved", approved_by_name: "Priya Nair", approved_at: "2027-01-01T10:51:00Z" }),
      {
        stock: { on_hand: -1, proposed: 0, held: 0, available: 0, negative_exception: true },
        audit: [auditEvent({ action: "inventory.approved_with_override", reason: "Emergency replacement approved", summary: "Approved with negative-stock override by Priya Nair" })],
      },
    );
    expect(container.textContent).toContain("Negative stock — exception");
    expect(container.textContent).toContain("Add stock by adjustment");
    expect(container.querySelector('a[href="/inventory/receipts"]')).toBeNull();
  });

  it("shows stock error warning without stale impact figures", async () => {
    await renderDetail(tx(), { stockError: true });
    expect(container.textContent).toContain("stock failed");
    expect(container.querySelector(".impact-flow")).toBeNull();
  });
});

describe("Movement detail outcomes rows 111-116, 122-125", () => {
  it("shows approved outcome banner, before/now impact, decision summary and history", async () => {
    await renderDetail(
      tx({ status: "approved", decision_comment: "Slip matches", approved_by: "priya", approved_by_name: "Priya Nair", approved_at: "2027-01-01T10:51:00Z" }),
      {
        stock: { on_hand: 10, proposed: 0, held: 0, available: 10 },
        audit: [auditEvent({ action: "inventory.approved", summary: "Approved by Priya Nair" })],
      },
    );
    expect(container.textContent).toContain("Movement approved — stock updated.");
    expect(container.textContent).toContain("on hand 10 pcs, available 10 pcs at CENTRAL-STORE");
    expect(container.textContent).toContain("Stock updated from this approved movement");
    expect(container.textContent).toContain("12 → 10 pcs");
    expect(container.textContent).toContain("Approval note");
    expect(container.textContent).toContain("Slip matches");
    expect(container.textContent).toContain("Decided by");
    expect(container.textContent).toContain("Priya Nair");
    expect(container.textContent).toContain("Next step");
    expect(container.querySelector('[data-testid="audit-history"]')?.textContent).toContain(
      "Approved by Priya Nair",
    );
    expect(container.querySelector('[data-testid="decision-form"]')).toBeNull();
  });

  it("shows rejected outcome banner, unchanged impact and reason/next step", async () => {
    await renderDetail(
      tx({ status: "rejected", decision_comment: "Wrong quantity counted", approved_by_name: "Priya Nair", approved_at: "2027-01-01T10:46:00Z" }),
      { stock: { on_hand: 12, proposed: 0, held: 0, available: 12 } },
    );
    expect(container.textContent).toContain("Movement rejected — stock unchanged.");
    expect(container.textContent).toContain("No stock was deducted");
    expect(container.textContent).toContain("No stock change — movement rejected");
    expect(container.textContent).toContain("Not applied");
    expect(container.textContent).toContain("Reason for rejection");
    expect(container.textContent).toContain("Wrong quantity counted");
    expect(container.textContent).toContain("Next step");
  });

  it("shows withdrawal label for self-withdrawn rejected movement", async () => {
    await renderDetail(
      tx({ status: "rejected", submitted_by: "user-1", approved_by: "user-1", approved_by_name: "Meera Joshi", approved_at: "2027-01-01T10:46:00Z", decision_comment: null }),
      { stock: { on_hand: 12, proposed: 0, held: 0, available: 12 } },
    );
    expect(container.textContent).toContain("Reason for withdrawal");
    expect(container.textContent).toContain("No reason recorded (legacy)");
  });

  it("shows override success banner/actor, override reason from audit, audit callout and negative exception links", async () => {
    await renderDetail(
      tx({ status: "approved", approved_by: "priya", approved_by_name: "Priya Nair", approved_at: "2027-01-01T10:51:00Z" }),
      {
        searchParams: { decided: "approve", override: "1", override_by: "Spoofed Name" },
        stock: { on_hand: -1, proposed: 0, held: 0, available: 0, negative_exception: true },
        audit: [
          auditEvent({
            action: "inventory.approved_with_override",
            summary: "Approved with negative-stock override by Priya Nair",
            reason: "Emergency replacement approved by service manager",
          }),
        ],
      },
    );
    expect(container.textContent).toContain(
      "Approved with negative-stock override by Priya Nair.",
    );
    expect(container.textContent).not.toContain("Spoofed Name");
    expect(container.textContent).toContain("On hand is now -1 pcs at CENTRAL-STORE");
    expect(container.textContent).toContain("Override reason");
    expect(container.textContent).toContain(
      "Emergency replacement approved by service manager",
    );
    expect(container.textContent).toContain("Recorded as an audited exception");
    expect(container.textContent).toContain("Negative stock — exception");
    expect(container.querySelector('a[href="/inventory/receipts"]')).not.toBeNull();
    expect(container.textContent).toContain("Record supplier receipt");
    expect(container.textContent).toContain("Add stock by adjustment");
  });

  it("shows truthful fallback when override audit history fails", async () => {
    await renderDetail(
      tx({ status: "approved", approved_by_name: "Priya Nair", approved_at: "2027-01-01T10:51:00Z" }),
      {
        searchParams: { decided: "approve", override: "1" },
        stock: { on_hand: -1, negative_exception: true },
        auditError: true,
      },
    );
    expect(container.textContent).toContain(
      "Override reason is recorded in movement history, which could not load.",
    );
    expect(container.textContent).not.toContain("Spoofed");
  });
});

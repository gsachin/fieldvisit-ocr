// @vitest-environment jsdom
/**
 * MDA-187 (duplicates MDA-163/MDA-164): inventory movement detail.
 *
 * * Received and opening direct-posted rows show "Posted" and "Recorded by",
 *   hide the Inventory decision and Material slip panels, and surface receipt
 *   references in the header on every visit.
 * * Posted rows offer "Record correction" prefilled as an adjustment
 *   decrease with the correction reason, quantity and serial, plus copy that
 *   a different inventory approver must approve it and the original is never
 *   edited/deleted.
 * * Proposed/adjusted movements keep their existing approval wording/panels.
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  roles: ["inventory_user"] as string[],
}));

vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status = 500;
    code = "UNKNOWN";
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
  MaterialDecisionForm: () => null,
}));
vi.mock("@/components/AuditHistory", () => ({ AuditHistory: () => null }));

import MaterialTransactionPage from "../app/(app)/inventory/[id]/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function tx(overrides: Record<string, unknown> = {}) {
  return {
    id: "33333333-3333-4333-8333-333333333333",
    ticket_id: null,
    ticket_code: null,
    material_id: "mat-1",
    material_code: "MAT-1",
    material_name: "CT Filter",
    transaction_type: "received",
    condition: "new",
    quantity: 5,
    unit: "pcs",
    reason: null,
    decision_comment: null,
    evidence_attachment_id: null,
    status: "approved",
    submitted_by: "user-1",
    submitted_by_name: "Meera Joshi",
    approved_by: "user-1",
    approved_by_name: "Meera Joshi",
    approved_at: "2026-12-20T10:00:00Z",
    stock_location: "LOC-A",
    location_id: "loc-a",
    part_serial: "SER-9",
    material_chargeable: false,
    ticket_billing_mode: null,
    release_required: false,
    supplier_name: "MedSupply",
    grn_reference: "GRN-1",
    invoice_reference: "INV-9",
    invoice_date: "2026-12-19",
    grn_line_no: "2",
    received_cost_price_minor: null,
    created_at: "2026-12-20T10:00:00Z",
    ...overrides,
  };
}

const NON_RECEIPT_FIELDS = {
  supplier_name: null,
  grn_reference: null,
  invoice_reference: null,
  invoice_date: null,
  grn_line_no: null,
  part_serial: null,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.roles = ["inventory_user"];
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderDetail(
  item: Record<string, unknown>,
  searchParams: Record<string, string> = {},
) {
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/inventory/transactions/")) return item;
    if (path.startsWith("/v1/inventory/availability")) {
      return {
        items: [],
        view: null,
        next_cursor: null,
        projection_status: "unknown",
        projection_checked_at: null,
      };
    }
    if (path.startsWith("/v1/audit/entities/inventory_transaction/")) {
      return { items: [], next_cursor: null };
    }
    throw new Error(`unexpected apiGet ${path}`);
  });
  const element = (await MaterialTransactionPage({
    params: Promise.resolve({ id: String(item.id) }),
    searchParams: Promise.resolve(searchParams),
  })) as ReactElement;
  await act(async () => root.render(element));
}

function correctionLinks(): HTMLAnchorElement[] {
  return Array.from(container.querySelectorAll("a")).filter(
    (anchor) => anchor.textContent?.trim() === "Record correction",
  ) as HTMLAnchorElement[];
}

function correctionParams(): URLSearchParams {
  const link = correctionLinks()[0];
  if (!link) throw new Error("no Record correction link");
  return new URL(link.getAttribute("href") ?? "", "http://x").searchParams;
}

describe("MDA-187 direct-post movement detail", () => {
  it("presents a supplier receipt as Posted / Recorded by with references and no decision or slip panels", async () => {
    await renderDetail(tx(), { received: "1" });

    expect(container.textContent).toContain("Posted");
    expect(container.textContent).toContain("Recorded by");
    expect(container.textContent).toContain(
      "MedSupply · GRN GRN-1 line 2 · Invoice INV-9",
    );
    expect(container.textContent).not.toContain("Submitted by");
    expect(container.textContent).not.toContain("Approved by");
    expect(container.textContent).not.toContain("Decided by");
    expect(container.textContent).not.toContain(
      "Stock is updated from this approved movement.",
    );
    expect(container.textContent).not.toContain("Inventory decision");
    expect(container.textContent).not.toContain("Material slip");

    expect(container.textContent).toContain("not edited or deleted");
    expect(container.textContent).toContain("different inventory approver");

    expect(correctionLinks().length).toBeGreaterThanOrEqual(1);
    const params = correctionParams();
    expect(params.get("material_id")).toBe("mat-1");
    expect(params.get("location_id")).toBe("loc-a");
    expect(params.get("kind")).toBe("adjustment_decrease");
    expect(params.get("reason")).toBe("Receipt correction — GRN GRN-1");
    expect(params.get("quantity")).toBe("5");
    expect(params.get("part_serial")).toBe("SER-9");

    const another = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Record another receipt",
    );
    expect(another).not.toBeNull();
    const anotherParams = new URL(
      another?.getAttribute("href") ?? "",
      "http://x",
    ).searchParams;
    expect(anotherParams.get("supplier")).toBe("MedSupply");
    expect(anotherParams.get("grn")).toBe("GRN-1");
    expect(anotherParams.get("invoice_reference")).toBe("INV-9");
    expect(anotherParams.get("grn_line_no")).toBe("2");
    expect(anotherParams.get("location_id")).toBe("loc-a");
  });

  it("presents opening stock as Posted with an opening correction prefill", async () => {
    await renderDetail(
      tx({
        transaction_type: "opening",
        ...NON_RECEIPT_FIELDS,
        quantity: 12,
      }),
    );

    expect(container.textContent).toContain("Posted");
    expect(container.textContent).toContain("Recorded by");
    expect(container.textContent).not.toContain("Approved by");
    expect(container.textContent).not.toContain("Inventory decision");
    expect(container.textContent).not.toContain("Material slip");
    const params = correctionParams();
    expect(params.get("kind")).toBe("adjustment_decrease");
    expect(params.get("reason")).toBe("Opening stock correction");
    expect(params.get("quantity")).toBe("12");
    expect(params.has("part_serial")).toBe(false);
  });

  it("keeps proposed adjustment wording and panels without a correction action", async () => {
    await renderDetail(
      tx({
        transaction_type: "adjustment",
        status: "proposed",
        quantity: -2,
        approved_by: null,
        approved_by_name: null,
        approved_at: null,
        ...NON_RECEIPT_FIELDS,
      }),
    );

    expect(container.textContent).toContain("Proposed");
    expect(container.textContent).toContain("Submitted by");
    expect(container.textContent).toContain("Inventory decision");
    expect(container.textContent).toContain("Material slip");
    expect(container.textContent).not.toContain("Posted");
    expect(correctionLinks()).toHaveLength(0);
  });

  it("keeps approved adjustment wording and panels without a correction action", async () => {
    await renderDetail(
      tx({
        transaction_type: "adjustment",
        status: "approved",
        quantity: -2,
        approved_by_name: "Approver Two",
        ...NON_RECEIPT_FIELDS,
      }),
    );

    expect(container.textContent).toContain("Approved");
    expect(container.textContent).toContain("Approved by");
    expect(container.textContent).toContain(
      "Stock is updated from this approved movement.",
    );
    expect(container.textContent).toContain("Inventory decision");
    expect(container.textContent).toContain("Material slip");
    expect(container.textContent).not.toContain("Record correction");
    expect(container.textContent).not.toContain("Posted");
  });

});

describe("IU-007 no-approver detail guidance", () => {
  it("offers system admins a direct assignment link and inventory submitters a withdraw route", async () => {
    const pendingNoApprover = tx({
      ...NON_RECEIPT_FIELDS,
      transaction_type: "used",
      status: "proposed",
      quantity: -1,
      submitted_by: "user-1",
      approved_by: null,
      approved_by_name: null,
      approved_at: null,
      no_approver_available: true,
    });
    await renderDetail(pendingNoApprover);
    expect(container.textContent).toContain(
      "No other approver available — assign another inventory approver.",
    );
    expect(container.textContent).toContain("Ask a system administrator");
    const withdrawLink = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Go to withdraw form",
    );
    expect(withdrawLink?.getAttribute("href")).toBe("#inventory-decision");
    expect(
      container.querySelector("#inventory-decision"),
    ).not.toBeNull();

    mocks.roles = ["system_admin"];
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await renderDetail(pendingNoApprover);
    const assignLink = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Assign another approver",
    );
    expect(assignLink?.getAttribute("href")).toBe(
      "/admin/users#new-staff-account",
    );
    expect(container.textContent).toContain("notified automatically");
  });
});

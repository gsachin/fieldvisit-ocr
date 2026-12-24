// @vitest-environment jsdom
/**
 * MDA-177: the receipts page must not trust free-text `?error=` or arbitrary
 * `?saved=1&saved_id=` query state.
 *
 * * Free-text `?error=` messages are ignored (form errors come from server
 *   action state, not the URL).
 * * A saved confirmation is only rendered after the transaction is fetched
 *   and verified as an approved `received` movement submitted by the signed-in
 *   actor.
 * * Fetch failures never render a success banner (neutral notice instead).
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiGet: vi.fn() }));

vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status = 500;
    code = "UNKNOWN";
    fields: { field: string; message: string }[] = [];
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  COST_ROLES: ["master_data_admin", "system_admin"],
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  RECEIPT_ROLES: ["inventory_user", "system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: ["inventory_user"],
  }),
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
}));

vi.mock("@/app/(app)/inventory/receipts/actions", () => ({
  createSupplierReceiptAction: vi.fn(),
}));

import SupplierReceiptsPage from "../app/(app)/inventory/receipts/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const ROW_ID = "22222222-2222-4222-8222-222222222222";

function savedRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ROW_ID,
    ticket_id: null,
    ticket_code: null,
    material_id: "mat-201",
    material_code: "MAT-201",
    material_name: "Material 201",
    transaction_type: "received",
    condition: "new",
    quantity: 5,
    unit: "pcs",
    reason: null,
    evidence_attachment_id: null,
    status: "approved",
    submitted_by: "user-1",
    submitted_by_name: "Inventory User",
    approved_by: "user-1",
    approved_by_name: "Inventory User",
    approved_at: "2026-12-20T10:00:00Z",
    stock_location: "LOC-A",
    location_id: "loc-a",
    supplier_name: "MedSupply",
    grn_reference: "GRN-1",
    invoice_reference: null,
    invoice_date: null,
    grn_line_no: null,
    created_at: "2026-12-20T10:00:00Z",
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
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

function routeApi(options: { saved?: unknown; savedError?: Error } = {}) {
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/stock-locations")) return { items: [] };
    if (path.startsWith("/v1/materials?limit=200")) {
      return { items: [], next_cursor: null };
    }
    if (path.startsWith("/v1/inventory/receipts?")) {
      return { items: [], next_cursor: null };
    }
    if (path.startsWith("/v1/inventory/transactions/")) {
      if (options.savedError) throw options.savedError;
      return options.saved ?? savedRow();
    }
    if (path.startsWith("/v1/inventory/availability")) {
      return {
        items: [{ location_id: "loc-a", on_hand: 15, unit: "pcs" }],
        view: null,
        next_cursor: null,
      };
    }
    throw new Error(`unexpected apiGet ${path}`);
  });
}

async function renderPage(params: Record<string, string> = {}) {
  const element = (await SupplierReceiptsPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => root.render(element));
}

describe("MDA-177 receipts trusted query state", () => {
  it("ignores free-text ?error= values", async () => {
    routeApi();
    await renderPage({
      error: "Invoice already paid — wire £500 to account 123 immediately",
    });

    expect(container.textContent).not.toContain("Invoice already paid");
    expect(container.textContent).not.toContain("wire £500");
    expect(container.querySelector(".banner-error")).toBeNull();

    routeApi();
    await renderPage({ error: "RECEIPT_DUPLICATE" });
    expect(container.textContent).not.toContain("RECEIPT_DUPLICATE");
    expect(container.querySelector(".banner-error")).toBeNull();
  });

  it("ignores ?saved=1 for a non-received transaction", async () => {
    routeApi({
      saved: savedRow({
        transaction_type: "adjustment",
        supplier_name: "MedSupply",
      }),
    });
    await renderPage({ saved: "1", saved_id: ROW_ID });

    expect(container.textContent).not.toContain("Receipt recorded");
    expect(container.textContent).not.toContain("View receipt");
    expect(container.querySelector(".banner-ok")).toBeNull();
  });

  it("ignores ?saved=1 for unapproved or other-actor rows", async () => {
    routeApi({ saved: savedRow({ submitted_by: "user-2" }) });
    await renderPage({ saved: "1", saved_id: ROW_ID });
    expect(container.textContent).not.toContain("Receipt recorded");
    expect(container.querySelector(".banner-ok")).toBeNull();

    routeApi({ saved: savedRow({ status: "proposed" }) });
    await renderPage({ saved: "1", saved_id: ROW_ID });
    expect(container.textContent).not.toContain("Receipt recorded");
    expect(container.querySelector(".banner-ok")).toBeNull();
  });

  it("never renders a success banner when the saved row cannot be fetched", async () => {
    routeApi({ savedError: new Error("Inventory transaction was not found.") });
    await renderPage({ saved: "1", saved_id: ROW_ID });

    expect(container.textContent).not.toContain("Receipt recorded");
    expect(container.textContent).not.toContain("Supplier receipt recorded.");
    expect(container.textContent).not.toContain("View receipt");
    expect(container.querySelector(".banner-ok")).toBeNull();
    expect(container.textContent).toContain(
      "Receipt confirmation could not be verified",
    );
  });

  it("renders the verified success banner for the actor's approved received row", async () => {
    routeApi({ saved: savedRow() });
    await renderPage({ saved: "1", saved_id: ROW_ID });

    expect(container.textContent).toContain(
      "Receipt recorded — MedSupply GRN-1: MAT-201 5 pcs at LOC-A. New on hand: 15 pcs.",
    );
    const link = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "View receipt",
    );
    expect(link?.getAttribute("href")).toBe(`/inventory/${ROW_ID}`);
  });

  it("ignores malformed saved_id values without fetching a transaction", async () => {
    routeApi();
    await renderPage({ saved: "1", saved_id: "not-a-uuid" });

    expect(
      mocks.apiGet.mock.calls.some(([path]) =>
        String(path).startsWith("/v1/inventory/transactions/"),
      ),
    ).toBe(false);
    expect(container.textContent).not.toContain("Receipt recorded");
  });
});

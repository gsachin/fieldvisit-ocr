// @vitest-environment jsdom
/**
 * G05 receipts page: material resolution beyond the first 200 (MDA-150/
 * MDA-181), dedicated picker/receipts grids with data labels (MDA-149/
 * MDA-180) and truncation hints.
 */

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  session: {
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: ["inventory_user"],
  },
}));

vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status = 500;
    code = "UNKNOWN";
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  COST_ROLES: ["master_data_admin", "system_admin"],
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  RECEIPT_ROLES: ["inventory_user", "system_admin"],
  requireRole: async () => mocks.session,
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
}));

vi.mock("@/app/(app)/inventory/receipts/actions", () => ({
  createSupplierReceiptAction: vi.fn(async () => ({
    error: null,
    code: null,
    existingReceiptId: null,
    fieldErrors: {},
  })),
}));

import SupplierReceiptsPage from "../app/(app)/inventory/receipts/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function material(index: number) {
  return {
    id: `mat-${index}`,
    code: `MAT-${String(index).padStart(3, "0")}`,
    name: `Material ${index}`,
    description: null,
    unit: "pcs",
    active: true,
    default_stock_location: "LOC-A",
    default_location_id: "loc-a",
    category: "Filters",
    chargeable: true,
    unit_price_minor: null,
    cost_price_minor: null,
    stock_value_minor: null,
    hsn_sac: null,
    gst_rate_bp: null,
    price_visible: false,
    cost_visible: false,
    part_number: null,
    barcode: null,
    minimum_level: null,
    serialised: false,
    has_image: false,
  };
}

const catalogPage1 = Array.from({ length: 200 }, (_, index) =>
  material(index + 1),
);
const material201 = material(201);

const locations = [
  {
    id: "loc-a",
    code: "LOC-A",
    name: "Central store",
    kind: "stores",
    active: true,
    user_id: null,
    warehouse_location_id: null,
  },
];

const receipts = [
  {
    id: "txn-1",
    material_id: "mat-201",
    material_code: "MAT-201",
    material_name: "Material 201",
    quantity: 5,
    unit: "pcs",
    supplier_name: "MedSupply",
    grn_reference: "GRN-1",
    invoice_reference: "INV-1",
    invoice_date: "2026-12-01",
    grn_line_no: "1",
    stock_location: "LOC-A",
    created_at: "2026-12-01T10:00:00Z",
    transaction_type: "received",
    status: "approved",
    submitted_by: "user-1",
  },
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.sessionStorage.clear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.session.roles = ["inventory_user"];
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path === "/v1/stock-locations") return { items: locations };
    if (path === "/v1/materials?limit=200") {
      return { items: catalogPage1, next_cursor: "cursor-2" };
    }
    if (path === "/v1/materials?limit=200&cursor=cursor-2") {
      return { items: [material201], next_cursor: null };
    }
    if (path.startsWith("/v1/inventory/availability")) {
      return {
        items: [
          {
            material_id: "mat-201",
            unit: "pcs",
            location_id: "loc-a",
            location_code: "LOC-A",
            on_hand: 10,
            available: 10,
          },
        ],
        view: null,
        next_cursor: null,
      };
    }
    if (path.startsWith("/v1/inventory/receipts")) {
      return { items: receipts, next_cursor: null };
    }
    if (path.startsWith("/v1/inventory/transactions/")) {
      return receipts[0];
    }
    throw new Error(`unexpected apiGet ${path}`);
  });
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function renderPage(params: Record<string, string> = {}) {
  const element = (await SupplierReceiptsPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

describe("G05 receipts page", () => {
  it("resolves a selected material beyond the first 200 by paging the catalogue", async () => {
    await renderPage({ material_id: "mat-201" });
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/materials?limit=200&cursor=cursor-2",
      "+919700000001",
    );
    expect(container.textContent).toContain("MAT-201 · Material 201");
    expect(container.textContent).toContain(
      "Posts immediately · no approval needed",
    );
    expect(container.textContent).toContain(
      "Posted receipts cannot be edited or deleted.",
    );
    expect(container.textContent).not.toContain("Direct-post");
    expect(container.textContent).not.toContain("customer release");
    expect(container.textContent).not.toContain(
      "That material is not active or could not be found",
    );
  });

  it("renders dedicated picker/receipts grids with data labels and truncation hints", async () => {
    await renderPage({});
    const picker = container.querySelector(".receipt-picker");
    expect(picker).not.toBeNull();
    expect(picker?.querySelectorAll(".ledger-row").length).toBe(50);
    expect(
      picker?.querySelector('.ledger-row span[data-label="Material"]'),
    ).not.toBeNull();
    expect(container.textContent).toContain(
      "Showing 50 active materials (more exist; 200+ loaded in this view)",
    );
    expect(container.textContent).toContain(
      "The filter lists the first 200 active materials",
    );

    const ledger = container.querySelector(".receipts-ledger");
    expect(ledger).not.toBeNull();
    const labels = Array.from(
      ledger?.querySelectorAll(".ledger-row > span") ?? [],
    ).map((span) => span.getAttribute("data-label"));
    expect(labels).toEqual([
      "When (IST)",
      "Supplier",
      "Reference",
      "Material",
      "Qty",
      "Location",
      "Open",
    ]);
    expect(ledger?.getAttribute("role")).toBe("table");
    expect(ledger?.getAttribute("aria-label")).toBe("Recorded supplier receipts");
    expect(
      ledger?.querySelectorAll('[role="columnheader"]').length,
    ).toBe(7);
    expect(
      ledger?.querySelectorAll('[role="row"]').length,
    ).toBeGreaterThanOrEqual(2);

    const pickerHeaders = Array.from(
      picker?.querySelectorAll('[role="columnheader"]') ?? [],
    ).map((header) => header.textContent?.trim());
    expect(pickerHeaders).toEqual(["Material", "Unit", "Default location", "Select"]);
    expect(container.textContent).toContain(
      "Posts to stock immediately — no approval or sales order needed.",
    );
    expect(container.textContent).not.toContain("Direct-post");
    expect(container.textContent).not.toContain("customer release");
  });

  it("offers clear/add-material actions for empty material search and catalogue states", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/stock-locations") return { items: locations };
      if (path.startsWith("/v1/materials/by-barcode/")) {
        return { id: "missing", code: "MISSING" };
      }
      if (path.startsWith("/v1/materials")) {
        return { items: [], next_cursor: null };
      }
      if (path.startsWith("/v1/inventory/receipts")) {
        return { items: [], next_cursor: null, total_count: 0 };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ q: "NOPE" });
    const empty = container.querySelector('.empty[role="status"]');
    expect(empty?.textContent).toContain("No active material matches");
    const clear = Array.from(empty?.querySelectorAll("a") ?? []).find((link) =>
      link.textContent?.includes("Clear search"),
    );
    expect(clear).not.toBeNull();
    const add = Array.from(empty?.querySelectorAll("a") ?? []).find((link) =>
      link.textContent?.includes("Add material"),
    );
    expect(add?.getAttribute("href")).toBe("/inventory/materials/new");
  });

  it("explains read-only capabilities for master_data_admin", async () => {
    mocks.session.roles = ["master_data_admin"];
    await renderPage({});
    expect(container.textContent).toContain("Read-only receipts list");
    expect(container.textContent).toContain(
      "review recorded supplier receipts and cost/valuation fields",
    );
    expect(container.textContent).toContain(
      "Only a system admin can both post a receipt and enter a received cost price",
    );
    expect(container.querySelector(".receipt-picker")).toBeNull();
  });

  it("shows a retry link and disables posting when locations fail to load", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/stock-locations") throw new Error("locations down");
      if (path === "/v1/materials?limit=200") {
        return { items: catalogPage1, next_cursor: null };
      }
      if (path.startsWith("/v1/inventory/availability")) {
        return { items: [], view: null, next_cursor: null };
      }
      if (path.startsWith("/v1/inventory/receipts")) {
        return { items: receipts, next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ material_id: "mat-1" });
    const retry = Array.from(container.querySelectorAll("a")).find((link) =>
      link.textContent?.includes("Retry loading locations"),
    );
    expect(retry).not.toBeNull();
    const buttons = Array.from(
      container.querySelectorAll<HTMLButtonElement>("button"),
    ).filter((button) =>
      ["Save receipt", "Save & add another"].includes(
        button.textContent?.trim() ?? "",
      ),
    );
    expect(buttons.length).toBe(2);
    expect(buttons.every((button) => button.disabled)).toBe(true);
  });

  it("carries draft header params through the picker material links", async () => {
    await renderPage({
      supplier: "MedSupply",
      grn: "GRN-9",
      location_id: "loc-a",
    });
    const pickerLink = container.querySelector(
      '.receipt-picker .ledger-row a[href*="material_id=mat-1"]',
    );
    expect(pickerLink).not.toBeNull();
    const href = pickerLink?.getAttribute("href") ?? "";
    const params = new URLSearchParams(href.split("?")[1]);
    expect(params.get("material_id")).toBe("mat-1");
    expect(params.get("supplier")).toBe("MedSupply");
    expect(params.get("grn")).toBe("GRN-9");
    expect(params.get("location_id")).toBe("loc-a");
  });

  it("counts only a server-verified saved receipt in the session counter", async () => {
    await renderPage({
      saved: "1",
      saved_id: "11111111-1111-1111-1111-111111111111",
    });
    expect(container.textContent).toContain("Receipt recorded");
    expect(container.textContent).toContain(
      "This session: 1 receipt line recorded · MedSupply / GRN-1 · 2026-12-01: 1",
    );
  });

  it("ignores an unverified saved receipt in the session counter", async () => {
    await renderPage({
      saved: "1",
      saved_id: "not-a-uuid",
    });
    expect(container.textContent).not.toContain("This session:");
    expect(container.textContent).not.toContain("Receipt recorded");
  });
});

describe("G05 receipt picker search-first and barcode resolution", () => {
  it("auto-selects an unambiguous barcode even when text search also returns matches", async () => {
    const mat1 = catalogPage1[0];
    const mat2 = catalogPage1[1];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/stock-locations") return { items: locations };
      if (path === "/v1/materials?limit=200") {
        return { items: catalogPage1, next_cursor: null };
      }
      if (path === "/v1/materials?q=8901234567890&limit=50") {
        return { items: [mat1, mat2], next_cursor: null };
      }
      if (path === "/v1/materials/by-barcode/8901234567890") {
        return { id: mat2.id, code: mat2.code };
      }
      if (path.startsWith("/v1/inventory/availability")) {
        return { items: [], view: null, next_cursor: null };
      }
      if (path.startsWith("/v1/inventory/receipts")) {
        return { items: [], next_cursor: null, total_count: 0 };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ q: "8901234567890" });
    expect(container.textContent).toContain("MAT-002 · Material 2");
    expect(container.textContent).toContain("Step 2 · Posts immediately");
    expect(container.querySelector(".receipt-picker")).toBeNull();
    expect(
      container.querySelector('form.receipt-form input[name="materialId"]'),
    ).toHaveProperty("value", "mat-2");
  });

  it("auto-selects a single text result and keeps the picker for multiple or barcode-ambiguous results", async () => {
    const mat1 = catalogPage1[0];
    const mat2 = catalogPage1[1];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/stock-locations") return { items: locations };
      if (path === "/v1/materials?limit=200") {
        return { items: catalogPage1, next_cursor: null };
      }
      if (path === "/v1/materials?q=ONLY&limit=50") {
        return { items: [mat1], next_cursor: null };
      }
      if (path === "/v1/materials?q=MULTI&limit=50") {
        return { items: [mat1, mat2], next_cursor: null };
      }
      if (path.startsWith("/v1/materials/by-barcode/")) {
        return { id: "no-barcode-match", code: "NONE" };
      }
      if (path.startsWith("/v1/materials?q=NONE&limit=5")) {
        return { items: [], next_cursor: null };
      }
      if (path.startsWith("/v1/inventory/availability")) {
        return { items: [], view: null, next_cursor: null };
      }
      if (path.startsWith("/v1/inventory/receipts")) {
        return { items: [], next_cursor: null, total_count: 0 };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ q: "ONLY" });
    expect(
      container.querySelector('form.receipt-form input[name="materialId"]'),
    ).toHaveProperty("value", "mat-1");
    expect(container.querySelector(".receipt-picker")).toBeNull();

    await renderPage({ q: "MULTI" });
    const picker = container.querySelector(".receipt-picker");
    expect(picker?.querySelectorAll(".ledger-row").length).toBe(2);
    expect(container.textContent).toContain("Step 1 · Find the material");
    expect(container.textContent).toContain(
      "Search records (supplier, GRN, invoice or material code)",
    );
    expect(picker?.querySelector("a.receipt-row-link")).not.toBeNull();
  });
});


describe("G05 guided receipts flow and read-only subtitle (IU-054)", () => {
  it("shows the three-step strip for receipt roles and tailors the subtitle for read-only roles", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/stock-locations") return { items: locations };
      if (path === "/v1/materials?limit=200") {
        return { items: catalogPage1, next_cursor: null };
      }
      if (path.startsWith("/v1/inventory/availability")) {
        return { items: [], view: null, next_cursor: null };
      }
      if (path.startsWith("/v1/inventory/receipts")) {
        return { items: [], next_cursor: null, total_count: 0 };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    mocks.session.roles = ["reporting_manager"];
    await renderPage({});
    expect(container.textContent).toContain("Read-only receipts list");
    expect(container.textContent).toContain(
      "Review recorded supplier receipts. Only an inventory user or system admin can post a new receipt.",
    );
    expect(container.textContent).not.toContain("Record stock received from a supplier");
    expect(container.querySelector(".receipt-steps")).toBeNull();

    mocks.session.roles = ["inventory_user"];
    await renderPage({});
    expect(container.textContent).toContain(
      "Record stock received from a supplier against a GRN or invoice.",
    );
    const steps = Array.from(
      container.querySelectorAll(".receipt-steps li"),
    ).map((item) => item.textContent?.trim());
    expect(steps).toEqual([
      "1. Find material",
      "2. Supplier + GRN/invoice",
      "3. Check impact & save",
    ]);
  });
});

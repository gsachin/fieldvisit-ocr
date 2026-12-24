// @vitest-environment jsdom
/**
 * MDA-161: recorded supplier receipt date filters.
 *
 * * From/To are labelled UTC calendar days and the list query sends a
 *   half-open range (`date_from` inclusive + `date_to_exclusive` next-day
 *   start) instead of the inclusive `T23:59:59Z` end.
 * * Receipt times display in IST with the exact UTC instant in the title.
 * * Reversed or malformed dates are validated inline and never sent; a
 *   backend date-range 422 is surfaced next to From/To instead of as a
 *   generic banner, and no conflicting "No receipts match" empty state is
 *   rendered when the list was not loaded.
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockApiError extends Error {
    status: number;
    code: string;
    fields: { field: string; message: string }[];
    constructor(
      message: string,
      status = 500,
      code = "API_ERROR",
      fields: { field: string; message: string }[] = [],
    ) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
      this.fields = fields;
    }
  }
  return { apiGet: vi.fn(), MockApiError };
});

vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.MockApiError,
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

const receipt = {
  id: "txn-1",
  material_id: "mat-1",
  material_code: "MAT-1",
  material_name: "CT Filter",
  quantity: 5,
  unit: "pcs",
  supplier_name: "MedSupply",
  grn_reference: "GRN-1",
  invoice_reference: null,
  invoice_date: null,
  grn_line_no: null,
  stock_location: "LOC-A",
  created_at: "2026-12-20T23:59:59.500Z",
};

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

function routeApi(receiptsResult: { reject?: Error } = {}) {
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/stock-locations")) return { items: [] };
    if (path.startsWith("/v1/materials?limit=200")) {
      return { items: [], next_cursor: null };
    }
    if (path.startsWith("/v1/inventory/receipts?")) {
      if (receiptsResult.reject) throw receiptsResult.reject;
      return { items: [receipt], next_cursor: null };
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

function receiptsCall(): URLSearchParams | null {
  const call = mocks.apiGet.mock.calls.find(([path]) =>
    String(path).startsWith("/v1/inventory/receipts?"),
  );
  if (!call) return null;
  return new URL(String(call[0]), "http://x").searchParams;
}

describe("MDA-161 receipts date filters", () => {
  it("sends a half-open UTC range and labels UTC filters and IST display", async () => {
    routeApi();

    await renderPage({
      filter_from: "2026-12-20",
      filter_to: "2026-12-20",
    });

    const params = receiptsCall();
    expect(params).not.toBeNull();
    expect(params?.get("date_from")).toBe("2026-12-20T00:00:00Z");
    expect(params?.get("date_to_exclusive")).toBe("2026-12-21T00:00:00Z");
    expect(params?.get("date_to")).toBeNull();

    expect(container.textContent).toContain("From (UTC)");
    expect(container.textContent).toContain("To (UTC)");
    expect(container.textContent).toContain("UTC calendar days");
    expect(container.textContent).toContain("When (IST)");

    const fromInput = container.querySelector("#filter-from");
    const toInput = container.querySelector("#filter-to");
    expect(fromInput?.getAttribute("aria-describedby")).toContain(
      "receipts-date-hint",
    );
    expect(toInput?.getAttribute("aria-describedby")).toContain(
      "receipts-date-hint",
    );

    const time = container.querySelector(".receipts-ledger time");
    expect(time?.getAttribute("dateTime")).toBe(receipt.created_at);
    expect(time?.getAttribute("title")).toBe("UTC: 2026-12-20T23:59:59.500Z");
  });

  it("shows From must be on or before To inline and skips the list call", async () => {
    routeApi();

    await renderPage({
      filter_from: "2026-12-25",
      filter_to: "2026-12-20",
    });

    expect(receiptsCall()).toBeNull();
    const rangeError = container.querySelector("#filter-date-range-error");
    expect(rangeError?.textContent).toContain("From must be on or before To.");
    expect(
      Array.from(rangeError?.querySelectorAll("a") ?? []).some(
        (anchor) => anchor.textContent?.trim() === "Clear dates",
      ),
    ).toBe(true);
    expect(
      container.querySelector("#filter-from")?.getAttribute("aria-invalid"),
    ).toBe("true");
    expect(
      container.querySelector("#filter-to")?.getAttribute("aria-invalid"),
    ).toBe("true");
    expect(
      container.querySelector("#filter-from")?.getAttribute("aria-describedby"),
    ).toContain("filter-date-range-error");
    expect(container.textContent).not.toContain(
      "No receipts match these filters",
    );
  });

  it("validates malformed dates inline before calling the API", async () => {
    routeApi();

    await renderPage({ filter_from: "2026-02-31" });

    expect(receiptsCall()).toBeNull();
    expect(
      container.querySelector("#filter-from-error")?.textContent,
    ).toContain("Enter a valid From date (YYYY-MM-DD).");
    expect(
      container.querySelector("#filter-from")?.getAttribute("aria-invalid"),
    ).toBe("true");
    expect(container.textContent).not.toContain("No supplier receipts yet");
  });

  it("surfaces a backend date-range 422 next to the date fields", async () => {
    routeApi({
      reject: new mocks.MockApiError(
        "The date range is invalid.",
        422,
        "VALIDATION_FAILED",
        [
          {
            field: "date_from",
            message: "date_from must be on or before date_to_exclusive.",
          },
        ],
      ),
    });

    await renderPage({
      filter_from: "2026-12-20",
      filter_to: "2026-12-21",
    });

    expect(
      container.querySelector("#filter-from-error")?.textContent,
    ).toContain("date_from must be on or before date_to_exclusive.");
    expect(container.querySelector(".banner-error")).toBeNull();
    expect(container.textContent).not.toContain(
      "No receipts match these filters",
    );
  });
});

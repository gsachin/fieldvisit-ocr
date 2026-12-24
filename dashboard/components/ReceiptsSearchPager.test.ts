// @vitest-environment jsdom
/**
 * MDA-186 (duplicates MDA-160/MDA-162; date prong MDA-161 already fixed):
 *
 * * Receipt list filter bar exposes GRN/invoice reference search and a
 *   location filter and forwards `q` / `location_id` with the other filters.
 * * Pager uses a cursor trail for First page / Previous page / Next page and
 *   shows a truthful "Page X of Y · showing A–B of N receipts" summary.
 * * Recorded-list filters survive the picker search, material links and the
 *   new-receipt form.
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { decodeReceiptTrail } from "@/lib/receipts-filters";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  formProps: [] as Record<string, unknown>[],
}));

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

vi.mock("@/components/SupplierReceiptForm", () => ({
  SupplierReceiptForm: (props: Record<string, unknown>) => {
    mocks.formProps.push(props);
    return null;
  },
}));

import SupplierReceiptsPage from "../app/(app)/inventory/receipts/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const LOC_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MAT_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function cursor(iso: string, id: string): string {
  return Buffer.from(`${iso}|${id}`, "utf8").toString("base64url");
}

const C1 = cursor(
  "2026-12-20T10:00:00+00:00",
  "11111111-1111-4111-8111-111111111111",
);
const C2 = cursor(
  "2026-12-20T09:00:00+00:00",
  "22222222-2222-4222-8222-222222222222",
);
const C3 = cursor(
  "2026-12-20T08:00:00+00:00",
  "33333333-3333-4333-8333-333333333333",
);

function encodeTrail(cursors: string[]): string {
  return Buffer.from(JSON.stringify(cursors), "utf8").toString("base64url");
}

const material = {
  id: MAT_ID,
  code: "MAT-201",
  name: "Material 201",
  description: null,
  unit: "pcs",
  active: true,
  default_stock_location: "LOC-A",
  default_location_id: LOC_A,
  category: "Filters",
  chargeable: false,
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

const locations = [
  {
    id: LOC_A,
    code: "LOC-A",
    name: "Central store",
    kind: "stores",
    active: true,
    user_id: null,
    warehouse_location_id: null,
  },
];

const receipt = {
  id: "txn-1",
  ticket_id: null,
  ticket_code: null,
  material_id: MAT_ID,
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
  location_id: LOC_A,
  supplier_name: "MedSupply",
  grn_reference: "GRN-9",
  invoice_reference: null,
  invoice_date: null,
  grn_line_no: null,
  created_at: "2026-12-20T10:00:00Z",
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.formProps.length = 0;
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

function routeApi(
  options: {
    receipts?: unknown;
    catalog?: unknown[];
    search?: unknown[];
  } = {},
) {
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/stock-locations")) {
      return { items: locations };
    }
    if (path === "/v1/materials?limit=200") {
      return { items: options.catalog ?? [material], next_cursor: null };
    }
    if (path.startsWith("/v1/materials?q=")) {
      return { items: options.search ?? [material], next_cursor: null };
    }
    if (path.startsWith("/v1/materials/by-barcode/")) {
      return null;
    }
    if (path.startsWith("/v1/inventory/availability")) {
      return {
        items: [],
        view: null,
        next_cursor: null,
        projection_status: "unknown",
        projection_checked_at: null,
      };
    }
    if (path.startsWith("/v1/inventory/receipts?")) {
      return (
        options.receipts ?? {
          items: [],
          next_cursor: null,
          total_count: 0,
        }
      );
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

function receiptsUrl(): URL {
  const call = mocks.apiGet.mock.calls.find(([path]) =>
    String(path).startsWith("/v1/inventory/receipts?"),
  );
  if (!call) throw new Error("no receipts API call");
  return new URL(String(call[0]), "http://x");
}

function anchor(text: string): HTMLAnchorElement | undefined {
  return Array.from(container.querySelectorAll("a")).find(
    (element) => element.textContent?.trim() === text,
  ) as HTMLAnchorElement | undefined;
}

describe("MDA-186 receipts search, location filter and pager", () => {
  it("renders reference and location filters and forwards q/location_id", async () => {
    routeApi();

    await renderPage({
      filter_supplier: "MedSupply",
      filter_material_id: MAT_ID,
      filter_q: "GRN-9",
      filter_location_id: LOC_A,
      filter_from: "2026-12-20",
      filter_to: "2026-12-21",
    });

    const url = receiptsUrl();
    expect(url.searchParams.get("supplier")).toBe("MedSupply");
    expect(url.searchParams.get("material_id")).toBe(MAT_ID);
    expect(url.searchParams.get("q")).toBe("GRN-9");
    expect(url.searchParams.get("location_id")).toBe(LOC_A);
    expect(url.searchParams.get("date_from")).toBe("2026-12-20T00:00:00Z");
    expect(url.searchParams.get("date_to_exclusive")).toBe(
      "2026-12-22T00:00:00Z",
    );
    expect(url.searchParams.get("limit")).toBe("50");

    expect(container.textContent).toContain(
      "supplier, GRN, invoice or material code",
    );
    expect(container.textContent).toContain("Location");
    expect(
      (container.querySelector("#filter-reference") as HTMLInputElement | null)
        ?.value,
    ).toBe("GRN-9");
    expect(
      (container.querySelector("#filter-location") as HTMLSelectElement | null)
        ?.value,
    ).toBe(LOC_A);
    expect(container.textContent).toContain("LOC-A · Central store");
    expect(container.textContent).toContain("No receipts match these filters");
  });

  it("shows First/Previous/Next page links from a cursor trail and total", async () => {
    routeApi({
      receipts: {
        items: [receipt],
        next_cursor: C3,
        total_count: 120,
      },
    });

    await renderPage({
      trail: encodeTrail([C1, C2]),
      filter_supplier: "MedSupply",
      filter_q: "GRN-9",
    });

    expect(receiptsUrl().searchParams.get("cursor")).toBe(C2);
    expect(receiptsUrl().searchParams.get("q")).toBe("GRN-9");
    expect(container.textContent).toContain(
      "Page 3 of 3 · showing 101–101 of 120 receipts",
    );

    const first = anchor("First page");
    const firstParams = new URL(
      first?.getAttribute("href") ?? "",
      "http://x",
    ).searchParams;
    expect(firstParams.get("filter_supplier")).toBe("MedSupply");
    expect(firstParams.get("filter_q")).toBe("GRN-9");
    expect(firstParams.has("trail")).toBe(false);

    const previous = anchor("Previous page");
    const previousParams = new URL(
      previous?.getAttribute("href") ?? "",
      "http://x",
    ).searchParams;
    expect(decodeReceiptTrail(previousParams.get("trail"))).toEqual([C1]);

    const next = anchor("Next page");
    const nextParams = new URL(
      next?.getAttribute("href") ?? "",
      "http://x",
    ).searchParams;
    expect(decodeReceiptTrail(nextParams.get("trail"))).toEqual([C1, C2, C3]);
    expect(nextParams.get("filter_supplier")).toBe("MedSupply");
  });

  it("treats a legacy cursor URL as a single-entry trail with First/Previous", async () => {
    routeApi({
      receipts: {
        items: [receipt],
        next_cursor: null,
        total_count: 60,
      },
    });

    await renderPage({ cursor: C1 });

    expect(receiptsUrl().searchParams.get("cursor")).toBe(C1);
    expect(container.textContent).toContain(
      "Page 2 of 2 · showing 51–51 of 60 receipts",
    );
    expect(anchor("First page")?.getAttribute("href")).toBe(
      "/inventory/receipts",
    );
    expect(anchor("Previous page")?.getAttribute("href")).toBe(
      "/inventory/receipts",
    );
    expect(anchor("Next page")).toBeUndefined();
  });

  it("preserves recorded-list filters in picker links, scan form and the receipt form", async () => {
    routeApi({
      search: [
        material,
        {
          ...material,
          id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          code: "MAT-202",
          name: "Material 202",
        },
      ],
    });

    await renderPage({
      q: "MAT",
      filter_supplier: "MedSupply",
      filter_q: "GRN-9",
      filter_location_id: LOC_A,
      filter_from: "2026-12-20",
    });

    const receive = anchor("Receive this material");
    const receiveParams = new URL(
      receive?.getAttribute("href") ?? "",
      "http://x",
    ).searchParams;
    expect(receiveParams.get("material_id")).toBe(MAT_ID);
    expect(receiveParams.get("filter_supplier")).toBe("MedSupply");
    expect(receiveParams.get("filter_q")).toBe("GRN-9");
    expect(receiveParams.get("filter_location_id")).toBe(LOC_A);
    expect(receiveParams.get("filter_from")).toBe("2026-12-20");

    const searchInputs = Array.from(
      container.querySelectorAll("form.search input[type=hidden]"),
    ).map((element) => element.getAttribute("name"));
    expect(searchInputs).toContain("filter_supplier");
    expect(searchInputs).toContain("filter_q");
    expect(searchInputs).toContain("filter_location_id");
    expect(searchInputs).toContain("filter_from");

    mocks.apiGet.mockReset();
    routeApi();
    await renderPage({
      material_id: MAT_ID,
      filter_supplier: "MedSupply",
      filter_q: "GRN-9",
      filter_location_id: LOC_A,
    });
    expect(mocks.formProps).toHaveLength(1);
    expect(mocks.formProps[0].filters).toEqual({
      filter_supplier: "MedSupply",
      filter_q: "GRN-9",
      filter_location_id: LOC_A,
    });
  });

  it("keeps the other filters in the Clear dates link", async () => {
    routeApi();

    await renderPage({
      filter_from: "2026-12-25",
      filter_to: "2026-12-20",
      filter_supplier: "MedSupply",
      filter_q: "GRN-9",
      filter_location_id: LOC_A,
    });

    const clearDates = anchor("Clear dates");
    const params = new URL(
      clearDates?.getAttribute("href") ?? "",
      "http://x",
    ).searchParams;
    expect(params.get("filter_supplier")).toBe("MedSupply");
    expect(params.get("filter_q")).toBe("GRN-9");
    expect(params.get("filter_location_id")).toBe(LOC_A);
    expect(params.has("filter_from")).toBe(false);
    expect(params.has("filter_to")).toBe(false);
  });
});

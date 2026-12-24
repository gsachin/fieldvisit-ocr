// @vitest-environment jsdom
/**
 * MDA-164/MDA-187: /inventory/new correction prefill (kind adjustment_decrease,
 * reason, quantity, part_serial) plus second-approver/immutability explanation
 * and prefill carry-through while choosing a material.
 * MDA-145: /inventory/new reads a requested material directly by ID and
 * rejects inactive records so post-create next steps are never dead ends.
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  formProps: [] as Record<string, unknown>[],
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
  OPENING_STOCK_ROLES: ["inventory_user", "system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => ({
    userId: "user-1",
    name: "Meera Joshi",
    phone: "+919700000001",
    roles: ["inventory_user"],
  }),
}));
vi.mock("@/components/StockMovementForm", () => ({
  StockMovementForm: (props: Record<string, unknown>) => {
    mocks.formProps.push(props);
    return null;
  },
}));

import NewStockMovementPage from "../app/(app)/inventory/new/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const LOC_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const MAT_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const material = {
  id: MAT_ID,
  code: "MAT-1",
  name: "CT Filter",
  description: null,
  unit: "pcs",
  active: true,
  default_stock_location: "LOC-A",
  default_location_id: LOC_ID,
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
  serialised: true,
  has_image: false,
};

const location = {
  id: LOC_ID,
  code: "LOC-A",
  name: "Central store",
  kind: "stores",
  active: true,
  user_id: null,
  warehouse_location_id: null,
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

function routeApi() {
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/stock-locations")) return { items: [location] };
    if (path === `/v1/materials/${MAT_ID}`) return material;
    if (path.startsWith("/v1/materials?q=")) {
      return { items: [material], next_cursor: null };
    }
    if (path === "/v1/materials?limit=50") {
      return { items: [material], next_cursor: null };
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
    throw new Error(`unexpected apiGet ${path}`);
  });
}

async function renderPage(params: Record<string, string> = {}) {
  const element = (await NewStockMovementPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => root.render(element));
}

describe("MDA-187 inventory/new correction prefill", () => {
  it("prefills an adjustment decrease with reason, quantity, serial and explanation", async () => {
    routeApi();
    await renderPage({
      material_id: MAT_ID,
      location_id: LOC_ID,
      kind: "adjustment_decrease",
      reason: "Receipt correction — GRN GRN-1",
      quantity: "5",
      part_serial: "SER-9",
    });

    expect(mocks.apiGet).toHaveBeenCalledWith(
      `/v1/materials/${MAT_ID}`,
      "+919700000001",
    );
    expect(mocks.formProps).toHaveLength(1);
    const props = mocks.formProps[0];
    expect(props.initialKind).toBe("adjustment_decrease");
    expect(props.initialLocationId).toBe(LOC_ID);
    expect(props.initialReason).toBe("Receipt correction — GRN GRN-1");
    expect(props.initialQuantity).toBe("5");
    expect(props.initialPartSerial).toBe("SER-9");

    expect(container.textContent).toContain("Correction prefill");
    expect(container.textContent).toContain("different inventory approver");
    expect(container.textContent).toContain("does not edit or delete");
  });

  it("sanitises invalid prefill values", async () => {
    routeApi();
    const longReason = `Receipt correction — ${"x".repeat(600)}`;
    await renderPage({
      material_id: MAT_ID,
      location_id: LOC_ID,
      kind: "adjustment_decrease",
      reason: longReason,
      quantity: "-3",
      part_serial: "  SER-9  ",
    });

    const props = mocks.formProps[0];
    expect((props.initialReason as string).length).toBe(500);
    expect(props.initialQuantity).toBe("");
    expect(props.initialPartSerial).toBe("SER-9");
  });

  it("carries correction prefill through candidate links and the search form", async () => {
    routeApi();
    await renderPage({
      q: "MAT",
      kind: "adjustment_decrease",
      reason: "Receipt correction — GRN GRN-1",
      quantity: "5",
      part_serial: "SER-9",
    });

    const candidate = container.querySelector(".queue-row");
    expect(candidate).not.toBeNull();
    const params = new URL(
      candidate?.getAttribute("href") ?? "",
      "http://x",
    ).searchParams;
    expect(params.get("material_id")).toBe(MAT_ID);
    expect(params.get("location_id")).toBe(LOC_ID);
    expect(params.get("kind")).toBe("adjustment_decrease");
    expect(params.get("reason")).toBe("Receipt correction — GRN GRN-1");
    expect(params.get("quantity")).toBe("5");
    expect(params.get("part_serial")).toBe("SER-9");

    const hiddenNames = Array.from(
      container.querySelectorAll("form.search input[type=hidden]"),
    ).map((element) => element.getAttribute("name"));
    expect(hiddenNames).toEqual(
      expect.arrayContaining(["kind", "reason", "quantity", "part_serial"]),
    );
  });

  it("loads a requested material by ID and rejects inactive records", async () => {
    routeApi();
    await renderPage({ material_id: MAT_ID, kind: "opening" });
    expect(mocks.apiGet).toHaveBeenCalledWith(
      `/v1/materials/${MAT_ID}`,
      "+919700000001",
    );
    expect(
      mocks.apiGet.mock.calls.some(([path]) =>
        String(path).startsWith("/v1/materials?"),
      ),
    ).toBe(false);
    expect(mocks.formProps).toHaveLength(1);
    expect(mocks.formProps[0].initialKind).toBe("opening");

    mocks.apiGet.mockReset();
    mocks.formProps.length = 0;
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/stock-locations")) return { items: [location] };
      if (path === `/v1/materials/${MAT_ID}`) {
        return { ...material, active: false };
      }
      if (path === "/v1/materials?limit=50") {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ material_id: MAT_ID, kind: "opening" });
    expect(mocks.formProps).toHaveLength(0);
    expect(container.textContent).toContain(
      "not active or could not be found",
    );
  });
});

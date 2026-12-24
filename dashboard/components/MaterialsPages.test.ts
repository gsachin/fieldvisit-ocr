// @vitest-environment jsdom
/**
 * MDA-143: materials beyond the first 200 rows stay reachable.
 *
 * * The materials list pages through `/v1/materials` with the backend cursor,
 *   preserves search/stock filters and labels the filtered total.
 * * Detail and edit pages read `GET /v1/materials/{id}` directly instead of
 *   scanning the first 200 rows, and map 404 / invalid IDs to "Material not
 *   found.".
 *
 * MDA-146: search/copy names code, name, part number, barcode and
 * keyboard-wedge scanning; category and active-status page filters preserve
 * each other across pagination and Clear.
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockApiError extends Error {
    status: number;
    code: string;
    constructor(message: string, status = 500, code = "API_ERROR") {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
    }
  }
  return {
    apiGet: vi.fn(),
    materialFormProps: [] as Record<string, unknown>[],
    roles: ["inventory_user"] as string[],
    MockApiError,
  };
});

vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.MockApiError,
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  OPENING_STOCK_ROLES: ["inventory_user", "system_admin"],
  TICKET_APPROVER_ROLES: ["reporting_manager", "system_admin"],
  MASTER_DATA_ROLES: ["master_data_admin", "system_admin"],
  COST_ROLES: ["master_data_admin", "system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => ({
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: mocks.roles,
  }),
}));

vi.mock("@/app/(app)/inventory/materials/actions", () => ({
  removeMaterialImageAction: vi.fn(),
  toggleMaterialActiveAction: vi.fn(),
  updateMaterialAction: vi.fn(),
}));

vi.mock("@/components/MaterialForm", () => ({
  MaterialForm: (props: Record<string, unknown>) => {
    mocks.materialFormProps.push(props);
    return null;
  },
}));

import MaterialsPage from "../app/(app)/inventory/materials/page";
import MaterialDetailPage from "../app/(app)/inventory/materials/[id]/page";
import EditMaterialPage from "../app/(app)/inventory/materials/[id]/edit/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const MATERIAL_ID = "11111111-1111-4111-8111-111111111205";

function pairCursor(name: string, code: string): string {
  return Buffer.from(JSON.stringify([name, code]), "utf8").toString(
    "base64url",
  );
}

function materialRow(index: number, id?: string) {
  return {
    id: id ?? `11111111-1111-4111-8111-${String(index).padStart(12, "0")}`,
    code: `MDA143-${String(index).padStart(3, "0")}`,
    name: `MDA143 part ${String(index).padStart(3, "0")}`,
    description: null,
    unit: "pcs",
    active: true,
    default_stock_location: null,
    default_location_id: null,
    category: null,
    chargeable: false,
    unit_price_minor: 0,
    cost_price_minor: null,
    stock_value_minor: null,
    hsn_sac: null,
    gst_rate_bp: null,
    price_visible: true,
    cost_visible: false,
    part_number: null,
    barcode: null,
    minimum_level: null,
    serialised: false,
    has_image: false,
  };
}

function availabilityRow(materialId: string, stockStatus: string) {
  return {
    material_id: materialId,
    material_name: "part",
    material_code: "code",
    location_id: "loc-1",
    location_code: "LOC-1",
    unit: "pcs",
    on_hand: 0,
    available: 0,
    minimum_level: null,
    effective_minimum: null,
    minimum_source: "none",
    incoming_pending: 0,
    incoming_in_transit: 0,
    outgoing_in_transit: 0,
    proposed: 0,
    held: 0,
    reorder_quantity: 0,
    stock_status: stockStatus,
    negative_exception: false,
    last_activity_at: null,
  };
}

const emptyAvailability = {
  items: [],
  view: null,
  next_cursor: null,
  projection_status: "unknown",
  projection_checked_at: null,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.materialFormProps.length = 0;
  mocks.roles = ["inventory_user"];
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function render(element: ReactElement) {
  await act(async () => root.render(element));
}

function listRoutes(overrides: {
  materials?: unknown;
  availability?: unknown;
}) {
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/materials?")) {
      return overrides.materials ?? { items: [], next_cursor: null, total_count: 0 };
    }
    if (path.startsWith("/v1/inventory/availability")) {
      return overrides.availability ?? emptyAvailability;
    }
    if (path.startsWith("/v1/inventory/holds")) return { items: [] };
    if (path.startsWith("/v1/inventory/transactions")) {
      return { items: [], next_cursor: null };
    }
    throw new Error(`unexpected apiGet ${path}`);
  });
}

async function renderMaterialsList(params: Record<string, string>) {
  const element = (await MaterialsPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await render(element);
}

function anchorByText(text: string): HTMLAnchorElement | undefined {
  return Array.from(container.querySelectorAll("a")).find(
    (anchor) => anchor.textContent?.trim() === text,
  ) as HTMLAnchorElement | undefined;
}

describe("materials list cursor paging", () => {
  it("passes the cursor to the API and reaches material 205 on the next page", async () => {
    const firstPage = Array.from({ length: 200 }, (_, index) =>
      materialRow(index + 1),
    );
    const nextCursor = pairCursor("MDA143 part 200", "MDA143-200");
    listRoutes({
      materials: { items: firstPage, next_cursor: nextCursor, total_count: 205 },
    });

    await renderMaterialsList({});

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/materials?limit=200&include_inactive=true",
      "+919700000001",
    );
    expect(container.textContent).toContain("200 of 205");
    expect(container.textContent).toContain("materials shown");
    expect(anchorByText("First page")).toBeUndefined();
    const more = anchorByText("More materials");
    expect(more?.getAttribute("href")).toBe(
      `/inventory/materials?cursor=${encodeURIComponent(nextCursor)}`,
    );

    // Second page returns material 205 with its direct detail/edit links.
    mocks.apiGet.mockReset();
    const beyond = materialRow(205, MATERIAL_ID);
    listRoutes({
      materials: { items: [beyond], next_cursor: null, total_count: 205 },
    });
    await renderMaterialsList({ cursor: nextCursor });

    expect(mocks.apiGet).toHaveBeenCalledWith(
      `/v1/materials?limit=200&include_inactive=true&cursor=${encodeURIComponent(nextCursor)}`,
      "+919700000001",
    );
    expect(container.textContent).toContain("MDA143 part 205");
    expect(
      container.querySelector(`a[href="/inventory/materials/${MATERIAL_ID}"]`),
    ).not.toBeNull();
    expect(
      container.querySelector(
        `a[href="/inventory/materials/${MATERIAL_ID}/edit"]`,
      ),
    ).not.toBeNull();
    expect(anchorByText("First page")?.getAttribute("href")).toBe(
      "/inventory/materials",
    );
    expect(anchorByText("More materials")).toBeUndefined();
  });

  it("preserves search and stock filter in pager and chip links", async () => {
    const nextCursor = pairCursor("Pump seal", "MDA143-200");
    const row = materialRow(1);
    listRoutes({
      materials: { items: [row], next_cursor: nextCursor, total_count: 3 },
      availability: {
        ...emptyAvailability,
        items: [availabilityRow(row.id, "out_of_stock")],
      },
    });

    await renderMaterialsList({ q: "pump", stock: "out" });

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/materials?limit=200&include_inactive=true&q=pump",
      "+919700000001",
    );
    expect(container.textContent).toContain("1 of 3");
    expect(anchorByText("More materials")?.getAttribute("href")).toBe(
      `/inventory/materials?q=pump&stock=out&cursor=${encodeURIComponent(nextCursor)}`,
    );
    expect(anchorByText("All materials")?.getAttribute("href")).toBe(
      "/inventory/materials?q=pump",
    );
    expect(container.textContent).toContain(
      "Stock, category and active-status filters apply to the materials loaded on this page.",
    );
  });

  it("drops an invalid cursor instead of sending it to the API", async () => {
    listRoutes({});

    await renderMaterialsList({ q: "pump", cursor: "not-a-cursor" });

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/materials?limit=200&include_inactive=true&q=pump",
      "+919700000001",
    );
  });
});

describe("MDA-146 material search, scanner and filters", () => {
  it("explains searchable fields and keyboard-wedge scanning and exposes category/status filters", async () => {
    listRoutes({
      materials: {
        items: [
          { ...materialRow(1), category: "Probes" },
          { ...materialRow(2), category: "Filters" },
          { ...materialRow(3), category: null },
        ],
        next_cursor: null,
        total_count: 3,
      },
    });
    await renderMaterialsList({});

    const search =
      container.querySelector<HTMLInputElement>('input[name="q"]');
    expect(search).not.toBeNull();
    expect(search?.getAttribute("placeholder")).toBe(
      "Scan barcode or search code, name or part number",
    );
    expect(search?.getAttribute("aria-describedby")).toBe(
      "material-search-hint",
    );
    expect(document.activeElement).toBe(search);
    const hint = container.querySelector("#material-search-hint");
    expect(hint?.textContent).toContain(
      "Searches code, name, part number and barcode.",
    );
    expect(hint?.textContent).toContain("keyboard-wedge scanner");
    expect(hint?.textContent).toContain("Enter submits the search");
    const categorySelect = container.querySelector<HTMLSelectElement>(
      'select[name="category"]',
    );
    expect(categorySelect?.getAttribute("aria-label")).toBe("Category filter");
    expect(
      Array.from(categorySelect?.options ?? []).map((option) => option.value),
    ).toEqual(["", "Filters", "Probes"]);
    const statusGroup = container.querySelector(
      '[role="group"][aria-label="Active status filter"]',
    );
    expect(statusGroup).not.toBeNull();
    expect(
      Array.from(statusGroup?.querySelectorAll("a") ?? []).map((anchor) =>
        anchor.textContent?.trim(),
      ),
    ).toEqual(["All statuses", "Active", "Inactive"]);
  });

  it("filters the loaded page by category and active status and preserves all filters in links", async () => {
    const activeFilter = {
      ...materialRow(1),
      name: "Active Filter",
      category: "Filters",
      active: true,
    };
    const activeProbe = {
      ...materialRow(2),
      name: "Active Probe",
      category: "Probes",
      active: true,
    };
    const inactiveFilter = {
      ...materialRow(3),
      name: "Inactive Filter",
      category: "Filters",
      active: false,
    };
    const nextCursor = pairCursor("MDA143 part 3", "MDA143-003");
    listRoutes({
      materials: {
        items: [activeFilter, activeProbe, inactiveFilter],
        next_cursor: nextCursor,
        total_count: 3,
      },
    });

    await renderMaterialsList({ category: "Filters", status: "active" });

    expect(container.textContent).toContain("Active Filter");
    expect(container.textContent).not.toContain("Active Probe");
    expect(container.textContent).not.toContain("Inactive Filter");
    expect(container.textContent).toContain(
      "Showing 1 of 3 materials on this page.",
    );
    expect(container.textContent).toContain(
      "Stock, category and active-status filters apply to the materials loaded on this page.",
    );
    const categorySelect = container.querySelector<HTMLSelectElement>(
      'select[name="category"]',
    );
    expect(categorySelect?.value).toBe("Filters");
    const hidden = Array.from(
      container.querySelectorAll<HTMLInputElement>(
        "form.search input[type=hidden]",
      ),
    );
    expect(hidden.map((input) => [input.name, input.value])).toEqual([
      ["status", "active"],
    ]);
    expect(anchorByText("Active")?.getAttribute("aria-current")).toBe("true");
    expect(anchorByText("More materials")?.getAttribute("href")).toBe(
      `/inventory/materials?category=Filters&status=active&cursor=${encodeURIComponent(nextCursor)}`,
    );
    expect(anchorByText("Inactive")?.getAttribute("href")).toBe(
      "/inventory/materials?category=Filters&status=inactive",
    );
    expect(anchorByText("No stock")?.getAttribute("href")).toBe(
      "/inventory/materials?stock=out&category=Filters&status=active",
    );
    expect(anchorByText("Clear")?.getAttribute("href")).toBe(
      "/inventory/materials",
    );
  });

  it("shows a filtered empty state when every loaded material is excluded", async () => {
    listRoutes({
      materials: {
        items: [{ ...materialRow(1), category: "Filters", active: true }],
        next_cursor: null,
        total_count: 1,
      },
    });

    await renderMaterialsList({ category: "Filters", status: "inactive" });

    expect(container.textContent).toContain("No materials match");
    expect(container.textContent).toContain(
      "No materials match these filters on this page. Clear the filters or search.",
    );
    expect(container.textContent).not.toContain("MDA143 part 001");
  });

  it("keeps a selected category and status that are absent from loaded options", async () => {
    listRoutes({
      materials: {
        items: [{ ...materialRow(1), category: "Probes" }],
        next_cursor: null,
        total_count: 1,
      },
    });

    await renderMaterialsList({ category: "Tubes", status: "inactive" });

    const categorySelect = container.querySelector<HTMLSelectElement>(
      'select[name="category"]',
    );
    expect(
      Array.from(categorySelect?.options ?? []).map((option) => option.value),
    ).toEqual(["", "Probes", "Tubes"]);
    expect(categorySelect?.value).toBe("Tubes");
    const hidden = Array.from(
      container.querySelectorAll<HTMLInputElement>(
        "form.search input[type=hidden]",
      ),
    );
    expect(hidden.map((input) => [input.name, input.value])).toEqual([
      ["status", "inactive"],
    ]);
    expect(container.textContent).not.toContain("MDA143 part 001");
    expect(container.textContent).toContain(
      "No materials match these filters on this page. Clear the filters or search.",
    );
  });
});

function detailRoutes(material: unknown) {
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path === `/v1/materials/${MATERIAL_ID}`) {
      if (material instanceof Error) throw material;
      return material;
    }
    if (path.startsWith("/v1/inventory/availability")) return emptyAvailability;
    if (path.startsWith("/v1/inventory/transactions")) {
      return { items: [], next_cursor: null };
    }
    if (path.startsWith("/v1/inventory/holds")) return { items: [] };
    if (path.startsWith("/v1/inventory/balances")) return { items: [] };
    if (path === "/v1/stock-locations?include_inactive=true") {
      return { items: [] };
    }
    if (path === `/v1/materials/${MATERIAL_ID}/location-minimums`) {
      return { items: [] };
    }
    throw new Error(`unexpected apiGet ${path}`);
  });
}

describe("MDA-145 material create next steps", () => {
  it("offers role-aware next steps with the created id and keeps chargeable help", async () => {
    listRoutes({});
    await renderMaterialsList({
      created: "1",
      created_id: MATERIAL_ID,
      chargeable: "1",
    });

    expect(container.textContent).toContain("Material created.");
    expect(container.querySelector('[role="status"]')?.textContent).toContain(
      "Material created.",
    );
    expect(container.textContent).toContain("Chargeable part");
    expect(anchorByText("Record opening stock")?.getAttribute("href")).toBe(
      `/inventory/new?material_id=${MATERIAL_ID}&kind=opening`,
    );
    expect(anchorByText("View material")?.getAttribute("href")).toBe(
      `/inventory/materials/${MATERIAL_ID}`,
    );
    expect(anchorByText("Add another")?.getAttribute("href")).toBe(
      "/inventory/materials/new",
    );
    expect(anchorByText("Adjust stock")).toBeUndefined();
  });

  it("offers an allowed adjustment next step instead of opening stock to non-opening roles", async () => {
    mocks.roles = ["master_data_admin"];
    listRoutes({});
    await renderMaterialsList({
      created: "1",
      created_id: MATERIAL_ID,
    });

    expect(container.textContent).toContain("Material created.");
    expect(anchorByText("View material")?.getAttribute("href")).toBe(
      `/inventory/materials/${MATERIAL_ID}`,
    );
    expect(anchorByText("Add another")?.getAttribute("href")).toBe(
      "/inventory/materials/new",
    );
    expect(anchorByText("Record opening stock")).toBeUndefined();
    expect(anchorByText("Adjust stock")?.getAttribute("href")).toBe(
      `/inventory/new?material_id=${MATERIAL_ID}&kind=adjustment_increase`,
    );
  });

  it("ignores an invalid created material id but keeps a non-dead-end link", async () => {
    listRoutes({});
    await renderMaterialsList({
      created: "1",
      created_id: "not-a-material-id",
    });

    expect(container.textContent).toContain("Material created.");
    expect(anchorByText("Add another")?.getAttribute("href")).toBe(
      "/inventory/materials/new",
    );
    expect(anchorByText("View material")).toBeUndefined();
    expect(anchorByText("Record opening stock")).toBeUndefined();
    expect(anchorByText("Adjust stock")).toBeUndefined();
  });
});

describe("MDA-148 materials persona usability checks", () => {
  it("shows inventory users sale price/GST without cost and the opening-stock action", async () => {
    mocks.roles = ["inventory_user"];
    detailRoutes({
      ...materialRow(1, MATERIAL_ID),
      name: "Price Visible Kit",
      unit_price_minor: 123456,
      gst_rate_bp: 1800,
      hsn_sac: "8504",
      price_visible: true,
      cost_visible: false,
      cost_price_minor: null,
      default_location_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      default_stock_location: "STORE-1",
    });

    const element = (await MaterialDetailPage({
      params: Promise.resolve({ id: MATERIAL_ID }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await render(element);

    expect(container.textContent).toContain("Pricing & tax");
    expect(container.textContent).toContain("Sale price");
    expect(container.textContent).toContain("₹1,234.56");
    expect(container.textContent).toContain("18%");
    expect(container.textContent).not.toContain("Cost price");
    expect(container.textContent).not.toContain("Stock valuation");
    expect(anchorByText("Record opening stock")).not.toBeUndefined();
    expect(anchorByText("Adjust stock")).not.toBeUndefined();
  });

  it("shows master-data admins cost and valuation without opening-stock action", async () => {
    mocks.roles = ["master_data_admin"];
    detailRoutes({
      ...materialRow(2, MATERIAL_ID),
      name: "Cost Visible Kit",
      unit_price_minor: 12500,
      gst_rate_bp: 1800,
      price_visible: true,
      cost_visible: true,
      cost_price_minor: 8000,
      stock_value_minor: 400000,
    });

    const element = (await MaterialDetailPage({
      params: Promise.resolve({ id: MATERIAL_ID }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await render(element);

    expect(container.textContent).toContain("Cost price");
    expect(container.textContent).toContain("Stock valuation");
    expect(container.textContent).toContain("₹80.00");
    expect(anchorByText("Record opening stock")).toBeUndefined();
    expect(anchorByText("Adjust stock")).not.toBeUndefined();
  });
});

describe("material detail page direct read", () => {
  it("loads material 205 by ID without requesting the capped list", async () => {
    detailRoutes(materialRow(205, MATERIAL_ID));

    const element = (await MaterialDetailPage({
      params: Promise.resolve({ id: MATERIAL_ID }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await render(element);

    expect(mocks.apiGet).toHaveBeenCalledWith(
      `/v1/materials/${MATERIAL_ID}`,
      "+919700000001",
    );
    expect(
      mocks.apiGet.mock.calls.some(([path]) =>
        String(path).startsWith("/v1/materials?"),
      ),
    ).toBe(false);
    expect(container.textContent).toContain("MDA143 part 205");
    expect(container.textContent).toContain("MDA143-205");
    expect(
      anchorByText("Edit")?.getAttribute("href"),
    ).toBe(`/inventory/materials/${MATERIAL_ID}/edit`);
  });

  it("shows Material not found on a 404 and skips API calls for invalid IDs", async () => {
    detailRoutes(new mocks.MockApiError("Material was not found.", 404, "NOT_FOUND"));

    const missing = (await MaterialDetailPage({
      params: Promise.resolve({ id: MATERIAL_ID }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await render(missing);

    expect(container.textContent).toContain("Material not found.");
    expect(mocks.apiGet).toHaveBeenCalledTimes(1);

    mocks.apiGet.mockReset();
    const invalid = (await MaterialDetailPage({
      params: Promise.resolve({ id: "not-a-uuid" }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await render(invalid);

    expect(mocks.apiGet).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Material not found.");
  });
});

describe("material edit page direct read", () => {
  it("loads material 205 by ID and renders the edit form with it", async () => {
    detailRoutes(materialRow(205, MATERIAL_ID));

    const element = (await EditMaterialPage({
      params: Promise.resolve({ id: MATERIAL_ID }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await render(element);

    expect(mocks.apiGet).toHaveBeenCalledWith(
      `/v1/materials/${MATERIAL_ID}`,
      "+919700000001",
    );
    expect(
      mocks.apiGet.mock.calls.some(([path]) =>
        String(path).startsWith("/v1/materials?"),
      ),
    ).toBe(false);
    expect(mocks.materialFormProps).toHaveLength(1);
    expect(
      (mocks.materialFormProps[0].material as { id: string }).id,
    ).toBe(MATERIAL_ID);
    expect(mocks.materialFormProps[0].mode).toBe("edit");
    expect(container.textContent).toContain("Edit MDA143 part 205");
  });

  it("shows Material not found on a 404 and skips API calls for invalid IDs", async () => {
    detailRoutes(new mocks.MockApiError("Material was not found.", 404, "NOT_FOUND"));

    const missing = (await EditMaterialPage({
      params: Promise.resolve({ id: MATERIAL_ID }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await render(missing);

    expect(container.textContent).toContain("Material not found.");
    expect(mocks.materialFormProps).toHaveLength(0);

    mocks.apiGet.mockReset();
    const invalid = (await EditMaterialPage({
      params: Promise.resolve({ id: "not-a-uuid" }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await render(invalid);

    expect(mocks.apiGet).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Material not found.");
  });
});

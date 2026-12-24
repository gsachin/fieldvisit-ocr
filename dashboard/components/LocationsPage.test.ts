// @vitest-environment jsdom
/**
 * G07 / MDA-005 + MDA-008: /inventory/locations explains each Kind's link
 * field, shows linked names, provides search/status filters, confirms
 * deactivation and explains blocked deactivation with resolution links.
 */

import { act, createElement, type ReactElement } from "react";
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
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: ["inventory_user"],
  }),
}));
vi.mock("@/app/(app)/inventory/locations/actions", () => ({
  createLocationAction: vi.fn(),
  toggleLocationAction: vi.fn(),
  updateLocationAction: vi.fn(),
}));

import { LOCATION_LINK_HELP } from "@/lib/location-form";
import InventoryLocationsPage from "../app/(app)/inventory/locations/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const STORE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const VAN_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const ENGINEER_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ENGINEERS = [
  { id: USER_ID, name: "Field User", employee_code: "EMP-01" },
  {
    id: "12121212-1212-4121-8121-121212121212",
    name: "Second Engineer",
    employee_code: null,
  },
];

const INACTIVE_KIT = {
  id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
  code: "ENG-OLD",
  name: "Old Engineer Kit",
  kind: "engineer",
  active: false,
  user_id: USER_ID,
  warehouse_location_id: null,
  user_name: "Field User",
  warehouse_location_code: null,
  warehouse_location_name: null,
};

const LOCATIONS = [
  {
    id: STORE_ID,
    code: "STORE-1",
    name: "Central Store",
    kind: "stores",
    active: true,
    user_id: null,
    warehouse_location_id: null,
    user_name: null,
    warehouse_location_code: null,
    warehouse_location_name: null,
  },
  {
    id: VAN_ID,
    code: "VAN-1",
    name: "North Van",
    kind: "van",
    active: true,
    user_id: null,
    warehouse_location_id: STORE_ID,
    user_name: null,
    warehouse_location_code: "STORE-1",
    warehouse_location_name: "Central Store",
  },
  {
    id: ENGINEER_ID,
    code: "ENG-1",
    name: "Engineer Kit",
    kind: "engineer",
    active: true,
    user_id: USER_ID,
    warehouse_location_id: null,
    user_name: "Field User",
    warehouse_location_code: null,
    warehouse_location_name: null,
  },
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  mocks.apiGet.mockReset();
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/stock-locations")) return { items: LOCATIONS };
    if (path.startsWith("/v1/inventory/availability")) return { items: [] };
    if (path === "/v1/reports/options") {
      return {
        centres: [],
        engineers: ENGINEERS,
        materials: [],
        models: [],
        service_types: [],
      };
    }
    throw new Error(`unexpected API path ${path}`);
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderPage(
  searchParams: Record<string, string | string[]> = {},
  locations = LOCATIONS,
  engineers: typeof ENGINEERS | null = ENGINEERS,
) {
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/stock-locations")) return { items: locations };
    if (path.startsWith("/v1/inventory/availability")) return { items: [] };
    if (path === "/v1/reports/options") {
      if (engineers === null) throw new Error("options unavailable");
      return {
        centres: [],
        engineers,
        materials: [],
        models: [],
        service_types: [],
      };
    }
    throw new Error(`unexpected API path ${path}`);
  });
  const element = (await InventoryLocationsPage({
    searchParams: Promise.resolve(searchParams),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

function tableRows(): Element[] {
  return Array.from(container.querySelectorAll(".table-row"));
}

describe("InventoryLocationsPage link guidance", () => {
  it("renders per-Kind create guidance without a link for Stores", async () => {
    await renderPage();
    expect(container.querySelector("#location-kind-hint")?.textContent).toBe(
      LOCATION_LINK_HELP.stores,
    );
    expect(container.querySelector("#location-user")).toBeNull();
    expect(container.querySelector("#location-warehouse")).toBeNull();
  });

  it("shows linked user and warehouse names instead of raw UUIDs in the table", async () => {
    await renderPage();

    function rowCells(name: string): string[] {
      const row = Array.from(container.querySelectorAll(".table-row")).find(
        (candidate) => candidate.textContent?.includes(name),
      );
      if (!row) throw new Error(`missing table row ${name}`);
      return Array.from(row.children)
        .filter((child) => child.tagName === "SPAN")
        .map((child) => child.textContent?.trim() ?? "");
    }

    const engineerCells = rowCells("Engineer Kit");
    // Location, Kind, Links, Status, Warehouse, actions.
    expect(engineerCells[2]).toBe("Field User");
    expect(engineerCells[2]).not.toContain(USER_ID);
    expect(engineerCells[4]).toBe("—");

    const vanCells = rowCells("North Van");
    expect(vanCells[2]).toBe("—");
    expect(vanCells[4]).toBe("STORE-1 · Central Store");
    expect(vanCells[4]).not.toContain(STORE_ID);

    const storeCells = rowCells("Central Store");
    expect(storeCells[0]).toContain("STORE-1");
    expect(storeCells[2]).toBe("—");
    expect(storeCells[4]).toBe("—");
  });

  it("keeps locations usable and warns when active engineer options fail", async () => {
    await renderPage({}, LOCATIONS, null);
    expect(tableRows()).toHaveLength(3);
    expect(container.textContent).toContain(
      "Active engineers could not be loaded.",
    );
    expect(container.textContent).toContain("Central Store");
  });

  it("offers active engineer and Stores pickers instead of UUID entry", async () => {
    await renderPage();

    const createKind = container.querySelector<HTMLSelectElement>(
      "#location-kind",
    );
    if (!createKind) throw new Error("missing create kind select");
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLSelectElement.prototype,
        "value",
      )?.set;
      setter?.call(createKind, "engineer");
      createKind.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const createUser = container.querySelector<HTMLSelectElement>(
      "#location-user",
    );
    expect(createUser?.tagName).toBe("SELECT");
    const createOptions = Array.from(
      createUser?.querySelectorAll("option") ?? [],
    );
    expect(createOptions[0]?.textContent).toBe("Choose an active engineer");
    expect(createOptions[1]?.textContent).toBe("Field User (EMP-01)");
    expect(createOptions[2]?.textContent).toBe("Second Engineer");
    expect(container.querySelector("#location-user-hint")?.textContent).toBe(
      LOCATION_LINK_HELP.engineer,
    );

    const engineerLabel = container.querySelector(
      `label[for="location-edit-${ENGINEER_ID}-user"]`,
    );
    expect(engineerLabel?.textContent).toContain("Engineer");
    const engineerSelect = container.querySelector<HTMLSelectElement>(
      `#location-edit-${ENGINEER_ID}-user`,
    );
    expect(engineerSelect?.tagName).toBe("SELECT");
    expect(engineerSelect?.value).toBe(USER_ID);
    expect(engineerSelect?.getAttribute("aria-describedby")).toBe(
      `location-edit-${ENGINEER_ID}-user-hint`,
    );
    expect(
      Array.from(engineerSelect?.querySelectorAll("option") ?? [])[1]
        ?.textContent,
    ).toBe("Field User (EMP-01)");
    expect(
      container.querySelector(`#location-edit-${ENGINEER_ID}-user-hint`)
        ?.textContent,
    ).toContain(LOCATION_LINK_HELP.engineer);
    expect(
      container.querySelector(`#location-edit-${ENGINEER_ID}-user-hint`)
        ?.textContent,
    ).toContain("Current link: Field User.");

    const vanSelect = container.querySelector<HTMLSelectElement>(
      `#location-edit-${VAN_ID}-warehouse`,
    );
    expect(vanSelect?.getAttribute("aria-describedby")).toBe(
      `location-edit-${VAN_ID}-warehouse-hint`,
    );
    expect(vanSelect?.value).toBe(STORE_ID);
    const options = Array.from(vanSelect?.querySelectorAll("option") ?? []);
    expect(options[1]?.textContent).toBe("STORE-1 · Central Store");
    expect(
      container.querySelector(`#location-edit-${VAN_ID}-warehouse-hint`)
        ?.textContent,
    ).toContain(LOCATION_LINK_HELP.van);

    // Stores rows keep no link controls and explain no link is needed.
    expect(
      container.querySelector(`#location-edit-${STORE_ID}-user`),
    ).toBeNull();
    expect(
      container.querySelector(`#location-edit-${STORE_ID}-warehouse`),
    ).toBeNull();
    expect(
      container.querySelector(`#location-edit-${STORE_ID}-kind-hint`)
        ?.textContent,
    ).toBe(LOCATION_LINK_HELP.stores);
    expect(
      container.querySelector(`label[for="location-edit-${STORE_ID}-name"]`),
    ).not.toBeNull();
  });
});

describe("InventoryLocationsPage search, filters and deactivation safety", () => {
  it("filters by search and active/inactive status and offers Clear", async () => {
    const all = [...LOCATIONS, INACTIVE_KIT];

    await renderPage({ q: "north" }, all);
    expect(tableRows()).toHaveLength(1);
    expect(tableRows()[0]?.textContent).toContain("North Van");
    expect(container.textContent).toContain("1 of 4");
    expect(
      container.querySelector<HTMLInputElement>('input[name="q"]')?.value,
    ).toBe("north");
    const clear = Array.from(container.querySelectorAll("a")).find(
      (link) => link.textContent?.trim() === "Clear",
    );
    expect(clear?.getAttribute("href")).toBe("/inventory/locations");

    await renderPage({ status: "active" }, all);
    expect(tableRows()).toHaveLength(3);
    expect(container.textContent).not.toContain("Old Engineer Kit");

    await renderPage({ status: "inactive" }, all);
    expect(tableRows()).toHaveLength(1);
    expect(tableRows()[0]?.textContent).toContain("Old Engineer Kit");

    await renderPage({ q: "zzz" }, all);
    expect(tableRows()).toHaveLength(0);
    expect(container.textContent).toContain("No locations match these filters");

    await renderPage({ q: "central store", view: "used_collected" }, all);
    expect(tableRows()).toHaveLength(2);
    expect(
      container.querySelector<HTMLInputElement>('input[name="view"]')?.value,
    ).toBe("used_collected");
    const activeChip = Array.from(container.querySelectorAll("a.chip")).find(
      (link) => link.textContent?.trim() === "Active",
    );
    expect(activeChip?.getAttribute("href")).toBe(
      "/inventory/locations?q=central+store&status=active&view=used_collected",
    );
  });

  it("asks for confirmation before deactivating or activating a location", async () => {
    await renderPage({}, [...LOCATIONS, INACTIVE_KIT]);

    const activateDialogs = Array.from(
      container.querySelectorAll(".confirm-dialog"),
    ).filter((dialog) => dialog.textContent?.includes("Activate ENG-OLD?"));
    expect(activateDialogs).toHaveLength(1);
    expect(activateDialogs[0]?.textContent).toContain(
      "Reactivating ENG-OLD · Old Engineer Kit makes it selectable for stock movements and pickers again.",
    );
    expect(
      Array.from(activateDialogs[0]?.querySelectorAll("button") ?? []).some(
        (button) => button.textContent?.trim() === "Activate location",
      ),
    ).toBe(true);

    const deactivateDialog = Array.from(
      container.querySelectorAll(".confirm-dialog"),
    ).find((dialog) => dialog.textContent?.includes("Deactivate STORE-1?"));
    expect(deactivateDialog).toBeDefined();
    expect(deactivateDialog?.textContent).toContain(
      "Deactivation is blocked while stock, pending movements or in-transit transfers exist.",
    );
    const hiddenValues = Array.from(
      deactivateDialog?.querySelectorAll<HTMLInputElement>(
        'input[type="hidden"]',
      ) ?? [],
    ).map((input) => [input.name, input.value]);
    expect(hiddenValues).toEqual([
      ["locationId", STORE_ID],
      ["active", "true"],
    ]);
    expect(
      Array.from(deactivateDialog?.querySelectorAll("button") ?? []).some(
        (button) => button.textContent?.trim() === "Deactivate location",
      ),
    ).toBe(true);
  });

  it("explains blocked deactivation with resolution links from allowed actions", async () => {
    await renderPage({
      blocked: "LOCATION_HAS_STOCK",
      blocked_location: VAN_ID,
      action: ["view_location_stock", "transfer_stock"],
    });
    const callout = container.querySelector(".callout-warn");
    expect(callout?.textContent).toContain(
      "Deactivation blocked: stock on hand",
    );
    expect(callout?.textContent).toContain(
      "VAN-1 · North Van still holds stock or pending movements. Transfer or adjust the stock before deactivating the location.",
    );
    const stockLink = Array.from(callout?.querySelectorAll("a") ?? []).find(
      (link) => link.textContent?.trim() === "View stock at this location",
    );
    expect(stockLink?.getAttribute("href")).toBe(
      `/inventory?stock_location=${VAN_ID}#stock-on-hand`,
    );
    const transferLink = Array.from(callout?.querySelectorAll("a") ?? []).find(
      (link) => link.textContent?.trim() === "Start a stock transfer",
    );
    expect(transferLink?.getAttribute("href")).toBe("/inventory/transfers/new");

    await renderPage({
      blocked: "LOCATION_HAS_TRANSIT",
      blocked_location: VAN_ID,
      action: "view_transfers",
    });
    const transit = container.querySelector(".callout-warn");
    expect(transit?.textContent).toContain(
      "Deactivation blocked: in-transit transfer",
    );
    expect(transit?.textContent).toContain(
      "VAN-1 · North Van has stock in transit on a dispatched transfer.",
    );
    const transfersLink = Array.from(transit?.querySelectorAll("a") ?? []).find(
      (link) => link.textContent?.trim() === "View in-transit transfers",
    );
    expect(transfersLink?.getAttribute("href")).toBe(
      "/inventory/transfers?status=dispatched",
    );

    // Unknown blocked codes are ignored; ordinary errors still show the banner.
    await renderPage({ blocked: "NOT_A_CODE", error: "Server said no." });
    expect(container.querySelector(".callout-warn")).toBeNull();
    expect(container.querySelector(".banner-error")?.textContent).toContain(
      "Server said no.",
    );
  });
});

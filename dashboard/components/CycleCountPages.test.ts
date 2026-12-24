// @vitest-environment jsdom
/**
 * MDA-233 / MDA-204 / IU-100: the cycle count list must not show a misleading
 * "0 match" sub-label for blind draft/in-progress sessions.
 */

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  authRoles: ["inventory_user"] as string[],
}));

const actionMocks = vi.hoisted(() => ({
  createCountAction: vi.fn(),
  previewCountSetupAction: vi.fn(),
}));

vi.mock("@/app/(app)/inventory/cycle-counts/actions", () => actionMocks);

vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status = 500;
    code = "UNKNOWN";
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  SYSTEM_ADMIN_ROLES: ["system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: mocks.authRoles,
  }),
}));

import CycleCountsPage from "../app/(app)/inventory/cycle-counts/page";
import NewCycleCountPage from "../app/(app)/inventory/cycle-counts/new/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function sessionRow(
  id: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    id,
    code: `CNT-${id}`,
    status: "in_progress",
    location_id: "loc-1",
    location_code: "LOC-1",
    location_name: "Central store",
    scope: { type: "all", category: null, material_ids: [] },
    blind_count: true,
    note: null,
    line_count: 10,
    counted_line_count: 3,
    match_count: 0,
    variance_count: 0,
    adjustment_count: 0,
    pending_adjustment_count: 0,
    approved_adjustment_count: 0,
    rejected_adjustment_count: 0,
    created_at: "2026-12-01T10:00:00Z",
    submitted_at: null,
    previous_count_id: null,
    lines: [],
    ...overrides,
  };
}

const items = [
  sessionRow("blind-progress", { blind_count: true, status: "in_progress" }),
  sessionRow("blind-draft", {
    blind_count: true,
    status: "draft",
    counted_line_count: 0,
  }),
  sessionRow("blind-submitted", {
    blind_count: true,
    status: "submitted",
    match_count: 3,
    variance_count: 1,
    submitted_at: "2026-12-01T11:00:00Z",
  }),
  sessionRow("blind-off", {
    blind_count: false,
    status: "in_progress",
    match_count: 4,
    variance_count: 2,
  }),
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.authRoles = ["inventory_user"];
  actionMocks.createCountAction.mockReset();
  actionMocks.previewCountSetupAction.mockReset();
  actionMocks.previewCountSetupAction.mockResolvedValue({
    preview: {
      location_id: "loc-1",
      location_code: "LOC-1",
      location_name: "Central store",
      scope: { type: "all", category: null, material_ids: [] },
      material_count: 2,
      line_count: 4,
    },
    error: null,
    code: null,
    details: [],
  });
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/inventory/counts")) {
      return { items, next_cursor: null };
    }
    if (path.startsWith("/v1/stock-locations")) {
      return { items: [] };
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

async function renderPage() {
  const element = (await CycleCountsPage({
    searchParams: Promise.resolve({}),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

describe("cycle counts list blind match sub-label (MDA-233)", () => {
  it("hides match counts for blind draft/in-progress rows and shows them once revealed", async () => {
    await renderPage();
    const rows = Array.from(container.querySelectorAll("tbody tr"));
    expect(rows).toHaveLength(4);
    const varianceCells = rows.map(
      (row) => row.querySelectorAll("td")[3]?.textContent ?? "",
    );
    expect(varianceCells[0]).toContain("Hidden (blind)");
    expect(varianceCells[0]).toContain("Matches hidden until submit");
    expect(varianceCells[0]).not.toContain("0 match");
    expect(varianceCells[1]).toContain("Matches hidden until submit");
    expect(varianceCells[1]).not.toContain("0 match");
    expect(varianceCells[2]).toContain("1");
    expect(varianceCells[2]).toContain("3 match");
    expect(varianceCells[3]).toContain("2");
    expect(varianceCells[3]).toContain("4 match");
  });
});


describe("recount setup (MDA-207)", () => {
  it("blocks the setup form when ?previous cannot load", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/stock-locations")) return { items: [] };
      if (path.startsWith("/v1/materials")) return { items: [] };
      if (path.startsWith("/v1/inventory/counts/bad-id")) {
        throw new Error("Count not found.");
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await NewCycleCountPage({
      searchParams: Promise.resolve({ previous: "bad-id" }),
    })) as ReactElement;
    await act(async () => {
      root.render(element);
    });
    expect(container.textContent).toContain("Recount unavailable");
    expect(container.textContent).toContain("Count not found.");
    expect(container.querySelector("form.cycle-count-form")).toBeNull();
    expect(container.textContent).not.toContain("Start count");
    expect(container.textContent).not.toContain("Start recount");
    const back = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.getAttribute("href") === "/inventory/cycle-counts",
    );
    expect(back).toBeTruthy();
  });

  it("titles the recount and locks location, scope and blind controls", async () => {
    const previous = {
      id: "prev-1",
      code: "CNT-PREV",
      status: "closed",
      location_id: "loc-1",
      location_code: "LOC-1",
      location_name: "Central store",
      scope: { type: "category", category: "Filters", material_ids: [] },
      blind_count: true,
      lines: [],
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/stock-locations") {
        return {
          items: [
            {
              id: "loc-1",
              code: "LOC-1",
              name: "Central store",
              kind: "stores",
              active: true,
              user_id: null,
              warehouse_location_id: null,
            },
          ],
        };
      }
      if (path.startsWith("/v1/materials")) {
        return {
          items: [
            {
              id: "mat-1",
              code: "MAT-1",
              name: "Filter A",
              active: true,
              category: "Filters",
              unit: "pcs",
            },
          ],
        };
      }
      if (path === "/v1/inventory/counts/prev-1") return previous;
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await NewCycleCountPage({
      searchParams: Promise.resolve({ previous: "prev-1" }),
    })) as ReactElement;
    await act(async () => {
      root.render(element);
    });
    expect(container.textContent).toContain("Recount of CNT-PREV");
    expect(container.textContent).toContain("locked");
    const location = container.querySelector(
      "#count-location",
    ) as HTMLSelectElement;
    const scope = container.querySelector("#count-scope") as HTMLSelectElement;
    const category = container.querySelector(
      "#count-category",
    ) as HTMLSelectElement;
    const blind = container.querySelector("#count-blind") as HTMLInputElement;
    expect(location.disabled).toBe(true);
    expect(scope.disabled).toBe(true);
    expect(category.disabled).toBe(true);
    expect(blind.disabled).toBe(true);
    const hidden = container.querySelector(
      'input[name="previous_count_id"]',
    ) as HTMLInputElement;
    expect(hidden.value).toBe("prev-1");
    expect(container.textContent).toContain("Start recount");
  });
});


async function flushAsync() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function selectValue(id: string, value: string) {
  const target = container.querySelector(`#${id}`) as HTMLSelectElement;
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(target, value);
    target.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await flushAsync();
}

async function setCheckbox(id: string, checked: boolean) {
  const target = container.querySelector(`#${id}`) as HTMLInputElement;
  await act(async () => {
    target.click();
  });
  if (target.checked !== checked) {
    await act(async () => {
      target.click();
    });
  }
  await flushAsync();
}

function locationRow() {
  return {
    id: "loc-1",
    code: "LOC-1",
    name: "Central store",
    kind: "stores",
    active: true,
    user_id: null,
    warehouse_location_id: null,
  };
}

function materialRow(index: number, overrides: Record<string, unknown> = {}) {
  const padded = String(index).padStart(3, "0");
  return {
    id: `mat-${padded}`,
    code: `MAT-${padded}`,
    name: `Material ${padded}`,
    active: true,
    category: "Filters",
    unit: "pcs",
    barcode: `BC-${padded}`,
    part_number: `PN-${padded}`,
    ...overrides,
  };
}

async function renderNewCount() {
  const element = (await NewCycleCountPage({
    searchParams: Promise.resolve({}),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
  await flushAsync();
}

describe("cycle count setup review and picker (IU-101/IU-106/MDA-206/MDA-226/MDA-237)", () => {
  it("starts with no location selected and requires a loaded review confirmation", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/stock-locations")) {
        return { items: [locationRow()] };
      }
      if (path.startsWith("/v1/materials")) {
        return { items: [materialRow(1), materialRow(2)] };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderNewCount();
    const location = container.querySelector(
      "#count-location",
    ) as HTMLSelectElement;
    expect(location.value).toBe("");
    const idempotencyInput = container.querySelector(
      'input[name="idempotencyKey"]',
    ) as HTMLInputElement;
    expect(idempotencyInput).not.toBeNull();
    expect(idempotencyInput.value.length).toBeGreaterThan(0);
    expect(idempotencyInput.value.length).toBeLessThanOrEqual(128);
    const start = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Start count",
    ) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
    expect(container.textContent).toContain("Choose a stock location.");
    expect(container.textContent).toContain("One location per count");
    expect(container.textContent).toContain(
      "All active materials assigned to or stocked at this location",
    );
    expect(container.textContent).not.toContain("MVP counts one location");

    await selectValue("count-location", "loc-1");
    expect(actionMocks.previewCountSetupAction).toHaveBeenCalledWith({
      locationId: "loc-1",
      scope: { type: "all", category: null, material_ids: [] },
    });
    expect(container.textContent).toContain("2 materials · 4 lines");
    expect(start.disabled).toBe(true);
    expect(container.textContent).toContain(
      "Confirm the setup review before starting.",
    );
    expect(start.getAttribute("aria-describedby")).toBe(
      "count-create-disable-reason",
    );

    await setCheckbox("count-confirm-review", true);
    expect(start.disabled).toBe(false);
    expect(
      (container.querySelector('input[name="idempotencyKey"]') as HTMLInputElement)
        .value,
    ).toBe(idempotencyInput.value);
  });

  it("loads all material pages so material 201+ is selectable", async () => {
    const firstPage = Array.from({ length: 200 }, (_, index) =>
      materialRow(index + 1),
    );
    const last = materialRow(201, { barcode: "BC-201", code: "MAT-201" });
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/stock-locations")) {
        return { items: [locationRow()] };
      }
      if (path === "/v1/materials?limit=200") {
        return { items: firstPage, next_cursor: "page-2" };
      }
      if (path === "/v1/materials?limit=200&cursor=page-2") {
        return { items: [last], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderNewCount();
    await selectValue("count-location", "loc-1");
    await selectValue("count-scope", "materials");
    expect(container.textContent).not.toContain(
      "No active materials match",
    );
    const checkbox = Array.from(
      container.querySelectorAll(".count-material-option"),
    ).find((label) => label.textContent?.includes("MAT-201"))?.querySelector(
      "input",
    ) as HTMLInputElement | null;
    expect(checkbox).not.toBeNull();
    await act(async () => {
      checkbox?.click();
    });
    await flushAsync();
    expect(container.textContent).toContain("MAT-201 · Material 201");
    expect(container.querySelector(".count-selected-chip")).not.toBeNull();
    const previewCall = actionMocks.previewCountSetupAction.mock.calls.at(-1)?.[0];
    expect(previewCall).toEqual({
      locationId: "loc-1",
      scope: {
        type: "materials",
        category: null,
        material_ids: ["mat-201"],
      },
    });
  });

  it("supports exact barcode Enter selection, select visible and clear", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/stock-locations")) {
        return { items: [locationRow()] };
      }
      if (path.startsWith("/v1/materials")) {
        return {
          items: [
            materialRow(1, { barcode: "BC-ONE" }),
            materialRow(2, { barcode: "BC-TWO" }),
          ],
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderNewCount();
    await selectValue("count-location", "loc-1");
    await selectValue("count-scope", "materials");
    const search = container.querySelector(
      "#count-material-search",
    ) as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value",
    )?.set;
    await act(async () => {
      setter?.call(search, "BC-ONE");
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      search.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    await flushAsync();
    expect(container.textContent).toContain("MAT-001 added to this count.");
    expect(container.querySelectorAll(".count-selected-chip")).toHaveLength(1);

    const selectAll = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.includes("Select all visible"),
    ) as HTMLButtonElement;
    await act(async () => {
      selectAll.click();
    });
    expect(container.querySelectorAll(".count-selected-chip")).toHaveLength(2);
    const clear = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Clear selection",
    ) as HTMLButtonElement;
    await act(async () => {
      clear.click();
    });
    expect(container.querySelectorAll(".count-selected-chip")).toHaveLength(0);
  });

  it("shows a picker error with retry instead of a false empty state when materials fail", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/stock-locations")) {
        return { items: [locationRow()] };
      }
      if (path.startsWith("/v1/materials")) {
        throw new Error("Materials service unavailable.");
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderNewCount();
    await selectValue("count-location", "loc-1");
    await selectValue("count-scope", "materials");
    expect(container.textContent).toContain("Materials service unavailable.");
    expect(container.textContent).toContain("Retry loading materials");
    expect(container.textContent).not.toContain("No active materials match");
  });

  it("shows no-locations guidance and a disabled reason when there are no active locations", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/stock-locations")) return { items: [] };
      if (path.startsWith("/v1/materials")) return { items: [] };
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderNewCount();
    expect(container.textContent).toContain("No active stock locations.");
    const link = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.getAttribute("href") === "/inventory/locations",
    );
    expect(link).toBeTruthy();
    const start = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Start count",
    ) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
  });
});

describe("cycle count list lifecycle states (MDA-202/MDA-203/MDA-205/MDA-223/MDA-242/IU-108)", () => {
  it("explains terms, hides adjustments before submit and shows filtered empty CTA", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/inventory/counts")) {
        return { items: [], next_cursor: null };
      }
      if (path.startsWith("/v1/stock-locations")) {
        return { items: [] };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await CycleCountsPage({
      searchParams: Promise.resolve({ status: "closed" }),
    })) as ReactElement;
    await act(async () => {
      root.render(element);
    });
    expect(container.textContent).toContain("How cycle counts work");
    expect(container.textContent).toContain("Variance adjustment");
    expect(container.textContent).toContain("Blind count");
    expect(container.textContent).toContain(
      "another inventory user must approve them",
    );
    expect(container.textContent).toContain(
      "No cycle counts match these filters",
    );
    expect(container.textContent).not.toContain("No cycle counts yet");
    const clear = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Clear filters",
    );
    expect(clear?.getAttribute("href")).toBe("/inventory/cycle-counts");
  });

  it("hides adjustment counts for draft/in-progress rows", async () => {
    await renderPage();
    const rows = Array.from(container.querySelectorAll("tbody tr"));
    const adjustments = rows.map(
      (row) => row.querySelectorAll("td")[4]?.textContent ?? "",
    );
    expect(adjustments[0]).toContain("Not submitted yet");
    expect(adjustments[0]).not.toContain("0 total");
    expect(adjustments[1]).toContain("Not submitted yet");
    expect(adjustments[2]).toContain("No adjustments");
  });

  it("forwards code and date filters to the API and rejects malformed locations", async () => {
    const element = (await CycleCountsPage({
      searchParams: Promise.resolve({
        q: "CNT-2026",
        date_from: "2026-12-01",
        date_to: "2026-12-31",
        location_id: "11111111-1111-1111-1111-111111111111",
      }),
    })) as ReactElement;
    await act(async () => {
      root.render(element);
    });
    const countsCall = mocks.apiGet.mock.calls
      .map((call) => String(call[0]))
      .find((path) => path.startsWith("/v1/inventory/counts"));
    expect(countsCall).toContain("q=CNT-2026");
    expect(countsCall).toContain("date_from=2026-12-01T00%3A00%3A00.000Z");
    expect(countsCall).toContain("date_to=2026-12-31T23%3A59%3A59.999Z");
    expect(countsCall).toContain(
      "location_id=11111111-1111-1111-1111-111111111111",
    );

    mocks.apiGet.mockClear();
    const bad = (await CycleCountsPage({
      searchParams: Promise.resolve({ location_id: "not-a-uuid" }),
    })) as ReactElement;
    await act(async () => {
      root.render(bad);
    });
    expect(container.textContent).toContain("valid location ID");
    expect(
      mocks.apiGet.mock.calls.some((call) =>
        String(call[0]).startsWith("/v1/inventory/counts"),
      ),
    ).toBe(false);
  });

  it("warns when location filter options fail without hiding counts", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/inventory/counts")) {
        return { items, next_cursor: null };
      }
      if (path.startsWith("/v1/stock-locations")) {
        throw new Error("Locations unavailable.");
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.textContent).toContain("Locations unavailable.");
    expect(container.textContent).toContain("Retry");
    expect(container.querySelectorAll("tbody tr")).toHaveLength(4);
  });
});


describe("blind-count role policy UI (MDA-250)", () => {
  function mockSetupApi() {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/stock-locations")) {
        return { items: [locationRow()] };
      }
      if (path.startsWith("/v1/materials")) {
        return { items: [materialRow(1)] };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
  }

  it("locks blind count on for non-admin roles and includes a hidden on value", async () => {
    mockSetupApi();
    await renderNewCount();
    const blind = container.querySelector("#count-blind") as HTMLInputElement;
    expect(blind.disabled).toBe(true);
    expect(blind.checked).toBe(true);
    const hidden = container.querySelector(
      'input[type="hidden"][name="blind_count"]',
    ) as HTMLInputElement;
    expect(hidden).not.toBeNull();
    expect(hidden.value).toBe("on");
    expect(container.textContent).toContain(
      "Blind count is required for your role. Only a system administrator can turn off blind count.",
    );
  });

  it("lets a system admin uncheck blind count", async () => {
    mocks.authRoles = ["system_admin"];
    mockSetupApi();
    await renderNewCount();
    const blind = container.querySelector("#count-blind") as HTMLInputElement;
    expect(blind.disabled).toBe(false);
    expect(blind.checked).toBe(true);
    expect(
      container.querySelector(
        'input[type="hidden"][name="blind_count"]',
      ),
    ).toBeNull();
    expect(container.textContent).toContain(
      "only system administrators can turn blind count off",
    );
  });

  it("blocks a non-admin recount of a non-blind count with a policy reason", async () => {
    const previous = {
      id: "prev-open",
      code: "CNT-OPEN",
      status: "closed",
      location_id: "loc-1",
      location_code: "LOC-1",
      location_name: "Central store",
      scope: { type: "all", category: null, material_ids: [] },
      blind_count: false,
      lines: [],
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/stock-locations") return { items: [locationRow()] };
      if (path.startsWith("/v1/materials")) {
        return { items: [materialRow(1)] };
      }
      if (path === "/v1/inventory/counts/prev-open") return previous;
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await NewCycleCountPage({
      searchParams: Promise.resolve({ previous: "prev-open" }),
    })) as ReactElement;
    await act(async () => {
      root.render(element);
    });
    await flushAsync();
    expect(container.textContent).toContain(
      "Only a system administrator can run a recount of a non-blind count.",
    );
    const start = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Start recount",
    ) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
  });
});

// @vitest-environment jsdom
/**
 * G04 stock transfer wizard P1: complete server-searchable material picker,
 * inline validation without native bubbles, stable line-index error remapping,
 * scan/error state clearing, pending-aware confirm dialog, server field/
 * allowed_actions mapping, error summary and mixed-unit preview/summary.
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actionMocks = vi.hoisted(() => ({
  dispatchTransferAction: vi.fn(),
  searchTransferMaterialsAction: vi.fn(),
  loadTransferMaterialAvailabilityAction: vi.fn(),
}));

vi.mock("@/app/(app)/inventory/transfers/new/actions", () => actionMocks);

import type {
  Availability,
  MaterialMaster,
  StockLocation,
} from "@/domain/types";
import { TransferWizard } from "./TransferWizard";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

if (typeof HTMLDialogElement !== "undefined") {
  HTMLDialogElement.prototype.showModal = function showModal(
    this: HTMLDialogElement,
  ) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
}

const locations = [
  {
    id: "loc-src",
    code: "LOC-SRC",
    name: "Central store",
    kind: "stores",
    active: true,
    user_id: null,
    warehouse_location_id: null,
  },
  {
    id: "loc-dst",
    code: "LOC-DST",
    name: "Van 1",
    kind: "van",
    active: true,
    user_id: "user-1",
    user_name: "Asha Rao",
    warehouse_location_id: "loc-src",
    warehouse_location_code: "LOC-SRC",
    warehouse_location_name: "Central store",
  },
] as StockLocation[];

function material(
  id: string,
  code: string,
  name: string,
  unit: string,
  extra: Partial<MaterialMaster> = {},
): MaterialMaster {
  return {
    id,
    code,
    name,
    unit,
    description: null,
    active: true,
    default_stock_location: "LOC-SRC",
    default_location_id: "loc-src",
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
    ...extra,
  };
}

const matA = material("mat-a", "FIL-01", "CT Filter", "pcs");
const matB = material("mat-b", "BOX-02", "Kit box", "box");
const matZ = material("mat-z", "PART-Z-200", "Remote Sensor", "pcs", {
  part_number: "PN-999",
  barcode: "8901234567890",
});
// Server catalogue includes materials far beyond any initial page.
const serverMaterials = [
  ...Array.from({ length: 200 }, (_, index) =>
    material(
      `hidden-${index}`,
      `HID-${String(index).padStart(3, "0")}`,
      `Archived picker item ${index}`,
      "pcs",
    ),
  ),
  matA,
  matB,
  matZ,
];

function availabilityRow(
  materialId: string,
  locationId: string,
  locationCode: string,
  unit: string,
  values: {
    onHand: number;
    available: number;
    newQuantity: number;
    usedCollected?: number;
  },
): Availability {
  return {
    material_id: materialId,
    material_code: materialId,
    material_name: materialId,
    part_number: null,
    category: null,
    unit,
    location_id: locationId,
    location_code: locationCode,
    location_name: locationCode,
    location_kind: null,
    location_active: true,
    on_hand: values.onHand,
    proposed: 0,
    held: 0,
    available: values.available,
    new_quantity: values.newQuantity,
    used_collected_quantity: values.usedCollected ?? 0,
    last_activity_at: null,
    effective_minimum: null,
    stock_status: "in_stock" as Availability["stock_status"],
  } as Availability;
}

const availabilityByMaterial: Record<string, Availability[]> = {
  "mat-a": [
    availabilityRow("mat-a", "loc-src", "LOC-SRC", "pcs", {
      onHand: 52,
      available: 52,
      newQuantity: 50,
      usedCollected: 2,
    }),
    availabilityRow("mat-a", "loc-dst", "LOC-DST", "pcs", {
      onHand: 3,
      available: 3,
      newQuantity: 3,
    }),
  ],
  "mat-b": [
    availabilityRow("mat-b", "loc-src", "LOC-SRC", "box", {
      onHand: 4,
      available: 4,
      newQuantity: 4,
    }),
    availabilityRow("mat-b", "loc-dst", "LOC-DST", "box", {
      onHand: 1,
      available: 1,
      newQuantity: 1,
    }),
  ],
  "mat-z": [
    availabilityRow("mat-z", "loc-src", "LOC-SRC", "pcs", {
      onHand: 10,
      available: 10,
      newQuantity: 10,
    }),
    availabilityRow("mat-z", "loc-dst", "LOC-DST", "pcs", {
      onHand: 0,
      available: 0,
      newQuantity: 0,
    }),
  ],
};

let container: HTMLDivElement;
let root: Root;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  actionMocks.dispatchTransferAction.mockReset();
  actionMocks.searchTransferMaterialsAction.mockReset();
  actionMocks.loadTransferMaterialAvailabilityAction.mockReset();
  actionMocks.dispatchTransferAction.mockResolvedValue({
    error: null,
    code: null,
    errors: {},
    allowedActions: [],
  });
  actionMocks.searchTransferMaterialsAction.mockImplementation(
    async (rawQuery: string) => {
      const query = rawQuery.trim().toLowerCase();
      const items = serverMaterials.filter(
        (item) =>
          item.code.toLowerCase().includes(query) ||
          item.name.toLowerCase().includes(query) ||
          (item.part_number ?? "").toLowerCase().includes(query) ||
          (item.barcode ?? "").toLowerCase().includes(query),
      );
      return { items, error: null, code: null };
    },
  );
  actionMocks.loadTransferMaterialAvailabilityAction.mockImplementation(
    async (materialId: string) => ({
      items: availabilityByMaterial[materialId] ?? [],
      error: null,
      code: null,
    }),
  );
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function render(locationList: StockLocation[] = locations) {
  await act(async () => {
    root.render(
      createElement(TransferWizard, {
        locations: locationList,
        previewAsOf: "24 Dec 2026, 11:00",
      }),
    );
  });
}

function element<T extends Element>(selector: string): T {
  const found = container.querySelector(selector) as T | null;
  if (!found) throw new Error(`missing ${selector}`);
  return found;
}

function buttonByText(label: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll("button")).find(
    (button) => button.textContent?.trim() === label,
  );
  if (!found) throw new Error(`missing button ${label}`);
  return found as HTMLButtonElement;
}

function maybeButtonByText(label: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll("button")).find(
    (button) => button.textContent?.trim() === label,
  ) as HTMLButtonElement | undefined;
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function choose(selector: string, value: string) {
  const select = element<HTMLSelectElement>(selector);
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(select, value);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function type(selector: string, value: string) {
  const input = element<HTMLInputElement | HTMLTextAreaElement>(selector);
  const prototype =
    input.tagName === "TEXTAREA"
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  await act(async () => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function pressEnter(selector: string) {
  const input = element<HTMLInputElement>(selector);
  await act(async () => {
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
  });
  await flush();
}

async function click(label: string) {
  await act(async () => {
    buttonByText(label).click();
  });
  await flush();
}

async function clickNoFlush(label: string) {
  await act(async () => {
    buttonByText(label).click();
  });
}

async function setupLocations() {
  await choose("#transfer-source", "loc-src");
  await choose("#transfer-destination", "loc-dst");
}

async function addByScan(query: string) {
  await type("#transfer-material-search", query);
  await pressEnter("#transfer-material-search");
}

async function setupLocationsAndLine(query = "FIL-01") {
  await setupLocations();
  await addByScan(query);
}

describe("G04 transfer wizard preview and blocking", () => {
  it("shows a typed shortfall, disables dispatch, and re-enables when fixed", async () => {
    await render();
    await setupLocationsAndLine();
    await type("#transfer-line-0-qty", "100");

    expect(container.textContent).toContain(
      "Stock preview as of 24 Dec 2026, 11:00.",
    );
    expect(container.textContent).toContain(
      "Source LOC-SRC: new stock 50 pcs, total available 52 pcs.",
    );
    expect(container.textContent).toContain(
      "Only 52 pcs available at source for this material — Short by 48 pcs.",
    );
    expect(container.textContent).toContain(
      "Destination LOC-DST: on hand 3 pcs → after receipt 103 pcs; new stock 3 → 103 pcs.",
    );
    expect(buttonByText("Dispatch transfer").disabled).toBe(true);

    await type("#transfer-line-0-qty", "50");
    expect(container.textContent).not.toContain("Short by");
    expect(container.textContent).toContain(
      "After dispatch: 0 pcs new stock.",
    );
    expect(buttonByText("Dispatch transfer").disabled).toBe(false);
  });

  it("is condition-aware: a used line cannot borrow new stock", async () => {
    await render();
    await setupLocationsAndLine();
    await type("#transfer-line-0-qty", "30");
    await choose("#transfer-line-0-condition", "used");

    expect(container.textContent).toContain(
      "Source LOC-SRC: used stock 2 pcs, total available 52 pcs.",
    );
    expect(container.textContent).toContain(
      "Only 2 pcs available in used condition at LOC-SRC — Short by 28 pcs.",
    );
    expect(buttonByText("Dispatch transfer").disabled).toBe(true);

    await choose("#transfer-line-0-condition", "new");
    expect(container.textContent).toContain(
      "Source LOC-SRC: new stock 50 pcs, total available 52 pcs.",
    );
    expect(container.textContent).toContain(
      "After dispatch: 20 pcs new stock.",
    );
    expect(container.textContent).not.toContain("Short by");
    expect(buttonByText("Dispatch transfer").disabled).toBe(false);
  });

  it("still renders the preview when both availability rows are missing", async () => {
    actionMocks.loadTransferMaterialAvailabilityAction.mockResolvedValueOnce({
      items: [],
      error: null,
      code: null,
    });
    await render();
    await setupLocationsAndLine();
    expect(container.textContent).toContain(
      "Source LOC-SRC: no stock record — on hand 0 pcs, new stock 0 pcs, total available 0 pcs.",
    );
    expect(container.textContent).toContain(
      "Destination LOC-DST: no stock record — on hand 0 pcs → after receipt 1 pcs; new stock 0 → 1 pcs.",
    );
    expect(container.textContent).toContain(
      "Only 0 pcs available at source for this material — Short by 1 pcs.",
    );
    expect(buttonByText("Dispatch transfer").disabled).toBe(true);
  });

  it("summarises each line and totals per unit in the dispatch summary", async () => {
    await render();
    await setupLocationsAndLine("FIL-01");
    await type("#transfer-line-0-qty", "2");
    await addByScan("BOX-02");

    const summary = container.textContent ?? "";
    expect(summary).toContain("FIL-01 · CT Filter · 2 pcs · new");
    expect(summary).toContain("BOX-02 · Kit box · 1 box · new");
    expect(summary).toContain("Totals by unit: 1 box · 2 pcs");
    expect(summary).toContain("Source LOC-SRC: new 50 → 48 pcs after dispatch");
    expect(summary).toContain(
      "destination LOC-DST: 3 → 5 pcs after receipt",
    );
    expect(buttonByText("Dispatch transfer").disabled).toBe(false);
  });
});

describe("G04 transfer material picker (MDA-191)", () => {
  it("finds and adds a material beyond the first 200 results through server search", async () => {
    await render();
    await setupLocations();
    await type("#transfer-material-search", "PN-999");
    await pressEnter("#transfer-material-search");

    expect(actionMocks.searchTransferMaterialsAction).toHaveBeenCalledWith(
      "PN-999",
    );
    expect(actionMocks.loadTransferMaterialAvailabilityAction).toHaveBeenCalledWith(
      "mat-z",
    );
    expect(container.textContent).toContain("PART-Z-200");
    expect(container.textContent).toContain("Source LOC-SRC: new stock 10 pcs");
    expect(buttonByText("Dispatch transfer").disabled).toBe(false);
  });

  it("shows search results for ambiguous queries and adds only after choosing one", async () => {
    await render();
    await setupLocations();
    await type("#transfer-material-search", "FIL");
    await click("Search materials");
    expect(actionMocks.searchTransferMaterialsAction).toHaveBeenCalledWith(
      "FIL",
    );
    expect(actionMocks.loadTransferMaterialAvailabilityAction).not.toHaveBeenCalled();
    const results = container.querySelectorAll('[aria-label="Material search results"] li');
    expect(results.length).toBeGreaterThanOrEqual(1);
    const resultButton = Array.from(
      container.querySelectorAll<HTMLButtonElement>(".transfer-material-result"),
    ).find((button) => button.textContent?.includes("FIL-01"));
    expect(resultButton).toBeTruthy();
    await act(async () => {
      resultButton?.click();
    });
    await flush();
    expect(container.textContent).toContain("FIL-01 · CT Filter");
    expect(actionMocks.loadTransferMaterialAvailabilityAction).toHaveBeenCalledWith(
      "mat-a",
    );
  });

  it("does not silently add the first material via an Add line button", async () => {
    await render();
    expect(maybeButtonByText("Add line")).toBeUndefined();
    expect(container.querySelector(".transfer-line-card")).toBeNull();
    expect(container.textContent).toContain(
      "No lines yet. Scan a barcode or search for a material",
    );
  });

  it("clears a failed-scan warning after a successful add and supports retry after availability failure", async () => {
    actionMocks.loadTransferMaterialAvailabilityAction
      .mockResolvedValueOnce({
        items: [],
        error: "Stock availability is temporarily unavailable.",
        code: "UNKNOWN",
      })
      .mockResolvedValueOnce({
        items: availabilityByMaterial["mat-a"],
        error: null,
        code: null,
      });
    await render();
    await setupLocations();
    await type("#transfer-material-search", "NO-SUCH");
    await pressEnter("#transfer-material-search");
    expect(container.textContent).toContain('No active material matches "NO-SUCH"');
    expect(container.textContent).toContain("No lines yet");

    await addByScan("FIL-01");
    const textAfterAdd = container.textContent ?? "";
    expect(textAfterAdd).not.toContain('No active material matches "NO-SUCH"');
    expect(textAfterAdd).toContain(
      "Stock availability is temporarily unavailable.",
    );
    expect(buttonByText("Dispatch transfer").disabled).toBe(true);

    await click("Retry stock lookup");
    expect(container.textContent).toContain(
      "Source LOC-SRC: new stock 50 pcs, total available 52 pcs.",
    );
    expect(buttonByText("Dispatch transfer").disabled).toBe(false);
  });
});

describe("G04 transfer wizard validation, state and errors", () => {
  it("uses noValidate and renders inline validation without native attributes", async () => {
    await render();
    const form = element<HTMLFormElement>("form.transfer-wizard-form");
    expect(form.noValidate).toBe(true);
    expect(element<HTMLSelectElement>("#transfer-source").required).toBe(false);
    expect(element<HTMLSelectElement>("#transfer-destination").required).toBe(false);
    expect(
      element<HTMLTextAreaElement>("#transfer-reason").hasAttribute("minlength"),
    ).toBe(false);

    await click("Dispatch transfer");
    const summary = element<HTMLElement>(".transfer-error-summary");
    expect(summary.textContent).toContain("Choose an active source location.");
    expect(summary.textContent).toContain(
      "Choose an active destination location.",
    );
    expect(summary.textContent).toContain(
      "Reason must be at least 10 characters.",
    );
    expect(container.querySelector("dialog.confirm-dialog")?.hasAttribute("open")).toBe(
      false,
    );
  });

  it("remaps line-indexed errors when a line is removed and keeps the remaining error attached", async () => {
    await render();
    await setupLocations();
    await addByScan("FIL-01");
    await addByScan("BOX-02");
    await type("#transfer-line-0-qty", "0");
    await type("#transfer-line-1-qty", "abc");
    await click("Dispatch transfer");
    const summaryText = () =>
      container.querySelector(".transfer-error-summary")?.textContent ?? "";
    expect(summaryText()).toContain("Line 1 quantity");
    expect(summaryText()).toContain("Line 2 quantity");
    expect(summaryText()).toContain("greater than 0");
    expect(summaryText()).toContain("valid quantity");

    const removeButtons = Array.from(
      container.querySelectorAll<HTMLButtonElement>("button"),
    ).filter((button) => button.textContent?.trim() === "Remove line");
    await act(async () => {
      removeButtons[0]?.click();
    });
    expect(summaryText()).not.toContain("Line 2 quantity");
    expect(summaryText()).toContain("Line 1 quantity");
    expect(summaryText()).toContain("valid quantity");
    expect(container.querySelector("#transfer-line-0-qty-error")?.textContent).toContain(
      "valid quantity",
    );
  });

  it("focuses the field for a clicked error summary item", async () => {
    await render();
    await click("Dispatch transfer");
    const summaryButton = Array.from(
      container.querySelectorAll<HTMLButtonElement>(".transfer-error-summary button"),
    ).find((button) => button.textContent?.includes("Source location"));
    await act(async () => {
      summaryButton?.click();
    });
    expect(document.activeElement).toBe(
      container.querySelector("#transfer-source"),
    );
  });

  it("keeps the confirm dialog open and disables controls while pending, double click sends one request and idempotency key is stable", async () => {
    const first = deferred<{
      error: string;
      code: string;
      errors: Record<string, string>;
      allowedActions: string[];
    }>();
    actionMocks.dispatchTransferAction.mockImplementationOnce(
      () => first.promise,
    );
    await render();
    await setupLocationsAndLine();
    await type("#transfer-reason", "Replenish van stock for the week");
    await clickNoFlush("Dispatch transfer");
    const dialog = element<HTMLDialogElement>("dialog.confirm-dialog");
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.textContent).toContain(
      "LOC-SRC: new 50 → 49 pcs after dispatch",
    );
    expect(dialog.textContent).toContain("LOC-DST: 3 → 4 pcs after receipt");
    const confirm = buttonByText("Confirm dispatch");
    expect(confirm.disabled).toBe(false);

    await act(async () => {
      confirm.click();
      confirm.click();
    });
    expect(actionMocks.dispatchTransferAction).toHaveBeenCalledTimes(1);
    expect(dialog.hasAttribute("open")).toBe(true);
    const pendingConfirm = buttonByText("Dispatching…");
    expect(pendingConfirm.disabled).toBe(true);
    expect(buttonByText("Cancel").disabled).toBe(true);
    const firstData = actionMocks.dispatchTransferAction.mock.calls[0][1] as FormData;
    expect(firstData.get("sourceId")).toBe("loc-src");
    expect(firstData.get("destinationId")).toBe("loc-dst");
    expect(firstData.get("reason")).toBe("Replenish van stock for the week");
    const firstKey = firstData.get("idempotencyKey");
    expect(typeof firstKey).toBe("string");
    expect(JSON.parse(String(firstData.get("linesJson")))).toEqual([
      {
        materialId: "mat-a",
        quantity: "1",
        condition: "new",
        serials: "",
        materialSerialised: false,
      },
    ]);

    await act(async () => {
      first.resolve({
        error: "Only 1 pcs of FIL-01 is available at LOC-SRC.",
        code: "TRANSFER_SOURCE_INSUFFICIENT",
        errors: {},
        allowedActions: [],
      });
    });
    await flush();
    expect(dialog.hasAttribute("open")).toBe(false);
    expect(container.textContent).toContain(
      "Only 1 pcs of FIL-01 is available at LOC-SRC.",
    );

    // Retrying reuses the same idempotency key.
    actionMocks.dispatchTransferAction.mockResolvedValueOnce({
      error: null,
      code: null,
      errors: {},
      allowedActions: [],
    });
    await clickNoFlush("Dispatch transfer");
    await act(async () => {
      buttonByText("Confirm dispatch").click();
    });
    const retryData = actionMocks.dispatchTransferAction.mock.calls[1][1] as FormData;
    expect(retryData.get("idempotencyKey")).toBe(firstKey);
  });

  it("maps server field errors and allowed_actions to inline errors, resolution links and clears them on edit", async () => {
    actionMocks.dispatchTransferAction.mockResolvedValueOnce({
      error: "Only 0 pcs of FIL-01 is available at LOC-SRC.",
      code: "TRANSFER_SOURCE_INSUFFICIENT",
      errors: {
        "lines.0.quantity": "Enter a different quantity.",
        reason: "Server checked reason.",
      },
      allowedActions: [
        "reduce_quantity",
        "record_opening_stock",
        "adjust_stock",
        "activate_location",
      ],
    });
    await render();
    await setupLocationsAndLine();
    await type("#transfer-reason", "Replenish van stock for the week");
    await clickNoFlush("Dispatch transfer");
    await act(async () => {
      buttonByText("Confirm dispatch").click();
    });
    await flush();

    const summary = element<HTMLElement>(".transfer-error-summary");
    expect(summary.textContent).toContain("Enter a different quantity.");
    expect(summary.textContent).toContain("Server checked reason.");
    expect(container.textContent).toContain(
      "Only 0 pcs of FIL-01 is available at LOC-SRC.",
    );
    const fixes = element<HTMLElement>('[aria-label="Suggested fixes"]');
    const reduce = Array.from(fixes.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Reduce the transfer quantity",
    );
    expect(reduce).toBeTruthy();
    expect(
      fixes.querySelector(
        'a[href="/inventory/new?kind=opening&material_id=mat-a&location_id=loc-src"]',
      )?.textContent,
    ).toContain("Record opening stock");
    expect(
      fixes.querySelector(
        'a[href="/inventory/new?kind=adjustment_increase&material_id=mat-a&location_id=loc-src"]',
      )?.textContent,
    ).toContain("Propose a stock adjustment");
    expect(
      fixes.querySelector('a[href="/inventory/locations"]')?.textContent,
    ).toContain("Manage / activate stock locations");

    await act(async () => {
      reduce?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(document.activeElement).toBe(
      container.querySelector("#transfer-line-0-qty"),
    );

    await type("#transfer-line-0-qty", "2");
    expect(container.querySelector(".transfer-error-summary")).toBeNull();
    expect(container.textContent).not.toContain(
      "Only 0 pcs of FIL-01 is available at LOC-SRC.",
    );
    expect(container.querySelector('[aria-label="Suggested fixes"]')).toBeNull();
  });
});

describe("G04 transfer wizard focus order and numeric scan (IU-014)", () => {
  it("focuses the Source location first and keeps Source -> Destination -> material search in DOM order, with the new searchable pickers in between", async () => {
    await render();
    const source = element<HTMLSelectElement>("#transfer-source");
    const sourceSearch = element<HTMLInputElement>("#transfer-source-search");
    const destination = element<HTMLSelectElement>("#transfer-destination");
    const destinationSearch = element<HTMLInputElement>(
      "#transfer-destination-search",
    );
    const search = element<HTMLInputElement>("#transfer-material-search");

    expect(document.activeElement).toBe(source);
    expect(source.hasAttribute("autofocus")).toBe(false);
    expect(search.hasAttribute("autofocus")).toBe(false);
    expect(
      source.compareDocumentPosition(sourceSearch) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      sourceSearch.compareDocumentPosition(destination) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      destination.compareDocumentPosition(destinationSearch) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      destinationSearch.compareDocumentPosition(search) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const focusable = Array.from(
      container.querySelectorAll<HTMLElement>(
        "select, input, textarea, button",
      ),
    ).filter((item) => !(item as HTMLButtonElement).disabled);
    expect(focusable[0]).toBe(source);
    expect(focusable[1]).toBe(sourceSearch);
    expect(focusable[2]).toBe(destination);
    expect(focusable[3]).toBe(destinationSearch);
    expect(focusable[4]).toBe(search);
  });

  it("resolves numeric query 104 by exact barcode/part number beyond 200 results instead of the first array item", async () => {
    const sample = material("mat-104", "SAMPLE-104", "Opening sample", "pcs", {
      barcode: "104",
      part_number: "104",
    });
    actionMocks.searchTransferMaterialsAction.mockImplementationOnce(
      async () => ({
        items: [
          ...Array.from({ length: 200 }, (_, index) =>
            material(
              `other-${index}`,
              `OTH-${String(index).padStart(3, "0")}`,
              `Other picker item ${index}`,
              "pcs",
            ),
          ),
          sample,
        ],
        error: null,
        code: null,
      }),
    );
    actionMocks.loadTransferMaterialAvailabilityAction.mockResolvedValueOnce({
      items: [
        availabilityRow("mat-104", "loc-src", "LOC-SRC", "pcs", {
          onHand: 5,
          available: 5,
          newQuantity: 5,
        }),
      ],
      error: null,
      code: null,
    });

    await render();
    await setupLocations();
    await type("#transfer-material-search", "104");
    await pressEnter("#transfer-material-search");

    expect(actionMocks.searchTransferMaterialsAction).toHaveBeenCalledWith(
      "104",
    );
    expect(actionMocks.loadTransferMaterialAvailabilityAction).toHaveBeenCalledWith(
      "mat-104",
    );
    expect(container.textContent).toContain("SAMPLE-104 · Opening sample");
    expect(container.textContent).toContain(
      "Source LOC-SRC: new stock 5 pcs",
    );
  });
});

describe("G04 transfer wizard validation accessibility (IU-016)", () => {
  it("associates local inline errors with source, destination, reason and line quantity controls", async () => {
    await render();
    const form = element<HTMLFormElement>("form.transfer-wizard-form");
    expect(form.noValidate).toBe(true);
    for (const selector of [
      "#transfer-source",
      "#transfer-destination",
      "#transfer-reason",
    ]) {
      const control = element<HTMLElement>(selector);
      expect(control.hasAttribute("required")).toBe(false);
      expect(control.hasAttribute("minlength")).toBe(false);
    }

    await click("Dispatch transfer");
    const source = element<HTMLSelectElement>("#transfer-source");
    const destination = element<HTMLSelectElement>("#transfer-destination");
    const reason = element<HTMLTextAreaElement>("#transfer-reason");
    expect(source.getAttribute("aria-invalid")).toBe("true");
    expect(source.getAttribute("aria-describedby")).toBe(
      "transfer-source-error",
    );
    expect(element("#transfer-source-error").textContent).toContain(
      "Choose an active source location.",
    );
    expect(destination.getAttribute("aria-invalid")).toBe("true");
    expect(destination.getAttribute("aria-describedby")).toBe(
      "transfer-destination-error",
    );
    expect(reason.getAttribute("aria-invalid")).toBe("true");
    expect(reason.getAttribute("aria-describedby")).toBe(
      "transfer-reason-hint transfer-reason-error",
    );
    expect(element("#transfer-reason-hint").textContent).toContain(
      "Internal stock transfer — no customer approval or release is needed.",
    );
    expect(element("#transfer-reason-error").textContent).toContain(
      "Reason must be at least 10 characters.",
    );
    expect(
      element("#transfer-material-search").getAttribute("aria-describedby"),
    ).toBe("transfer-material-search-hint");
    expect(element("#transfer-material-search-hint").textContent).toContain(
      "Any active material can be found through server search.",
    );
    expect(
      element(".transfer-error-summary").textContent,
    ).toContain("Reason must be at least 10 characters.");

    await setupLocations();
    await addByScan("FIL-01");
    await type("#transfer-line-0-qty", "0");
    await type("#transfer-reason", "Replenish van stock for the week");
    await click("Dispatch transfer");
    const qty = element<HTMLInputElement>("#transfer-line-0-qty");
    expect(qty.getAttribute("aria-invalid")).toBe("true");
    expect(qty.getAttribute("aria-describedby")).toBe(
      "transfer-line-0-qty-error",
    );
    expect(element("#transfer-line-0-qty-error").textContent).toContain(
      "greater than 0",
    );
  });

  it("renders server-returned field errors inline beside their controls with aria associations and a summary", async () => {
    actionMocks.dispatchTransferAction.mockResolvedValueOnce({
      error: "Check the highlighted fields.",
      code: "VALIDATION_FAILED",
      errors: {
        "lines.0.quantity": "Reduce this line to 1 pcs.",
        reason: "Add more detail to the reason.",
      },
      allowedActions: [],
    });
    await render();
    await setupLocationsAndLine();
    await type("#transfer-reason", "Replenish van stock for the week");
    await clickNoFlush("Dispatch transfer");
    await act(async () => {
      buttonByText("Confirm dispatch").click();
    });
    await flush();

    const qty = element<HTMLInputElement>("#transfer-line-0-qty");
    expect(qty.getAttribute("aria-invalid")).toBe("true");
    expect(qty.getAttribute("aria-describedby")).toBe(
      "transfer-line-0-qty-error",
    );
    expect(element("#transfer-line-0-qty-error").textContent).toContain(
      "Reduce this line to 1 pcs.",
    );
    const reason = element<HTMLTextAreaElement>("#transfer-reason");
    expect(reason.getAttribute("aria-invalid")).toBe("true");
    expect(reason.getAttribute("aria-describedby")).toBe(
      "transfer-reason-hint transfer-reason-error",
    );
    expect(element("#transfer-reason-error").textContent).toContain(
      "Add more detail to the reason.",
    );
    const summary = element<HTMLElement>(".transfer-error-summary");
    expect(summary.textContent).toContain("Reduce this line to 1 pcs.");
    expect(summary.textContent).toContain("Add more detail to the reason.");
  });

  it("gives Remove line unique accessible names and exposes the per-line preview as a polite live region", async () => {
    await render();
    await setupLocations();
    await addByScan("FIL-01");
    await addByScan("BOX-02");

    const removeButtons = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        ".transfer-line-grid .transfer-remove-line",
      ),
    );
    expect(removeButtons.map((button) => button.textContent?.trim())).toEqual([
      "Remove line",
      "Remove line",
    ]);
    expect(removeButtons.map((button) => button.getAttribute("aria-label"))).toEqual(
      ["Remove line 1: FIL-01", "Remove line 2: BOX-02"],
    );

    const preview = container.querySelector(
      ".transfer-line-preview .field-hint[aria-live='polite']",
    );
    expect(preview).not.toBeNull();
    expect(preview?.getAttribute("aria-atomic")).toBe("true");
    expect(preview?.textContent).toContain("Source LOC-SRC: new stock 50 pcs");
    expect(preview?.textContent).toContain(
      "Destination LOC-DST: on hand 3 pcs → after receipt 4 pcs",
    );
  });

  it("shows the three transfer steps, required markers and irreversibility guidance in summary and confirm dialog", async () => {
    await render();
    await setupLocationsAndLine();
    const steps = Array.from(
      container.querySelectorAll(".transfer-steps li"),
    ).map((item) => item.textContent?.trim());
    expect(steps).toEqual([
      "1. Source & destination",
      "2. Transfer lines",
      "3. Reason & dispatch",
    ]);
    expect(container.textContent).toContain("Source location (required)");
    expect(container.textContent).toContain("Destination location (required)");
    expect(container.textContent).toContain("Quantity (required)");
    expect(container.textContent).toContain("Condition (required)");
    expect(container.textContent).toContain("Internal stock transfer — no customer approval or release is needed.");
    expect(container.textContent).toContain("cannot be undone");
    expect(container.textContent).toContain(
      "cancelled before receipt (a cancellation reason is required)",
    );

    await type("#transfer-reason", "Replenish van stock for the week");
    await click("Dispatch transfer");
    const dialog = container.querySelector("dialog.confirm-dialog");
    expect(dialog?.getAttribute("open")).toBe("");
    expect(dialog?.textContent).toContain("cannot be undone");
    expect(dialog?.textContent).toContain("cancelled before receipt");
  });

  it("filters source and destination location pickers by code, name, kind, owner and warehouse while keeping the selection", async () => {
    const extra = {
      id: "loc-wh",
      code: "LOC-WH",
      name: "Main warehouse",
      kind: "warehouse",
      active: true,
      user_id: "user-2",
      user_name: "Ravi Kumar",
      warehouse_location_id: null,
    } as StockLocation;
    await render([...locations, extra]);

    const sourceSearch = element<HTMLInputElement>("#transfer-source-search");
    const destinationSearch = element<HTMLInputElement>(
      "#transfer-destination-search",
    );
    expect(sourceSearch.getAttribute("aria-controls")).toBe("transfer-source");
    expect(destinationSearch.getAttribute("aria-controls")).toBe(
      "transfer-destination",
    );

    const optionTexts = (selector: string) =>
      Array.from(
        container.querySelectorAll<HTMLOptionElement>(`${selector} option`),
      ).map((option) => option.textContent ?? "");

    // Both pickers show owner and warehouse names in option labels.
    expect(optionTexts("#transfer-source").join(" ")).toContain(
      "engineer Asha Rao",
    );
    expect(optionTexts("#transfer-source").join(" ")).toContain(
      "warehouse Central store",
    );
    expect(optionTexts("#transfer-destination").join(" ")).toContain(
      "warehouse Central store",
    );

    // Kind search filters the source picker without changing destination options.
    await type("#transfer-source-search", "van");
    expect(optionTexts("#transfer-source")).toEqual([
      "Choose active source",
      expect.stringContaining("LOC-DST"),
    ]);
    expect(
      container.querySelector("#transfer-source-search-status")?.textContent,
    ).toContain("Showing 1 of 3 source locations");
    expect(container.querySelectorAll("#transfer-destination option")).toHaveLength(
      4,
    );

    // Owner search matches the linked engineer label and exposes the owner name.
    await type("#transfer-source-search", "ravi");
    expect(optionTexts("#transfer-source")).toEqual([
      "Choose active source",
      expect.stringContaining("LOC-WH"),
    ]);
    expect(optionTexts("#transfer-source").join(" ")).toContain(
      "engineer Ravi Kumar",
    );
    expect(
      container.querySelector("#transfer-source-search-status")?.textContent,
    ).toContain("Showing 1 of 3 source locations");

    // Warehouse/owner/kind/name terms all match and searches are independent.
    await type("#transfer-destination-search", "central store");
    expect(optionTexts("#transfer-destination")).toHaveLength(3);
    expect(optionTexts("#transfer-destination").join(" ")).toContain(
      "warehouse Central store",
    );
    await type("#transfer-destination-search", "asha");
    expect(optionTexts("#transfer-destination")).toEqual([
      "Choose active destination",
      expect.stringContaining("LOC-DST"),
    ]);
    await type("#transfer-destination-search", "LOC-WH");
    expect(optionTexts("#transfer-destination")).toHaveLength(2);
    expect(optionTexts("#transfer-destination").join(" ")).toContain(
      "Main warehouse",
    );

    // Selected location stays available when a later search excludes it.
    await type("#transfer-destination-search", "");
    await choose("#transfer-destination", "loc-dst");
    await type("#transfer-destination-search", "no-such-location");
    const destinationSelect =
      container.querySelector<HTMLSelectElement>("#transfer-destination");
    expect(destinationSelect?.value).toBe("loc-dst");
    expect(optionTexts("#transfer-destination")).toHaveLength(2);
    expect(
      container.querySelector("#transfer-destination-search-status")
        ?.textContent,
    ).toContain("No locations match");
    await type("#transfer-destination-search", "");
    expect(
      container.querySelector("#transfer-destination-search-status")
        ?.textContent,
    ).toContain("Showing all 3 destination locations");
  });

  it("renders the sticky tablet action container inside the wizard form", async () => {
    await render();
    const actions = container.querySelector(
      "form.transfer-wizard-form .transfer-wizard-actions",
    );
    expect(actions).not.toBeNull();
    const cssPath = [
      resolve(process.cwd(), "app", "globals.css"),
      resolve(process.cwd(), "dashboard", "app", "globals.css"),
    ].find((candidate) => existsSync(candidate));
    if (!cssPath) throw new Error("globals.css not found from the test cwd");
    const css = readFileSync(cssPath, "utf8");
    expect(css).toMatch(
      /\.transfer-wizard-form \.transfer-wizard-actions\s*\{[^}]*position:\s*sticky/,
    );
  });
});

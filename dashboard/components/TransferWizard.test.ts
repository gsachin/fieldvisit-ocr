// @vitest-environment jsdom
/**
 * G04 stock transfer wizard: condition-aware selected-location preview,
 * typed shortfall and disabled dispatch (IU-015/IU-023/IU-035/IU-041/
 * MDA-192), missing-row 0 handling and per-unit dispatch summary (IU-028).
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actionMocks = vi.hoisted(() => ({
  dispatchTransferAction: vi.fn(),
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
    user_id: null,
    warehouse_location_id: "loc-src",
  },
] as StockLocation[];

function material(
  id: string,
  code: string,
  name: string,
  unit: string,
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
  };
}

const materials = [
  material("mat-a", "FIL-01", "CT Filter", "pcs"),
  material("mat-b", "BOX-02", "Kit box", "box"),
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

const availability = [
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
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  actionMocks.dispatchTransferAction.mockReset();
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function render(
  availabilityRows: Availability[] = availability,
) {
  await act(async () => {
    root.render(
      createElement(TransferWizard, {
        locations,
        materials,
        availability: availabilityRows,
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

async function choose(selector: string, value: string) {
  const select = element<HTMLSelectElement>(selector);
  await act(async () => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function type(selector: string, value: string) {
  const input = element<HTMLInputElement>(selector);
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function click(label: string) {
  await act(async () => {
    buttonByText(label).click();
  });
}

async function setupLocationsAndLine() {
  await choose("#transfer-source", "loc-src");
  await choose("#transfer-destination", "loc-dst");
  await click("Add line");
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
    await render([]);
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
    await setupLocationsAndLine();
    await type("#transfer-line-0-qty", "2");
    const scan = element<HTMLInputElement>(
      'input[aria-label="Scan barcode or material code to add a transfer line"]',
    );
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      "value",
    )?.set;
    await act(async () => {
      setter?.call(scan, "BOX-02");
      scan.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      scan.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });

    const summary = container.textContent ?? "";
    expect(summary).toContain("FIL-01 · CT Filter · 2 pcs · new");
    expect(summary).toContain("BOX-02 · Kit box · 1 box · new");
    expect(summary).toContain("Totals by unit: 1 box · 2 pcs");
    expect(buttonByText("Dispatch transfer").disabled).toBe(false);
  });
});

// @vitest-environment jsdom
/**
 * G05 supplier receipt form: selected-location preview (IU-055/IU-059/
 * MDA-151/MDA-182), draft preservation on "Choose another material"
 * (MDA-152/MDA-183) and scanner/keyboard flow (MDA-153).
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actionMocks = vi.hoisted(() => ({
  createSupplierReceiptAction: vi.fn(),
}));

vi.mock("@/app/(app)/inventory/receipts/actions", () => actionMocks);

import type {
  Availability,
  MaterialMaster,
  StockLocation,
} from "@/domain/types";
import { INITIAL_SUPPLIER_RECEIPT_STATE } from "@/lib/supplier-receipts";
import { SupplierReceiptForm } from "./SupplierReceiptForm";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const material = {
  id: "mat-1",
  code: "FIL-01",
  name: "CT Filter",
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
} as MaterialMaster;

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
  {
    id: "loc-new",
    code: "LOC-NEW",
    name: "New van",
    kind: "van",
    active: true,
    user_id: null,
    warehouse_location_id: "loc-a",
  },
  {
    id: "loc-other",
    code: "LOC-OTHER",
    name: "Other store",
    kind: "stores",
    active: true,
    user_id: null,
    warehouse_location_id: null,
  },
] as StockLocation[];

function availabilityRow(
  locationId: string,
  locationCode: string,
  onHand: number,
  available: number,
): Availability {
  return {
    material_id: "mat-1",
    material_code: "FIL-01",
    material_name: "CT Filter",
    part_number: null,
    category: "Filters",
    unit: "pcs",
    location_id: locationId,
    location_code: locationCode,
    location_name: locationCode,
    location_kind: "stores",
    location_active: true,
    on_hand: onHand,
    proposed: 0,
    held: 0,
    available,
    new_quantity: onHand,
    used_collected_quantity: 0,
    last_activity_at: null,
    effective_minimum: null,
    stock_status: "in_stock" as Availability["stock_status"],
  } as Availability;
}

const availability = [
  availabilityRow("loc-a", "LOC-A", 10, 8),
  availabilityRow("loc-other", "LOC-OTHER", 99, 99),
];

function defaults(overrides: Record<string, string> = {}) {
  return {
    supplier: "",
    grn: "",
    invoice: "",
    invoiceDate: "",
    grnLineNo: "",
    locationId: "loc-a",
    ...overrides,
  };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  actionMocks.createSupplierReceiptAction.mockReset();
  actionMocks.createSupplierReceiptAction.mockResolvedValue(
    INITIAL_SUPPLIER_RECEIPT_STATE,
  );
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function render(props: {
  defaults?: ReturnType<typeof defaults>;
  canViewCost?: boolean;
  previewAsOf?: string;
} = {}) {
  await act(async () => {
    root.render(
      createElement(SupplierReceiptForm, {
        material,
        locations,
        availability,
        canViewCost: props.canViewCost ?? false,
        defaults: props.defaults ?? defaults(),
        previewAsOf: props.previewAsOf ?? "24 Dec 2026, 10:00",
      }),
    );
  });
}

function input(id: string): HTMLInputElement {
  const element = container.querySelector(`#${id}`) as HTMLInputElement | null;
  if (!element) throw new Error(`missing input ${id}`);
  return element;
}

function select(id: string): HTMLSelectElement {
  const element = container.querySelector(`#${id}`) as HTMLSelectElement | null;
  if (!element) throw new Error(`missing select ${id}`);
  return element;
}

async function type(element: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function choose(element: HTMLSelectElement, value: string) {
  await act(async () => {
    element.value = value;
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

describe("G05 supplier receipt preview", () => {
  it("shows the selected location's stock only and never another location's row", async () => {
    await render();
    expect(container.textContent).toContain("As of 24 Dec 2026, 10:00");
    expect(container.textContent).toContain(
      "LOC-A: on hand 10 pcs, available 8 pcs",
    );

    await choose(select("receipt-location"), "loc-new");
    expect(container.textContent).toContain(
      "LOC-NEW: on hand 0 pcs (no stock record at this location yet)",
    );
    expect(container.textContent).not.toContain("LOC-A: on hand 10");
    expect(container.textContent).not.toContain("LOC-OTHER: on hand 99");
    expect(container.textContent).toContain(
      "Enter a quantity to preview the projected on hand.",
    );

    await type(input("receipt-quantity"), "7");
    expect(container.textContent).toContain(
      "LOC-NEW: on hand 0 pcs (no stock record at this location yet) → projected on hand 7 pcs after this receipt",
    );
    expect(container.textContent).not.toContain("LOC-A: on hand");
    expect(container.textContent).not.toContain("99");
  });

  it("projects from the selected location's on hand when its row exists", async () => {
    await render();
    await type(input("receipt-quantity"), "5");
    expect(container.textContent).toContain(
      "LOC-A: on hand 10 pcs, available 8 pcs → projected on hand 15 pcs after this receipt",
    );
  });
});

describe("G05 supplier receipt draft preservation", () => {
  it("keeps typed supplier/GRN/invoice/date/line/location in Choose another material", async () => {
    await render();
    await type(input("receipt-supplier"), "MedSupply");
    await type(input("receipt-grn"), "GRN-7");
    await type(input("receipt-invoice"), "INV-2");
    await type(input("receipt-invoice-date"), "2026-12-01");
    await type(input("receipt-line-no"), "3");
    await choose(select("receipt-location"), "loc-new");

    const link = Array.from(container.querySelectorAll("a")).find((anchor) =>
      anchor.textContent?.includes("Choose another material"),
    );
    expect(link).toBeTruthy();
    const href = link?.getAttribute("href") ?? "";
    expect(href.startsWith("/inventory/receipts?")).toBe(true);
    const params = new URLSearchParams(href.split("?")[1]);
    expect(params.get("supplier")).toBe("MedSupply");
    expect(params.get("grn")).toBe("GRN-7");
    expect(params.get("invoice_reference")).toBe("INV-2");
    expect(params.get("invoice_date")).toBe("2026-12-01");
    expect(params.get("grn_line_no")).toBe("3");
    expect(params.get("location_id")).toBe("loc-new");
  });
});

describe("G05 supplier receipt keyboard/scanner flow", () => {
  it("does not autofocus Quantity and moves to the next field on Enter", async () => {
    await render();
    const quantity = input("receipt-quantity");
    expect(quantity.hasAttribute("autofocus")).toBe(false);
    const supplier = input("receipt-supplier");
    const grn = input("receipt-grn");
    await act(async () => {
      supplier.focus();
      supplier.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    expect(document.activeElement).toBe(grn);
    expect(container.textContent).toContain("Press Enter to move to the next field");
  });

  it("Ctrl+Enter submits Save & add another", async () => {
    await render();
    await type(input("receipt-quantity"), "5");
    await type(input("receipt-supplier"), "MedSupply");
    await type(input("receipt-grn"), "GRN-1");
    const supplier = input("receipt-supplier");
    await act(async () => {
      supplier.focus();
      supplier.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          ctrlKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    expect(actionMocks.createSupplierReceiptAction).toHaveBeenCalled();
    const call = actionMocks.createSupplierReceiptAction.mock.calls[0];
    const formData = call[1] as FormData;
    expect(formData.get("intent")).toBe("add_another");
    expect(formData.get("supplierName")).toBe("MedSupply");
  });
});

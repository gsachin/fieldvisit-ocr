// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/(app)/inventory/new/actions", () => ({
  createOpeningStockAction: vi.fn(async () => ({ kind: "opening", error: null, code: null, fieldErrors: {} })),
  createAdjustmentAction: vi.fn(async () => ({ kind: "adjustment_increase", error: null, code: null, fieldErrors: {} })),
}));

import { StockMovementForm } from "./StockMovementForm";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("StockMovementForm location warning", () => {
  it("shows an explicit warning for an unavailable requested location", async () => {
    await act(async () => {
      root.render(createElement(StockMovementForm, {
        material: {
          id: "mat-1", code: "MAT-1", name: "Filter", unit: "pcs", active: true,
          category: null, description: null, serialised: false, default_stock_location: null,
          default_location_id: null, chargeable: true, unit_price_minor: null,
          cost_price_minor: null, stock_value_minor: null, hsn_sac: null,
          gst_rate_bp: null, price_visible: true, cost_visible: true,
          minimum_level: null, part_number: null, barcode: null, has_image: false,
        },
        locations: [{
          id: "loc-active", code: "STORE-1", name: "Central Store", kind: "stores",
          active: true, user_id: null, warehouse_location_id: null,
        }],
        availabilityRows: [],
        asOf: "2026-12-01T10:00:00Z",
        canPostOpening: true,
        canViewCost: true,
        initialLocationId: "",
        initialKind: "opening",
        locationWarning: "The requested stock location is inactive or unavailable. Choose an active location below.",
      }));
    });

    expect(container.textContent).toContain("requested stock location is inactive or unavailable");
    expect(container.querySelector('[role="status"]')).not.toBeNull();
  });
});

describe("MDA-187 StockMovementForm correction prefill", () => {
  it("prefills adjustment decrease reason, quantity and serial", async () => {
    await act(async () => {
      root.render(createElement(StockMovementForm, {
        material: {
          id: "mat-1", code: "MAT-1", name: "Filter", unit: "pcs", active: true,
          category: null, description: null, serialised: true, default_stock_location: null,
          default_location_id: null, chargeable: false, unit_price_minor: null,
          cost_price_minor: null, stock_value_minor: null, hsn_sac: null,
          gst_rate_bp: null, price_visible: true, cost_visible: false,
          minimum_level: null, part_number: null, barcode: null, has_image: false,
        },
        locations: [{
          id: "loc-active", code: "STORE-1", name: "Central Store", kind: "stores",
          active: true, user_id: null, warehouse_location_id: null,
        }],
        availabilityRows: [],
        asOf: "2026-12-01T10:00:00Z",
        canPostOpening: true,
        canViewCost: false,
        initialLocationId: "loc-active",
        initialKind: "adjustment_decrease",
        initialQuantity: "5",
        initialReason: "Receipt correction — GRN GRN-1",
        initialPartSerial: "SER-9",
      }));
    });

    expect((container.querySelector("#stock-quantity") as HTMLInputElement).value).toBe("5");
    expect((container.querySelector("#stock-reason") as HTMLTextAreaElement).value).toBe(
      "Receipt correction — GRN GRN-1",
    );
    expect((container.querySelector("#stock-serial") as HTMLInputElement).value).toBe("SER-9");
    const checked = container.querySelector(
      'input[name="movementKindUi"]:checked',
    ) as HTMLInputElement | null;
    expect(checked?.value).toBe("adjustment_decrease");
    expect(container.textContent).toContain("Submit decrease for approval");
  });
});

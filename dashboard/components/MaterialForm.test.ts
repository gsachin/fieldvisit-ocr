// @vitest-environment jsdom
/**
 * G07 / MDA-144: MaterialForm preserves typed/edited values on server errors,
 * shows field errors inline beside the relevant input, focuses the first
 * invalid field and links duplicate conflicts to the existing material.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { MaterialMaster, StockLocation } from "@/domain/types";
import {
  EMPTY_MATERIAL_FORM_VALUES,
  materialFormValuesFromFormData,
  type MaterialFormState,
  type MaterialFormValues,
} from "@/lib/material-form";
import { MaterialForm } from "./MaterialForm";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const STORE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const MATERIAL_ID = "11111111-1111-4111-8111-111111111111";
const EXISTING_ID = "22222222-2222-4222-8222-222222222222";

const STORE: StockLocation = {
  id: STORE_ID,
  code: "STORE-1",
  name: "Central Store",
  kind: "stores",
  active: true,
  user_id: null,
  warehouse_location_id: null,
};
const LOCATIONS = [STORE];

const MATERIAL: MaterialMaster = {
  id: MATERIAL_ID,
  code: "MDA144-1",
  name: "Filter Kit",
  description: "Replacement kit",
  unit: "pcs",
  active: true,
  default_stock_location: "STORE-1",
  default_location_id: STORE_ID,
  category: "Parts",
  chargeable: true,
  unit_price_minor: 12500,
  cost_price_minor: 8000,
  stock_value_minor: null,
  hsn_sac: "8504",
  gst_rate_bp: 1800,
  price_visible: true,
  cost_visible: true,
  part_number: "PN-1",
  barcode: "BC-1",
  minimum_level: 3.5,
  serialised: true,
  has_image: false,
};

let container: HTMLDivElement;
let root: Root;
let action: ReturnType<typeof vi.fn>;

beforeEach(() => {
  action = vi.fn();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

function input(id: string): HTMLInputElement {
  const element = container.querySelector(`#${id}`);
  if (!element) throw new Error(`missing input ${id}`);
  return element as HTMLInputElement;
}

function select(id: string): HTMLSelectElement {
  const element = container.querySelector(`#${id}`);
  if (!element) throw new Error(`missing select ${id}`);
  return element as HTMLSelectElement;
}

async function typeInput(id: string, value: string) {
  const target = input(id);
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(target, value);
    target.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function typeTextarea(id: string, value: string) {
  const target = container.querySelector(`#${id}`) as HTMLTextAreaElement;
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(target, value);
    target.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function renderForm(props: {
  material?: MaterialMaster;
  locations?: StockLocation[];
  locationMinimums?: {
    location_id: string;
    location_code: string;
    location_name: string;
    location_kind: string;
    location_active: boolean;
    minimum_level: number | null;
  }[];
  canEditCommercial?: boolean;
  canViewCost?: boolean;
  mode?: "create" | "edit";
  unitLocked?: boolean;
  serialisedLocked?: boolean;
}) {
  await act(async () => {
    root.render(
      createElement(MaterialForm, {
        action: action as unknown as (
          state: MaterialFormState,
          formData: FormData,
        ) => Promise<MaterialFormState>,
        material: props.material,
        locations: props.locations ?? LOCATIONS,
        locationMinimums: props.locationMinimums ?? [],
        idPrefix: props.material ? "edit-material" : "new-material",
        canEditCommercial: props.canEditCommercial ?? false,
        canViewCost: props.canViewCost ?? false,
        mode: props.mode ?? (props.material ? "edit" : "create"),
        submitLabel: props.material ? "Save changes" : "Create material",
        unitLocked: props.unitLocked ?? false,
        serialisedLocked: props.serialisedLocked ?? false,
      }),
    );
  });
}

async function submitForm() {
  const form = container.querySelector("form");
  if (!form) throw new Error("missing form");
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("MaterialForm server-error preservation", () => {
  it("keeps typed values, shows inline errors and links the duplicate material", async () => {
    const typed: MaterialFormValues = {
      ...EMPTY_MATERIAL_FORM_VALUES,
      code: "MDA144-DUP",
      name: "Duplicate Part",
      unit: "pcs",
      category: "Parts",
      barcode: "BC-DUP",
      description: "Typed description",
      location_minimums: {},
    };
    action.mockResolvedValue({
      error: null,
      code: "BARCODE_DUPLICATE",
      fieldErrors: {
        barcode: "Another material (A-1) already uses this barcode.",
      },
      values: typed,
      conflict: {
        field: "barcode",
        materialId: EXISTING_ID,
        materialCode: "A-1",
      },
    });
    await renderForm({});
    await typeInput("new-material-code", "MDA144-DUP");
    await typeInput("new-material-name", "Duplicate Part");
    await typeInput("new-material-unit", "pcs");
    await typeInput("new-material-category", "Parts");
    await typeInput("new-material-barcode", "BC-DUP");
    await typeTextarea("new-material-description", "Typed description");

    await submitForm();
    await flush();

    expect(action).toHaveBeenCalledTimes(1);
    const formData = action.mock.calls[0]?.[1] as FormData;
    expect(formData.get("code")).toBe("MDA144-DUP");
    expect(formData.get("name")).toBe("Duplicate Part");
    expect(formData.get("unit")).toBe("pcs");
    expect(formData.get("category")).toBe("Parts");
    expect(formData.get("barcode")).toBe("BC-DUP");
    expect(formData.get("description")).toBe("Typed description");

    const barcode = input("new-material-barcode");
    expect(
      container.querySelector("#new-material-barcode-error")?.textContent,
    ).toBe("Another material (A-1) already uses this barcode.");
    expect(barcode.getAttribute("aria-invalid")).toBe("true");
    expect(barcode.getAttribute("aria-describedby")).toBe(
      "new-material-barcode-error",
    );
    expect(document.activeElement).toBe(barcode);
    expect(input("new-material-code").value).toBe("MDA144-DUP");
    expect(input("new-material-name").value).toBe("Duplicate Part");
    expect(input("new-material-unit").value).toBe("pcs");
    expect(input("new-material-category").value).toBe("Parts");
    expect(input("new-material-barcode").value).toBe("BC-DUP");
    expect(
      container.querySelector<HTMLTextAreaElement>(
        "#new-material-description",
      )?.value,
    ).toBe("Typed description");

    const conflictBanner = container.querySelector(".banner-error");
    expect(conflictBanner?.textContent).toContain(
      "Another material (A-1) already uses this barcode.",
    );
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      "Another material (A-1) already uses this barcode.",
    );
    const conflictLink = Array.from(
      conflictBanner?.querySelectorAll("a") ?? [],
    ).find((link) => link.textContent?.includes("View existing material"));
    expect(conflictLink?.getAttribute("href")).toBe(
      `/inventory/materials/${EXISTING_ID}`,
    );
    expect(conflictLink?.textContent).toContain("A-1");

    // Editing the highlighted field clears the stale server error inline.
    await typeInput("new-material-barcode", "BC-NEW-2");
    expect(container.querySelector("#new-material-barcode-error")).toBeNull();
    expect(input("new-material-barcode").getAttribute("aria-invalid")).toBe(
      "false",
    );
  });

  it("hydrates edit values and keeps edited values after a server error", async () => {
    action.mockImplementation(
      async (_state: MaterialFormState, formData: FormData) => ({
        error: null,
        code: "VALIDATION_FAILED",
        fieldErrors: { name: "Name was rejected by the server." },
        values: materialFormValuesFromFormData(formData, {
          includeCommercial: true,
          includeCost: true,
        }),
        conflict: null,
      }),
    );
    await renderForm({
      material: MATERIAL,
      canEditCommercial: true,
      canViewCost: true,
      locationMinimums: [
        {
          location_id: STORE_ID,
          location_code: "STORE-1",
          location_name: "Central Store",
          location_kind: "stores",
          location_active: true,
          minimum_level: 2,
        },
      ],
    });

    expect(input(`edit-material-name`).value).toBe("Filter Kit");
    expect(input(`edit-material-code`).value).toBe("MDA144-1");
    expect(input(`edit-material-code`).disabled).toBe(true);
    expect(input(`edit-material-sale_price`).value).toBe("125.00");
    expect(input(`edit-material-cost_price`).value).toBe("80.00");
    expect(input(`edit-material-gst_rate_percent`).value).toBe("18");
    expect(input(`edit-material-hsn_sac`).value).toBe("8504");
    expect(input(`edit-material-minimum`).value).toBe("3.5");
    expect(select(`edit-material-location`).value).toBe(STORE_ID);
    expect(input(`edit-material-chargeable`).checked).toBe(true);
    expect(input(`edit-material-serialised`).checked).toBe(true);
    expect(input(`edit-material-location-min-${STORE_ID}`).value).toBe("2");

    await typeInput(`edit-material-name`, "Edited Filter Kit");
    await typeInput(`edit-material-barcode`, "BC-EDITED");
    await submitForm();
    await flush();

    expect(action).toHaveBeenCalledTimes(1);
    const formData = action.mock.calls[0]?.[1] as FormData;
    expect(formData.get("materialId")).toBe(MATERIAL_ID);
    expect(formData.get("name")).toBe("Edited Filter Kit");
    expect(formData.get("barcode")).toBe("BC-EDITED");
    expect(formData.get("sale_price")).toBe("125.00");
    expect(formData.get(`location_min_${STORE_ID}`)).toBe("2");

    const nameInput = input(`edit-material-name`);
    expect(container.querySelector(`#edit-material-name-error`)?.textContent).toBe(
      "Name was rejected by the server.",
    );
    expect(nameInput.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(nameInput);
    expect(nameInput.value).toBe("Edited Filter Kit");
    expect(input(`edit-material-barcode`).value).toBe("BC-EDITED");
    expect(input(`edit-material-sale_price`).value).toBe("125.00");
    expect(input(`edit-material-location-min-${STORE_ID}`).value).toBe("2");
  });

  it("validates pricing locally before submitting and focuses the invalid price", async () => {
    await renderForm({ canEditCommercial: true, canViewCost: true });
    await typeInput("new-material-name", "Chargeable part");
    await typeInput("new-material-unit", "pcs");
    await act(async () => {
      input("new-material-chargeable").click();
    });
    await submitForm();

    expect(action).not.toHaveBeenCalled();
    const sale = input("new-material-sale_price");
    expect(
      container.querySelector("#new-material-sale_price-error")?.textContent,
    ).toBe("Enter a sale price above ₹0 or untick Chargeable part.");
    expect(sale.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(sale);
    expect(input("new-material-name").value).toBe("Chargeable part");
  });

  it("shows inventory users read-only commercial pricing without cost fields", async () => {
    await renderForm({
      material: MATERIAL,
      canEditCommercial: false,
      canViewCost: false,
      mode: "edit",
    });

    for (const id of [
      "edit-material-sale_price",
      "edit-material-gst_rate_percent",
      "edit-material-hsn_sac",
    ]) {
      expect(input(id).disabled).toBe(true);
      expect(container.querySelector(`label[for="${id}"]`)).not.toBeNull();
    }
    expect(input("edit-material-chargeable").disabled).toBe(true);
    expect(container.querySelector("#edit-material-cost_price")).toBeNull();
    expect(
      container.querySelector('label[for="edit-material-sale_price"]')
        ?.textContent,
    ).toContain("Locked");
    expect(container.textContent).toContain(
      "Only master-data or system admins can edit commercial pricing. Your role can update stock fields.",
    );
    expect(input("edit-material-sale_price").value).toBe("125.00");
    expect(input("edit-material-gst_rate_percent").value).toBe("18");
    expect(input("edit-material-hsn_sac").value).toBe("8504");
    expect(input("edit-material-name").disabled).toBe(false);
    expect(input("edit-material-minimum").disabled).toBe(false);
    expect(select("edit-material-location").disabled).toBe(false);
  });

  it("lets master-data admins edit commercial pricing fields", async () => {
    action.mockImplementation(
      async (_state: MaterialFormState, formData: FormData) => ({
        error: null,
        code: null,
        fieldErrors: {},
        values: materialFormValuesFromFormData(formData, {
          includeCommercial: true,
          includeCost: true,
        }),
        conflict: null,
      }),
    );
    await renderForm({
      material: MATERIAL,
      canEditCommercial: true,
      canViewCost: true,
      mode: "edit",
    });

    expect(input("edit-material-sale_price").disabled).toBe(false);
    expect(input("edit-material-cost_price").disabled).toBe(false);
    expect(input("edit-material-gst_rate_percent").disabled).toBe(false);
    expect(input("edit-material-hsn_sac").disabled).toBe(false);
    expect(input("edit-material-chargeable").disabled).toBe(false);

    await typeInput("edit-material-sale_price", "150.50");
    await typeInput("edit-material-cost_price", "90");
    await typeInput("edit-material-gst_rate_percent", "12");
    await typeInput("edit-material-hsn_sac", "8504");
    await submitForm();
    await flush();

    expect(action).toHaveBeenCalledTimes(1);
    const formData = action.mock.calls[0]?.[1] as FormData;
    expect(formData.get("sale_price")).toBe("150.50");
    expect(formData.get("cost_price")).toBe("90");
    expect(formData.get("gst_rate_percent")).toBe("12");
    expect(formData.get("hsn_sac")).toBe("8504");
    expect(formData.get("chargeable")).toBe("on");
  });

  it("shows image and location-minimum errors inline", async () => {
    action.mockResolvedValue({
      error: null,
      code: "VALIDATION_FAILED",
      fieldErrors: {
        image: "The image must be 5 MB or smaller.",
        location_minimums:
          "Each per-location minimum must be zero or a positive number up to 1,000,000.",
      },
      values: {
        ...EMPTY_MATERIAL_FORM_VALUES,
        name: "Part",
        unit: "pcs",
      },
      conflict: null,
    });
    await renderForm({});
    await typeInput("new-material-name", "Part");
    await typeInput("new-material-unit", "pcs");
    await submitForm();
    await flush();

    expect(container.querySelector("#new-material-image-error")?.textContent).toBe(
      "The image must be 5 MB or smaller.",
    );
    expect(input("new-material-image").getAttribute("aria-invalid")).toBe(
      "true",
    );
    expect(
      container.querySelector("#new-material-location-minimums-error")
        ?.textContent,
    ).toContain("Each per-location minimum must be");
  });
});

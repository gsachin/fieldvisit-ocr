import { describe, expect, it } from "vitest";

import type { MaterialMaster } from "../domain/types";
import {
  EMPTY_MATERIAL_FORM_VALUES,
  firstMaterialErrorKey,
  initialMaterialFormValues,
  materialErrorMessage,
  materialFormErrorState,
  materialFormValuesFromFormData,
  normalizeMaterialFieldName,
} from "./material-form";

const MATERIAL: MaterialMaster = {
  id: "11111111-1111-4111-8111-111111111111",
  code: "MDA144-1",
  name: "Filter Kit",
  description: "Replacement kit",
  unit: "pcs",
  active: true,
  default_stock_location: "STORE-1",
  default_location_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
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

describe("materialFormValuesFromFormData", () => {
  it("keeps submitted text, prices, booleans and per-location minimums", () => {
    const form = new FormData();
    form.set("code", " MDA144-2 ");
    form.set("name", "Pump");
    form.set("unit", "pcs");
    form.set("category", "Parts");
    form.set("part_number", "PN-2");
    form.set("barcode", "BC-2");
    form.set("description", "Line one");
    form.set("minimum_level", "4.25");
    form.set("default_location_id", "loc-1");
    form.set("serialised", "on");
    form.set("chargeable", "on");
    form.set("sale_price", "150.50");
    form.set("cost_price", "90");
    form.set("gst_rate_percent", "18");
    form.set("hsn_sac", "8504");
    form.set("location_min_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "2");

    expect(
      materialFormValuesFromFormData(form, {
        includeCommercial: true,
        includeCost: true,
      }),
    ).toEqual({
      code: " MDA144-2 ",
      name: "Pump",
      unit: "pcs",
      category: "Parts",
      part_number: "PN-2",
      barcode: "BC-2",
      description: "Line one",
      minimum_level: "4.25",
      default_location_id: "loc-1",
      serialised: true,
      chargeable: true,
      sale_price: "150.50",
      cost_price: "90",
      gst_rate_percent: "18",
      hsn_sac: "8504",
      location_minimums: {
        "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa": "2",
      },
    });
  });

  it("omits commercial and cost values for roles that cannot edit them", () => {
    const form = new FormData();
    form.set("name", "Pump");
    form.set("chargeable", "on");
    form.set("sale_price", "10");
    form.set("cost_price", "5");
    form.set("gst_rate_percent", "18");
    form.set("hsn_sac", "8504");
    const values = materialFormValuesFromFormData(form, {
      includeCommercial: false,
      includeCost: false,
    });
    expect(values.chargeable).toBe(false);
    expect(values.sale_price).toBe("");
    expect(values.cost_price).toBe("");
    expect(values.gst_rate_percent).toBe("");
    expect(values.hsn_sac).toBe("");
  });
});

describe("initialMaterialFormValues", () => {
  it("returns empty create defaults and hydrates edit values", () => {
    expect(initialMaterialFormValues()).toEqual({
      ...EMPTY_MATERIAL_FORM_VALUES,
      location_minimums: {},
    });
    const values = initialMaterialFormValues(
      MATERIAL,
      [
        {
          location_id: "loc-1",
          location_code: "LOC-1",
          location_name: "Store",
          location_kind: "stores",
          location_active: true,
          minimum_level: 2,
        },
      ],
      { canViewCost: true },
    );
    expect(values).toMatchObject({
      code: "MDA144-1",
      name: "Filter Kit",
      sale_price: "125.00",
      cost_price: "80.00",
      gst_rate_percent: "18",
      minimum_level: "3.5",
      serialised: true,
      chargeable: true,
      location_minimums: { "loc-1": "2" },
    });
    const noCost = initialMaterialFormValues(MATERIAL, [], {
      canViewCost: false,
    });
    expect(noCost.cost_price).toBe("");
  });
});

describe("materialFormErrorState", () => {
  const values = {
    ...EMPTY_MATERIAL_FORM_VALUES,
    code: "MDA144-2",
    name: "Duplicate",
    unit: "pcs",
    barcode: "BC-1",
    part_number: "PN-1",
  };

  it("maps duplicate conflicts to the field and existing material link data", () => {
    const state = materialFormErrorState({
      code: "MATERIAL_ALREADY_EXISTS",
      message: "A material with this code already exists (MDA144-1).",
      fields: [
        {
          field: "code",
          message: "This code is already used by material MDA144-1.",
        },
        { field: "existing_material_id", message: MATERIAL.id },
        { field: "existing_material_code", message: "MDA144-1" },
      ],
      values,
    });
    expect(state.fieldErrors).toEqual({
      code: "This code is already used by material MDA144-1.",
    });
    expect(state.conflict).toEqual({
      field: "code",
      materialId: MATERIAL.id,
      materialCode: "MDA144-1",
    });
    expect(state.error).toBeNull();
    expect(state.values).toBe(values);
  });

  it("keeps a duplicate field error even when the backend omits fields", () => {
    const state = materialFormErrorState({
      code: "BARCODE_DUPLICATE",
      message: "Another material already uses this barcode.",
      values,
    });
    expect(state.fieldErrors.barcode).toBe(
      "Another material already uses that barcode.",
    );
    expect(state.conflict).toEqual({
      field: "barcode",
      materialId: null,
      materialCode: null,
    });
    expect(state.error).toBeNull();
  });

  it("maps validation, lifecycle and location errors to inline fields", () => {
    expect(
      materialFormErrorState({
        code: "VALIDATION_FAILED",
        fields: [
          {
            field: "unit_price_minor",
            message: "Enter a sale price above ₹0 or untick Chargeable part.",
          },
          { field: "body.name", message: "Enter a material name." },
        ],
        values,
      }).fieldErrors,
    ).toEqual({
      sale_price: "Enter a sale price above ₹0 or untick Chargeable part.",
      name: "Enter a material name.",
    });
    expect(
      materialFormErrorState({
        code: "LOCATION_INACTIVE",
        message: "The default stock location is inactive.",
        values,
      }).fieldErrors,
    ).toEqual({
      default_location_id: "The default stock location is inactive.",
    });
    expect(
      materialFormErrorState({
        code: "MATERIAL_UNIT_LOCKED",
        values,
      }).fieldErrors.unit,
    ).toContain("Unit cannot change");
    expect(
      materialFormErrorState({
        code: "MATERIAL_SERIALISED_LOCKED",
        values,
      }).fieldErrors.serialised,
    ).toContain("Serial tracking cannot change");
    expect(
      materialFormErrorState({
        code: "MATERIAL_IMAGE_TOO_LARGE",
        values,
      }).fieldErrors.image,
    ).toBe("The image must be 5 MB or smaller.");
  });

  it("falls back to a general error for unmapped and forbidden failures", () => {
    const unmapped = materialFormErrorState({
      code: "VALIDATION_FAILED",
      fields: [{ field: "unknown", message: "Unexpected problem." }],
      values,
    });
    expect(unmapped.fieldErrors.form).toBe("Unexpected problem.");
    expect(unmapped.error).toBe("Unexpected problem.");
    expect(
      materialFormErrorState({
        code: "COMMERCIAL_FIELD_FORBIDDEN",
        message: "Forbidden",
        values,
      }).error,
    ).toContain("Only master-data or system admins");
    expect(
      materialFormErrorState({
        code: "FORBIDDEN",
        values,
      }).error,
    ).toBe("Your role cannot edit the material master.");
    expect(
      materialFormErrorState({
        values,
        message: "The material could not be saved.",
      }).error,
    ).toBe("The material could not be saved.");
  });

  it("orders focus targets and normalises API field paths", () => {
    expect(normalizeMaterialFieldName("body.unit_price_minor")).toBe(
      "sale_price",
    );
    expect(normalizeMaterialFieldName("gst_rate_bp")).toBe("gst_rate_percent");
    expect(normalizeMaterialFieldName("cost_price_minor")).toBe("cost_price");
    expect(normalizeMaterialFieldName("unexpected")).toBeNull();
    expect(
      firstMaterialErrorKey({
        sale_price: "bad",
        code: "Duplicate",
        form: "general",
      }),
    ).toBe("code");
    expect(firstMaterialErrorKey({ sale_price: "bad", image: "bad" })).toBe(
      "sale_price",
    );
    expect(firstMaterialErrorKey({ form: "general" })).toBe("form");
    expect(firstMaterialErrorKey({})).toBeNull();
  });
});

describe("materialErrorMessage", () => {
  it("prefers the specific duplicate field message over the generic code copy", () => {
    expect(
      materialErrorMessage(
        {
          code: "PART_NUMBER_DUPLICATE",
          fields: [
            { field: "existing_material_id", message: "id-1" },
            { field: "part_number", message: "Another material (A-1) already uses this part number." },
          ],
        },
        "fallback",
      ),
    ).toBe("Another material (A-1) already uses this part number.");
    expect(
      materialErrorMessage({ code: "MATERIAL_ALREADY_EXISTS" }, "fallback"),
    ).toBe("A material with that code already exists.");
    expect(materialErrorMessage({ code: "VALIDATION_FAILED", fields: [] }, "fallback")).toBe(
      "fallback",
    );
  });
});

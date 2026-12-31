import { describe, expect, it } from "vitest";

import {
  receiptErrorMapping,
  receiptMaterialHref,
  receiptPickerHref,
  resolveReceiptStockPreview,
  validateSupplierReceipt,
  type SupplierReceiptInput,
} from "./supplier-receipts";

const base: SupplierReceiptInput = {
  materialId: "mat-1",
  locationId: "loc-1",
  quantity: "10",
  supplierName: "MedSupply",
  grnReference: "GRN-001",
  invoiceReference: "",
  invoiceDate: "",
  grnLineNo: "",
  partSerial: "",
  reason: "",
  costPrice: "",
  materialSerialised: false,
  includeCost: false,
};

describe("MW-18 supplier receipt validation", () => {
  it("builds a valid received payload with trimmed references", () => {
    const result = validateSupplierReceipt({
      ...base,
      supplierName: "  MedSupply  ",
      grnReference: " GRN-001 ",
      invoiceReference: " INV-1 ",
      invoiceDate: "2026-12-01",
      grnLineNo: "1",
      partSerial: " SN-1 ",
      reason: " Monthly replenishment ",
    });
    expect(result.errors).toEqual({});
    expect(result.values).toEqual({
      material_id: "mat-1",
      location_id: "loc-1",
      quantity: 10,
      condition: "new",
      supplier_name: "MedSupply",
      grn_reference: "GRN-001",
      invoice_reference: "INV-1",
      invoice_date: "2026-12-01",
      grn_line_no: "1",
      part_serial: "SN-1",
      reason: "Monthly replenishment",
    });
  });

  it("requires supplier and a GRN or invoice reference", () => {
    expect(
      validateSupplierReceipt({ ...base, supplierName: "   " }).errors
        .supplier_name,
    ).toBe("Enter the supplier name.");
    expect(
      validateSupplierReceipt({ ...base, grnReference: "   " }).errors
        .grn_reference,
    ).toBe("Enter a GRN reference or an invoice reference.");
    const invoiceOnly = validateSupplierReceipt({
      ...base,
      grnReference: "",
      invoiceReference: "INV-9",
    });
    expect(invoiceOnly.errors).toEqual({});
    expect(invoiceOnly.values?.grn_reference).toBeNull();
    expect(invoiceOnly.values?.invoice_reference).toBe("INV-9");
  });

  it("validates quantity, date, serial, note and cost fields", () => {
    expect(validateSupplierReceipt({ ...base, quantity: "0" }).errors.quantity).toBeTruthy();
    expect(validateSupplierReceipt({ ...base, quantity: "-2" }).errors.quantity).toBeTruthy();
    expect(
      validateSupplierReceipt({ ...base, invoiceDate: "2026-02-30" }).errors
        .invoice_date,
    ).toBe("Enter a valid invoice date.");
    expect(
      validateSupplierReceipt({ ...base, materialSerialised: true }).errors
        .part_serial,
    ).toBe("Scan or enter the part serial.");
    expect(
      validateSupplierReceipt({
        ...base,
        materialSerialised: true,
        quantity: "2",
        partSerial: "SN-1",
      }).errors.quantity,
    ).toBe("Serialised parts must be received one per line with quantity 1.");
    expect(
      validateSupplierReceipt({
        ...base,
        materialSerialised: true,
        quantity: "1",
        partSerial: "SN-1",
      }).errors,
    ).toEqual({});
    expect(
      validateSupplierReceipt({ ...base, reason: "x".repeat(501) }).errors.reason,
    ).toBeTruthy();

    const noCost = validateSupplierReceipt({
      ...base,
      includeCost: false,
      costPrice: "500",
    });
    expect(noCost.values).not.toHaveProperty("received_cost_price_minor");
    const withCost = validateSupplierReceipt({
      ...base,
      includeCost: true,
      costPrice: "500.25",
    });
    expect(withCost.values?.received_cost_price_minor).toBe(50025);
    const blankCost = validateSupplierReceipt({
      ...base,
      includeCost: true,
      costPrice: "",
    });
    expect(blankCost.values?.received_cost_price_minor).toBeNull();
    expect(
      validateSupplierReceipt({
        ...base,
        includeCost: true,
        costPrice: "-1",
      }).errors.received_cost_price_minor,
    ).toBeTruthy();
  });
});

describe("MW-18 receipt error mapping", () => {
  it("extracts the duplicate receipt link and maps role/validation errors", () => {
    expect(
      receiptErrorMapping({
        code: "RECEIPT_DUPLICATE",
        message: "Already received.",
        fields: [{ field: "existing_receipt_id", message: "receipt-123" }],
      }),
    ).toEqual({
      message: "Already received.",
      code: "RECEIPT_DUPLICATE",
      existingReceiptId: "receipt-123",
      fieldErrors: {},
    });
    const serialDuplicate = receiptErrorMapping({
      code: "SERIAL_ALREADY_RECEIVED",
      message: "Serial SN-1 has already been received.",
      fields: [{ field: "existing_receipt_id", message: "receipt-999" }],
    });
    expect(serialDuplicate.existingReceiptId).toBe("receipt-999");
    expect(serialDuplicate.message).toContain("already been received");
    const validationFields = receiptErrorMapping({
      code: "VALIDATION_FAILED",
      fields: [
        { field: "grn_reference", message: "Value error, Enter a GRN reference." },
        { field: "quantity", message: "Enter a quantity greater than 0." },
        { field: "unknown_field", message: "Ignore me." },
      ],
    });
    expect(validationFields.fieldErrors).toEqual({
      grn_reference: "Enter a GRN reference.",
      quantity: "Enter a quantity greater than 0.",
    });
    expect(
      receiptErrorMapping({ code: "COMMERCIAL_FIELD_FORBIDDEN" }).message,
    ).toContain("Only master-data or system admins");
    expect(receiptErrorMapping({ code: "FORBIDDEN" }).message).toContain(
      "cannot record supplier receipts",
    );
    expect(
      receiptErrorMapping({
        code: "VALIDATION_FAILED",
        fields: [{ field: "grn_reference", message: "Value error, Enter a GRN reference." }],
      }).message,
    ).toBe("Enter a GRN reference.");
  });
});

describe("G05 receipt picker draft hrefs (MDA-152/MDA-183)", () => {
  it("preserves typed header values and location in the picker link", () => {
    const href = receiptPickerHref({
      supplier: "MedSupply",
      grn: "GRN-001",
      invoiceReference: "INV-9",
      invoiceDate: "2026-12-01",
      grnLineNo: "2",
      locationId: "loc-1",
    });
    expect(href.startsWith("/inventory/receipts?")).toBe(true);
    const params = new URLSearchParams(href.split("?")[1]);
    expect(params.get("supplier")).toBe("MedSupply");
    expect(params.get("grn")).toBe("GRN-001");
    expect(params.get("invoice_reference")).toBe("INV-9");
    expect(params.get("invoice_date")).toBe("2026-12-01");
    expect(params.get("grn_line_no")).toBe("2");
    expect(params.get("location_id")).toBe("loc-1");
  });

  it("omits blank draft values and keeps draft params on material links", () => {
    expect(receiptPickerHref({})).toBe("/inventory/receipts");
    expect(
      receiptPickerHref({ supplier: "  ", grn: "", locationId: "" }),
    ).toBe("/inventory/receipts");
    const materialHref = receiptMaterialHref("mat-201", {
      supplier: "MedSupply",
      grn: "GRN-001",
      locationId: "loc-1",
    });
    const params = new URLSearchParams(materialHref.split("?")[1]);
    expect(params.get("material_id")).toBe("mat-201");
    expect(params.get("supplier")).toBe("MedSupply");
    expect(params.get("grn")).toBe("GRN-001");
    expect(params.get("location_id")).toBe("loc-1");
  });
});

describe("G05 receipt stock preview (IU-055/IU-059/MDA-151/MDA-182)", () => {
  const availability = [
    {
      location_id: "loc-default",
      location_code: "LOC-DEFAULT",
      on_hand: 10,
      available: 8,
    },
    {
      location_id: "loc-other",
      location_code: "LOC-OTHER",
      on_hand: 99,
      available: 99,
    },
  ];

  it("previews only the selected location's row", () => {
    const preview = resolveReceiptStockPreview({
      availability,
      locationId: "loc-default",
      selectedLocationCode: "LOC-DEFAULT",
      quantity: "5",
    });
    expect(preview).toEqual({
      locationSelected: true,
      locationCode: "LOC-DEFAULT",
      hasStockRow: true,
      onHand: 10,
      available: 8,
      projected: 15,
    });
  });

  it("shows 0 to quantity when the selected location has no stock row", () => {
    const preview = resolveReceiptStockPreview({
      availability,
      locationId: "loc-new",
      selectedLocationCode: "LOC-NEW",
      quantity: "7",
    });
    expect(preview).toEqual({
      locationSelected: true,
      locationCode: "LOC-NEW",
      hasStockRow: false,
      onHand: 0,
      available: null,
      projected: 7,
    });
  });

  it("never falls back to the default or first availability row", () => {
    const preview = resolveReceiptStockPreview({
      availability,
      locationId: "loc-new",
      selectedLocationCode: "LOC-NEW",
      quantity: "",
    });
    expect(preview.hasStockRow).toBe(false);
    expect(preview.onHand).toBe(0);
    expect(preview.projected).toBeNull();
  });

  it("prompts for a location and handles invalid or blank quantities", () => {
    expect(
      resolveReceiptStockPreview({
        availability,
        locationId: "",
        selectedLocationCode: null,
        quantity: "5",
      }).locationSelected,
    ).toBe(false);
    expect(
      resolveReceiptStockPreview({
        availability,
        locationId: "loc-default",
        selectedLocationCode: "LOC-DEFAULT",
        quantity: "abc",
      }).projected,
    ).toBeNull();
    expect(
      resolveReceiptStockPreview({
        availability,
        locationId: "loc-other",
        selectedLocationCode: null,
        quantity: "1",
      }).locationCode,
    ).toBe("LOC-OTHER");
  });
});

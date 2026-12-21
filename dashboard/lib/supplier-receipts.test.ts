import { describe, expect, it } from "vitest";

import {
  receiptErrorMapping,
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
    });
    expect(
      receiptErrorMapping({ code: "SERIAL_ALREADY_RECEIVED" }).message,
    ).toContain("already been received");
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

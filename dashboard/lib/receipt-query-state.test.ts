/**
 * MDA-177: verification rules for saved-receipt confirmations.
 */

import { describe, expect, it } from "vitest";

import {
  isVerifiedReceiptConfirmation,
  receiptSavedBanner,
  type ReceiptConfirmationRow,
} from "./receipt-query-state";

const base: ReceiptConfirmationRow = {
  id: "txn-1",
  transaction_type: "received",
  status: "approved",
  submitted_by: "user-1",
  supplier_name: "MedSupply",
  grn_reference: "GRN-1",
  invoice_reference: null,
  material_code: "MAT-201",
  quantity: 5,
  unit: "pcs",
  stock_location: "LOC-A",
};

describe("saved receipt confirmation verification", () => {
  it("accepts only an approved received row submitted by the actor", () => {
    expect(isVerifiedReceiptConfirmation(base, "user-1")).toBe(true);
  });

  it("rejects other transaction types, statuses, actors and missing rows", () => {
    for (const transactionType of [
      "adjustment",
      "used",
      "opening",
      "transfer_out",
      "received",
    ]) {
      expect(
        isVerifiedReceiptConfirmation(
          { ...base, transaction_type: transactionType },
          "user-1",
        ),
      ).toBe(transactionType === "received");
    }
    expect(
      isVerifiedReceiptConfirmation({ ...base, status: "proposed" }, "user-1"),
    ).toBe(false);
    expect(
      isVerifiedReceiptConfirmation({ ...base, status: "rejected" }, "user-1"),
    ).toBe(false);
    expect(isVerifiedReceiptConfirmation(base, "user-2")).toBe(false);
    expect(isVerifiedReceiptConfirmation(base, "")).toBe(false);
    expect(isVerifiedReceiptConfirmation(null, "user-1")).toBe(false);
    expect(isVerifiedReceiptConfirmation(undefined, "user-1")).toBe(false);
  });

  it("builds the receipt banner text with GRN/invoice fallback", () => {
    expect(receiptSavedBanner(base, " New on hand: 15 pcs.")).toBe(
      "Receipt recorded — MedSupply GRN-1: MAT-201 5 pcs at LOC-A. New on hand: 15 pcs.",
    );
    expect(
      receiptSavedBanner({
        ...base,
        grn_reference: null,
        invoice_reference: "INV-7",
      }),
    ).toBe("Receipt recorded — MedSupply INV-7: MAT-201 5 pcs at LOC-A.");
  });
});

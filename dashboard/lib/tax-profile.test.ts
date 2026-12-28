import { describe, expect, it } from "vitest";

import {
  EMPTY_TAX_PROFILE_VALUES,
  GST_STATES,
  gstinStateMismatch,
  normalizeGstin,
  taxProfileFormErrorState,
  taxProfilePayload,
  taxProfileValuesFromProfile,
  validateTaxProfileInput,
} from "./tax-profile";

const MH_GSTIN = ["27", "ABCPE", "1234F", "1ZB"].join("");
const KA_GSTIN = ["29", "ABCPE", "1234F", "1Z7"].join("");

describe("G1 / AND-05 tax profile helpers", () => {
  it("normalizes GSTIN and detects state mismatches", () => {
    expect(normalizeGstin(" 27-abcpe-1234f-1zb ")).toBe(MH_GSTIN);
    expect(gstinStateMismatch(MH_GSTIN, "27")).toBeNull();
    expect(gstinStateMismatch(KA_GSTIN, "27")).toBe(
      "GSTIN state code must match the selected GST state.",
    );
    expect(gstinStateMismatch("", "27")).toBeNull();
  });

  it("validates required state, GSTIN format and GSTIN/state match", () => {
    expect(validateTaxProfileInput(EMPTY_TAX_PROFILE_VALUES).state_code).toBe(
      "Choose the company GST state.",
    );
    expect(
      validateTaxProfileInput({
        legal_name: "Anita Medical Systems Pvt Ltd",
        gstin: KA_GSTIN,
        state_code: "27",
        address: "Pune",
      }).gstin,
    ).toBe("GSTIN state code must match the selected GST state.");
    expect(
      validateTaxProfileInput({
        legal_name: "Anita Medical Systems Pvt Ltd",
        gstin: "NOT-A-GSTIN",
        state_code: "27",
        address: "Pune",
      }).gstin,
    ).toBe("GSTIN must be exactly 15 characters (currently 9).");
    expect(
      validateTaxProfileInput({
        legal_name: "Anita Medical Systems Pvt Ltd",
        gstin: MH_GSTIN,
        state_code: "27",
        address: "Pune",
      }),
    ).toEqual({});
  });

  it("builds the payload with blank optional fields as null", () => {
    expect(
      taxProfilePayload({
        legal_name: " Anita ",
        gstin: MH_GSTIN.toLowerCase(),
        state_code: "27",
        address: "  ",
      }),
    ).toEqual({
      legal_name: "Anita",
      gstin: MH_GSTIN,
      state_code: "27",
      address: null,
    });
  });

  it("maps backend field errors and forbidden errors", () => {
    const invalid = taxProfileFormErrorState({
      code: "VALIDATION_FAILED",
      message: "Some tax profile fields are invalid.",
      fields: [{ field: "gstin", message: "GSTIN state code must match." }],
    });
    expect(invalid.fieldErrors.gstin).toBe("GSTIN state code must match.");
    expect(invalid.error).toBeNull();
    expect(invalid.savedMessage).toBeNull();

    const forbidden = taxProfileFormErrorState({ code: "FORBIDDEN" });
    expect(forbidden.error).toBe("Your role cannot edit the company tax profile.");
  });

  it("loads profile values and exposes the GST state list", () => {
    expect(
      taxProfileValuesFromProfile({
        id: "row-1",
        legal_name: "Anita Medical Systems Pvt Ltd",
        gstin: MH_GSTIN,
        state_code: "27",
        address: "Pune",
        updated_by: "user-1",
        updated_at: "2026-12-27T00:00:00Z",
      }),
    ).toEqual({
      legal_name: "Anita Medical Systems Pvt Ltd",
      gstin: MH_GSTIN,
      state_code: "27",
      address: "Pune",
    });
    expect(GST_STATES.find((state) => state.code === "27")?.name).toBe(
      "Maharashtra",
    );
  });
});

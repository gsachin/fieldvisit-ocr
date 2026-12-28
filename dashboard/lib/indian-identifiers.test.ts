import { describe, expect, it } from "vitest";

import {
  gstinChecksum,
  gstinValidationError,
  normalizeGstin,
  normalizePan,
  panValidationError,
  pinValidationError,
} from "./indian-identifiers";

const VALID_GSTIN = ["27", "AAPFU", "0939F", "1ZV"].join("");
const VALID_PAN = ["AAPFU", "0939F"].join("");

describe("Indian identifier validation helpers", () => {
  it("matches the GSTN checksum reference example", () => {
    expect(gstinChecksum("27AAPFU0939F1Z")).toBe("V");
    expect(gstinValidationError(VALID_GSTIN)).toBeNull();
    expect(gstinValidationError(" 27-aapfu-0939f-1zv ")).toBeNull();
    expect(normalizeGstin(" 27-aapfu-0939f-1zv ")).toBe(VALID_GSTIN);
  });

  it("names the failing GSTIN part", () => {
    expect(gstinValidationError("27AAPFU0939F1Z")).toBe(
      "GSTIN must be exactly 15 characters (currently 14).",
    );
    expect(gstinValidationError("AB" + VALID_GSTIN.slice(2))).toContain(
      "numeric state code",
    );
    expect(gstinValidationError("00" + VALID_GSTIN.slice(2))).toBe(
      "GSTIN state code '00' is not a valid GST state code.",
    );
    const badPanBase = "27ABCDE1234F1Z";
    expect(gstinValidationError(badPanBase + gstinChecksum(badPanBase))).toBe(
      "GSTIN characters 3-12 are not a valid PAN: PAN 4th character must be a valid holder type (A, B, C, F, G, H, J, L, P or T); got 'D'.",
    );
    expect(gstinValidationError("27AAPFU0939F0ZV")).toContain("13th character");
    expect(gstinValidationError("27AAPFU0939F1YV")).toBe(
      "GSTIN 14th character must be 'Z'.",
    );
    expect(gstinValidationError(["27", "AAPFU", "0939F", "1Z0"].join(""))).toBe(
      "GSTIN check digit (15th character) is invalid; expected 'V' for the first 14 characters.",
    );
  });

  it("names the failing PAN part", () => {
    expect(panValidationError(VALID_PAN)).toBeNull();
    expect(normalizePan(" aapfu-0939f ")).toBe(VALID_PAN);
    expect(panValidationError("AAPFU0939")).toBe(
      "PAN must be exactly 10 characters (currently 9).",
    );
    expect(panValidationError("AAP2U0939F")).toBe(
      "PAN characters 1-5 must be letters (A-Z).",
    );
    expect(panValidationError(["AAADU", "0939F"].join(""))).toBe(
      "PAN 4th character must be a valid holder type (A, B, C, F, G, H, J, L, P or T); got 'D'.",
    );
    expect(panValidationError("AAPFUA939F")).toBe(
      "PAN characters 6-9 must be digits (0-9).",
    );
    expect(panValidationError(["AAPFU", "0000F"].join(""))).toBe(
      "PAN characters 6-9 cannot be 0000.",
    );
    expect(panValidationError("AAPFU09391")).toBe(
      "PAN character 10 must be a letter (A-Z).",
    );
  });

  it("validates six-digit numeric PIN codes and their first digit", () => {
    expect(pinValidationError("411001")).toBeNull();
    expect(pinValidationError("", { required: true })).toBe(
      "PIN code is required.",
    );
    expect(pinValidationError("4110O1")).toBe(
      "PIN code must contain only digits (0-9).",
    );
    expect(pinValidationError("41100")).toBe(
      "PIN code must be exactly 6 digits (currently 5).",
    );
    expect(pinValidationError("011001")).toBe(
      "PIN code must start with a digit from 1 to 9.",
    );
  });
});

import { describe, expect, it } from "vitest";

import type { Centre } from "../domain/types";
import {
  addressVerificationStatusLabel,
  buildCentreCorrectionDiff,
  centreToCorrectionValues,
  contactVerificationStatusLabel,
  parseCorrectionLocation,
  splitCorrectionList,
  validateCorrectionInput,
} from "./centre-correction";

const centre = {
  id: "centre-1",
  centre_name: "Shree Diagnostics",
  centre_code: "SHREE-01",
  owner_name: "Dr. A. Kulkarni",
  contact_name: "Reception",
  phones: ["+919876543210", "+919812345678"],
  services: ["CT scan", "X-ray"],
  working_hours: "9 AM to 8 PM",
  status: "active",
  version: 2,
  latitude: 18.5,
  longitude: 73.8,
  approved_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-02T10:00:00Z",
  address: {
    id: "addr-1",
    line1: "12 MG Road",
    line2: null,
    locality: "Shivajinagar",
    district: "Pune",
    state: "Maharashtra",
    pin: "411001",
    post_office: "Pune City",
    post_office_name: "Pune City",
    latitude: null,
    longitude: null,
    verification_status: "confirmed",
  },
} as Centre;

describe("G09 centre correction helpers", () => {
  it("builds an empty diff when values equal the current centre", () => {
    const values = centreToCorrectionValues(centre);
    expect(buildCentreCorrectionDiff(centre, values)).toEqual({
      changes: {},
      address: {},
      changedCount: 0,
    });
  });

  it("uses legacy post_office_name as the Post Office fallback and writes post_office", () => {
    const legacyCentre = {
      ...centre,
      address: {
        ...centre.address,
        post_office: null,
        post_office_name: "Legacy PO",
      },
    } as Centre;
    const values = centreToCorrectionValues(legacyCentre);
    expect(values.post_office).toBe("Legacy PO");
    expect("post_office_name" in values).toBe(false);
    expect(buildCentreCorrectionDiff(legacyCentre, values)).toEqual({
      changes: {},
      address: {},
      changedCount: 0,
    });

    values.post_office = "New PO";
    expect(buildCentreCorrectionDiff(legacyCentre, values).address).toEqual({
      post_office: "New PO",
    });
  });

  it("sends only changed centre and address fields", () => {
    const values = centreToCorrectionValues(centre);
    values.centre_name = "Shree Diagnostics Updated";
    values.phones = "+919876543210\n+919700000001";
    values.services = "CT scan, X-ray";
    values.pin = "411002";
    values.line2 = "Second floor";
    values.centre_code = ""; // clearing an optional code sends null
    const diff = buildCentreCorrectionDiff(centre, values);
    expect(diff.changes).toEqual({
      centre_name: "Shree Diagnostics Updated",
      centre_code: null,
      phones: ["+919876543210", "+919700000001"],
    });
    expect(diff.address).toEqual({
      line2: "Second floor",
      pin: "411002",
    });
    expect(diff.changedCount).toBe(5);
  });

  it("sends GSTIN/PAN only when explicitly typed (masked in API)", () => {
    const values = centreToCorrectionValues(centre);
    values.gstin = "TEST-GSTIN-INPUT";
    values.pan = "TEST-PAN-INPUT";
    const diff = buildCentreCorrectionDiff(centre, values);
    expect(diff.changes).toEqual({
      gstin: "TEST-GSTIN-INPUT",
      pan: "TEST-PAN-INPUT",
    });
  });

  it("splits lists and validates required fields + reason", () => {
    expect(splitCorrectionList("A, B\nC")).toEqual(["A", "B", "C"]);
    const values = centreToCorrectionValues(centre);
    values.centre_name = "   ";
    values.line1 = "";
    const errors = validateCorrectionInput(values, "   ");
    expect(errors.centre_name).toBeTruthy();
    expect(errors.line1).toBeTruthy();
    expect(errors.reason).toBe("Add a reason for this correction.");
    expect(
      validateCorrectionInput(centreToCorrectionValues(centre), "Fix PIN"),
    ).toEqual({});
  });


  it("validates PIN, GSTIN and PAN with specific messages", () => {
    const values = centreToCorrectionValues(centre);
    values.pin = "";
    expect(validateCorrectionInput(values, "Fix").pin).toBe(
      "PIN code is required.",
    );
    values.pin = "4110O1";
    expect(validateCorrectionInput(values, "Fix").pin).toBe(
      "PIN code must contain only digits (0-9).",
    );
    values.pin = "41100";
    expect(validateCorrectionInput(values, "Fix").pin).toBe(
      "PIN code must be exactly 6 digits (currently 5).",
    );
    values.pin = "011001";
    expect(validateCorrectionInput(values, "Fix").pin).toBe(
      "PIN code must start with a digit from 1 to 9.",
    );
    values.pin = "411001";
    values.gstin = ["27", "AAPFU", "0939F", "1Z0"].join("");
    expect(validateCorrectionInput(values, "Fix").gstin).toBe(
      "GSTIN check digit (15th character) is invalid; expected 'V' for the first 14 characters.",
    );
    values.gstin = ["27", "AAPFU", "0939F", "1ZV"].join("");
    values.pan = ["AAADU", "0939F"].join("");
    expect(validateCorrectionInput(values, "Fix").pan).toBe(
      "PAN 4th character must be a valid holder type (A, B, C, F, G, H, J, L, P or T); got 'D'.",
    );
    values.pan = ["AAPFU", "0939F"].join("");
    expect(validateCorrectionInput(values, "Fix")).toEqual({});
  });

  it("parses a validated correction location JSON", () => {
    expect(
      parseCorrectionLocation(JSON.stringify({ latitude: 19.08, longitude: 73.09 })),
    ).toEqual({ latitude: 19.08, longitude: 73.09 });
    expect(parseCorrectionLocation("")).toBeNull();
    expect(parseCorrectionLocation('{"latitude": 999, "longitude": 0}')).toBeNull();
    expect(parseCorrectionLocation("not json")).toBeNull();
  });

  it("labels contact verification states", () => {
    expect(contactVerificationStatusLabel({ status: "verified", verified: true })).toBe("Verified");
    expect(contactVerificationStatusLabel({ status: "pending", verified: false })).toBe("Code pending");
    expect(contactVerificationStatusLabel({ status: "expired", verified: false })).toBe("Code expired");
    expect(contactVerificationStatusLabel({ status: "not_verified", verified: false })).toBe("Not verified");
    expect(contactVerificationStatusLabel({ status: "locked", verified: false })).toBe(
      "Locked (too many attempts)",
    );
  });

  it("labels address verification states readably (MDA-257)", () => {
    expect(addressVerificationStatusLabel("confirmed")).toBe("Confirmed");
    expect(addressVerificationStatusLabel("suggested")).toBe("Suggested");
    expect(addressVerificationStatusLabel("unverified")).toBe("Unverified");
    expect(addressVerificationStatusLabel("needs_review")).toBe("Needs Review");
    expect(addressVerificationStatusLabel(null)).toBe("Unknown");
  });
});

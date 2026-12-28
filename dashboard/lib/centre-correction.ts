// G09 / MDA-098: pure helpers for the centre "Propose correction" form.
// Builds the minimal update payload (only changed centre/address fields) and
// validates required local fields before the server action runs.

import type { Centre, CentreContactVerification } from "../domain/types";
import { statusLabel } from "./format";
import {
  gstinValidationError,
  panValidationError,
  pinValidationError,
} from "./indian-identifiers";

export const CORRECTION_CENTRE_FIELDS = [
  { key: "centre_name", label: "Centre name", required: true, list: false },
  { key: "centre_code", label: "Centre code", required: false, list: false },
  { key: "owner_name", label: "Owner", required: false, list: false },
  { key: "contact_name", label: "Contact person", required: false, list: false },
  { key: "phones", label: "Phones (comma or newline separated)", required: false, list: true },
  { key: "services", label: "Services (comma or newline separated)", required: false, list: true },
  { key: "working_hours", label: "Working hours", required: false, list: false },
  { key: "gstin", label: "GSTIN", required: false, list: false },
  { key: "pan", label: "PAN", required: false, list: false },
] as const;

export const CORRECTION_ADDRESS_FIELDS = [
  { key: "line1", label: "Address line 1", required: true },
  { key: "line2", label: "Address line 2", required: false },
  { key: "locality", label: "Locality", required: false },
  { key: "district", label: "District", required: true },
  { key: "state", label: "State", required: false },
  { key: "pin", label: "PIN", required: true },
  { key: "post_office", label: "Post Office", required: false },
] as const;

export type CorrectionFieldKey =
  | (typeof CORRECTION_CENTRE_FIELDS)[number]["key"]
  | (typeof CORRECTION_ADDRESS_FIELDS)[number]["key"];

export type CorrectionValues = Record<CorrectionFieldKey, string>;

export interface CorrectionDiff {
  changes: Record<string, string | string[] | null>;
  address: Record<string, string | null>;
  changedCount: number;
}

export function splitCorrectionList(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function centreToCorrectionValues(centre: Centre): CorrectionValues {
  return {
    centre_name: centre.centre_name ?? "",
    centre_code: centre.centre_code ?? "",
    owner_name: centre.owner_name ?? "",
    contact_name: centre.contact_name ?? "",
    phones: (centre.phones ?? []).join(", "),
    services: (centre.services ?? []).join(", "),
    working_hours: centre.working_hours ?? "",
    gstin: "",
    pan: "",
    line1: centre.address.line1 ?? "",
    line2: centre.address.line2 ?? "",
    locality: centre.address.locality ?? "",
    district: centre.address.district ?? "",
    state: centre.address.state ?? "",
    pin: centre.address.pin ?? "",
    post_office:
      centre.address.post_office || centre.address.post_office_name || "",
  };
}

function sameList(left: string[], right: string[]): boolean {
  return (
    left.length === right.length &&
    left.every((value, index) => value === right[index])
  );
}

export function buildCentreCorrectionDiff(
  centre: Centre,
  values: CorrectionValues,
): CorrectionDiff {
  const changes: Record<string, string | string[] | null> = {};
  const address: Record<string, string | null> = {};
  for (const field of CORRECTION_CENTRE_FIELDS) {
    const raw = (values[field.key] ?? "").trim();
    if (field.list) {
      const next = splitCorrectionList(values[field.key] ?? "");
      const current =
        field.key === "phones"
          ? (centre.phones ?? []).map((item) => String(item))
          : (centre.services ?? []).map((item) => String(item));
      if (!sameList(next, current)) changes[field.key] = next;
    } else {
      const current =
        field.key === "centre_name"
          ? centre.centre_name ?? ""
          : field.key === "centre_code"
            ? centre.centre_code ?? ""
            : field.key === "owner_name"
              ? centre.owner_name ?? ""
              : field.key === "contact_name"
                ? centre.contact_name ?? ""
                : field.key === "working_hours"
                  ? centre.working_hours ?? ""
                  : "";
      // GSTIN/PAN are not returned raw by the API (masked); only send when typed.
      if (field.key === "gstin" || field.key === "pan") {
        if (raw) changes[field.key] = raw;
        continue;
      }
      if (raw !== current.trim()) {
        changes[field.key] = raw || null;
      }
    }
  }
  for (const field of CORRECTION_ADDRESS_FIELDS) {
    const raw = (values[field.key] ?? "").trim();
    const currentValue =
      field.key === "post_office"
        ? centre.address.post_office || centre.address.post_office_name || ""
        : centre.address[field.key] ?? "";
    const current = currentValue.trim();
    if (raw !== current) {
      address[field.key] = raw || null;
    }
  }
  return {
    changes,
    address,
    changedCount:
      Object.keys(changes).length + Object.keys(address).length,
  };
}

export interface CorrectionLocation {
  latitude: number;
  longitude: number;
}

export function parseCorrectionLocation(raw: unknown): CorrectionLocation | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const latitude = Number(parsed.latitude);
    const longitude = Number(parsed.longitude);
    if (
      Number.isFinite(latitude) &&
      Number.isFinite(longitude) &&
      latitude >= -90 &&
      latitude <= 90 &&
      longitude >= -180 &&
      longitude <= 180
    ) {
      return { latitude, longitude };
    }
  } catch {
    return null;
  }
  return null;
}

export function validateCorrectionInput(
  values: CorrectionValues,
  reason: string,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!(values.centre_name ?? "").trim()) {
    errors.centre_name = "Centre name cannot be blank.";
  }
  const gstinError = gstinValidationError(values.gstin);
  if (gstinError) errors.gstin = gstinError;
  const panError = panValidationError(values.pan);
  if (panError) errors.pan = panError;
  for (const field of CORRECTION_ADDRESS_FIELDS) {
    if (field.key === "pin") {
      const pinError = pinValidationError(values.pin, { required: true });
      if (pinError) errors.pin = pinError;
      continue;
    }
    if (field.required && !(values[field.key] ?? "").trim()) {
      errors[field.key] = `${field.label} is required.`;
    }
  }
  if (!reason.trim()) {
    errors.reason = "Add a reason for this correction.";
  }
  return errors;
}

export interface CorrectionActionState {
  error: string | null;
  fieldErrors: Record<string, string>;
  code: string | null;
}

export const INITIAL_CORRECTION_STATE: CorrectionActionState = {
  error: null,
  fieldErrors: {},
  code: null,
};

export interface ContactVerificationActionState {
  error: string | null;
  message: string | null;
  code: string | null;
  verificationCode?: string | null;
}

export const INITIAL_CONTACT_VERIFICATION_STATE: ContactVerificationActionState =
  {
    error: null,
    message: null,
    code: null,
    verificationCode: null,
  };

export function contactVerificationStatusLabel(
  status: Pick<CentreContactVerification, "status" | "verified">,
): string {
  switch (status.status) {
    case "verified":
      return "Verified";
    case "pending":
      return "Code pending";
    case "expired":
      return "Code expired";
    case "locked":
      return "Locked (too many attempts)";
    default:
      return status.verified ? "Verified" : "Not verified";
  }
}

/** MDA-257: readable address verification label for the centre detail page. */
export function addressVerificationStatusLabel(
  status: string | null | undefined,
): string {
  if (!status) return "Unknown";
  switch (status) {
    case "confirmed":
      return "Confirmed";
    case "suggested":
      return "Suggested";
    case "unverified":
      return "Unverified";
    default:
      return statusLabel(status);
  }
}

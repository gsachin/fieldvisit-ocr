// G1 / AND-05: company tax profile form values, GST state list and validation
// matching the backend tax-profile rules.

import type { CompanyTaxProfile } from "../domain/types";
import { gstinValidationError, normalizeGstin as normalizeGstinInput } from "./indian-identifiers";

export interface TaxProfileValues {
  legal_name: string;
  gstin: string;
  state_code: string;
  address: string;
}

export const EMPTY_TAX_PROFILE_VALUES: TaxProfileValues = {
  legal_name: "",
  gstin: "",
  state_code: "",
  address: "",
};

export const GST_STATES: { code: string; name: string }[] = [
  { code: "01", name: "Jammu and Kashmir" },
  { code: "02", name: "Himachal Pradesh" },
  { code: "03", name: "Punjab" },
  { code: "04", name: "Chandigarh" },
  { code: "05", name: "Uttarakhand" },
  { code: "06", name: "Haryana" },
  { code: "07", name: "Delhi" },
  { code: "08", name: "Rajasthan" },
  { code: "09", name: "Uttar Pradesh" },
  { code: "10", name: "Bihar" },
  { code: "11", name: "Sikkim" },
  { code: "12", name: "Arunachal Pradesh" },
  { code: "13", name: "Nagaland" },
  { code: "14", name: "Manipur" },
  { code: "15", name: "Mizoram" },
  { code: "16", name: "Tripura" },
  { code: "17", name: "Meghalaya" },
  { code: "18", name: "Assam" },
  { code: "19", name: "West Bengal" },
  { code: "20", name: "Jharkhand" },
  { code: "21", name: "Odisha" },
  { code: "22", name: "Chhattisgarh" },
  { code: "23", name: "Madhya Pradesh" },
  { code: "24", name: "Gujarat" },
  { code: "25", name: "Daman and Diu" },
  { code: "26", name: "Dadra and Nagar Haveli and Daman and Diu" },
  { code: "27", name: "Maharashtra" },
  { code: "28", name: "Andhra Pradesh (legacy)" },
  { code: "29", name: "Karnataka" },
  { code: "30", name: "Goa" },
  { code: "31", name: "Lakshadweep" },
  { code: "32", name: "Kerala" },
  { code: "33", name: "Tamil Nadu" },
  { code: "34", name: "Puducherry" },
  { code: "35", name: "Andaman and Nicobar Islands" },
  { code: "36", name: "Telangana" },
  { code: "37", name: "Andhra Pradesh" },
  { code: "38", name: "Ladakh" },
];

export type TaxProfileFieldKey =
  | "legal_name"
  | "gstin"
  | "state_code"
  | "address"
  | "form";

export type TaxProfileFieldErrors = Partial<
  Record<TaxProfileFieldKey, string>
>;

export interface TaxProfileFormState {
  error: string | null;
  fieldErrors: TaxProfileFieldErrors;
  savedMessage: string | null;
  profile: CompanyTaxProfile | null;
}

export const INITIAL_TAX_PROFILE_FORM_STATE: TaxProfileFormState = {
  error: null,
  fieldErrors: {},
  savedMessage: null,
  profile: null,
};

const STATE_CODES = new Set(GST_STATES.map((state) => state.code));

export function taxProfileValuesFromProfile(
  profile: CompanyTaxProfile | null | undefined,
): TaxProfileValues {
  return {
    legal_name: profile?.legal_name ?? "",
    gstin: profile?.gstin ?? "",
    state_code: profile?.state_code ?? "",
    address: profile?.address ?? "",
  };
}

export function normalizeGstin(raw: string | null | undefined): string {
  return normalizeGstinInput(raw);
}

export function gstinStateMismatch(
  gstin: string,
  stateCode: string,
): string | null {
  const normalized = normalizeGstin(gstin);
  if (!normalized || normalized.length < 2 || !stateCode) return null;
  if (normalized.slice(0, 2) !== stateCode) {
    return "GSTIN state code must match the selected GST state.";
  }
  return null;
}

export function validateTaxProfileInput(
  values: TaxProfileValues,
): TaxProfileFieldErrors {
  const errors: TaxProfileFieldErrors = {};
  const legalName = values.legal_name.trim();
  if (legalName.length > 200) {
    errors.legal_name = "Legal name must be 200 characters or fewer.";
  }
  const stateCode = values.state_code.trim();
  if (!stateCode) {
    errors.state_code = "Choose the company GST state.";
  } else if (!STATE_CODES.has(stateCode)) {
    errors.state_code = "Choose a valid GST state code.";
  }
  const gstin = normalizeGstin(values.gstin);
  if (gstin) {
    const gstinError = gstinValidationError(gstin);
    if (gstinError) {
      errors.gstin = gstinError;
    } else if (STATE_CODES.has(stateCode) && gstin.slice(0, 2) !== stateCode) {
      errors.gstin = "GSTIN state code must match the selected GST state.";
    }
  }
  const address = values.address.trim();
  if (address.length > 500) {
    errors.address = "Address must be 500 characters or fewer.";
  }
  return errors;
}

export function taxProfilePayload(values: TaxProfileValues) {
  return {
    legal_name: values.legal_name.trim() || null,
    gstin: normalizeGstin(values.gstin) || null,
    state_code: values.state_code.trim(),
    address: values.address.trim() || null,
  };
}

export function taxProfileFormErrorState(input: {
  code?: string | null;
  message?: string | null;
  fields?: { field: string; message: string }[];
}): TaxProfileFormState {
  const fieldErrors: TaxProfileFieldErrors = {};
  for (const field of input.fields ?? []) {
    const message = (field.message ?? "").trim();
    if (!message) continue;
    if (
      field.field === "legal_name" ||
      field.field === "gstin" ||
      field.field === "state_code" ||
      field.field === "address"
    ) {
      fieldErrors[field.field] = fieldErrors[field.field] ?? message;
    } else {
      fieldErrors.form = fieldErrors.form ?? message;
    }
  }
  if (input.code === "FORBIDDEN") {
    return {
      error: "Your role cannot edit the company tax profile.",
      fieldErrors,
      savedMessage: null,
      profile: null,
    };
  }
  if (Object.keys(fieldErrors).length > 0) {
    return {
      error: fieldErrors.form ?? null,
      fieldErrors,
      savedMessage: null,
      profile: null,
    };
  }
  return {
    error:
      (input.message ?? "").trim() ||
      "The company tax profile could not be saved. Check the fields and try again.",
    fieldErrors,
    savedMessage: null,
    profile: null,
  };
}

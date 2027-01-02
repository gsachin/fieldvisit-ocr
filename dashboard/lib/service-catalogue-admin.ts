// T13/AND-03: admin Service Master field copy, validation and action-state
// mapping. Money stays in integer paise and GST stays in basis points; the
// rupee/percent text fields are converted with the shared material-pricing
// parsers so both masters round the same way.

import type { ServiceCatalogue } from "../domain/types";
import {
  basisPointsToPercentInput,
  parseGstPercentToBasisPoints,
  parseRupeesToPaise,
  paiseToRupeeInput,
} from "./material-pricing";

export const CATALOGUE_CODE_HELP =
  "Permanent identifier shown next to the service in the picker and kept on the quotation line.";
export const CATALOGUE_NAME_HELP =
  "Shown to field engineers in the service picker and copied onto the quotation line description.";
export const CATALOGUE_DESCRIPTION_HELP =
  "Optional detail for this admin list; up to 2000 characters.";
export const CATALOGUE_SAC_HELP =
  "SAC/HSN code copied onto every quotation line for this service (up to 20 characters).";
export const CATALOGUE_CHARGE_HELP =
  "Standard charge in rupees. The server prices every service line from this value; field users never see or enter it.";
export const CATALOGUE_GST_HELP =
  "GST rate applied to service lines. The server fills it from this value; field users never see or enter it.";
export const CATALOGUE_STATUS_HELP =
  "Inactive hides this service from the field app's picker; existing quotation lines keep their snapshot.";

export const MAX_CATALOGUE_CODE_LENGTH = 40;
export const MAX_CATALOGUE_NAME_LENGTH = 200;
export const MAX_CATALOGUE_DESCRIPTION_LENGTH = 2000;
export const MAX_CATALOGUE_SAC_LENGTH = 20;
export const MAX_CATALOGUE_CHARGE_Paise = 1_000_000_000;

export function normalizeCatalogueCode(raw: string): string {
  return (raw ?? "").replace(/\s+/g, " ").trim();
}

export function catalogueCodeError(raw: string): string | null {
  const code = normalizeCatalogueCode(raw);
  if (!code) return "Enter a service code.";
  if (code.length < 2 || code.length > MAX_CATALOGUE_CODE_LENGTH) {
    return "Use 2-40 characters for the service code.";
  }
  return null;
}

function normalizeText(raw: string): string {
  return (raw ?? "").replace(/\s+/g, " ").trim();
}

export type ServiceCatalogueFieldKey =
  | "code"
  | "name"
  | "description"
  | "sac_code"
  | "standard_charge_paise"
  | "gst_rate_bp"
  | "active"
  | "form";

export type ServiceCatalogueFieldErrors = Partial<
  Record<ServiceCatalogueFieldKey, string>
>;

export interface ServiceCatalogueFormState {
  error: string | null;
  fieldErrors: ServiceCatalogueFieldErrors;
  savedMessage: string | null;
  serviceCatalogue: ServiceCatalogue | null;
}

export const INITIAL_SERVICE_CATALOGUE_FORM_STATE: ServiceCatalogueFormState =
  {
    error: null,
    fieldErrors: {},
    savedMessage: null,
    serviceCatalogue: null,
  };

export interface ValidatedServiceCatalogueInput {
  fieldErrors: ServiceCatalogueFieldErrors;
  normalizedCode: string;
  name: string;
  description: string | null;
  sacCode: string | null;
  standardChargePaise: number;
  gstRateBp: number;
}

export function validateServiceCatalogueInput(input: {
  mode: "create" | "update";
  code?: string;
  name: string;
  description: string;
  sacCode: string;
  chargeRupees: string;
  gstPercent: string;
}): ValidatedServiceCatalogueInput {
  const fieldErrors: ServiceCatalogueFieldErrors = {};
  const normalizedCode =
    input.mode === "create"
      ? normalizeCatalogueCode(input.code ?? "")
      : "";
  if (input.mode === "create") {
    const codeProblem = catalogueCodeError(input.code ?? "");
    if (codeProblem) fieldErrors.code = codeProblem;
  }

  const name = normalizeText(input.name);
  if (!name) {
    fieldErrors.name = "Enter a service name.";
  } else if (name.length < 2 || name.length > MAX_CATALOGUE_NAME_LENGTH) {
    fieldErrors.name = "Name must be 2-200 characters.";
  }

  const description = normalizeText(input.description);
  if (description.length > MAX_CATALOGUE_DESCRIPTION_LENGTH) {
    fieldErrors.description =
      "Keep the description to 2000 characters or fewer.";
  }

  const sacCode = normalizeText(input.sacCode);
  if (sacCode.length > MAX_CATALOGUE_SAC_LENGTH) {
    fieldErrors.sac_code = "Keep the SAC/HSN code to 20 characters or fewer.";
  }

  const charge = parseRupeesToPaise(input.chargeRupees);
  if (!charge.ok) {
    fieldErrors.standard_charge_paise = charge.error;
  } else if (charge.value === null) {
    fieldErrors.standard_charge_paise = "Enter a standard charge.";
  } else if (charge.value > MAX_CATALOGUE_CHARGE_Paise) {
    fieldErrors.standard_charge_paise = "The standard charge is too large.";
  }

  const gst = parseGstPercentToBasisPoints(input.gstPercent);
  if (!gst.ok) {
    fieldErrors.gst_rate_bp = gst.error;
  } else if (gst.value === null) {
    fieldErrors.gst_rate_bp = "Enter a GST rate.";
  }

  return {
    fieldErrors,
    normalizedCode,
    name,
    description: description || null,
    sacCode: sacCode || null,
    standardChargePaise: charge.ok ? (charge.value ?? 0) : 0,
    gstRateBp: gst.ok ? (gst.value ?? 0) : 0,
  };
}

export interface ServiceCatalogueValidationSummary {
  count: number;
  title: string;
  detail: string;
  message: string;
}

export function serviceCatalogueValidationSummary(
  errors: Partial<Record<string, string | undefined>>,
): ServiceCatalogueValidationSummary | null {
  const count = Object.entries(errors).filter(
    ([key, value]) => key !== "form" && Boolean(value),
  ).length;
  if (count === 0) return null;
  const fieldWord = count === 1 ? "field" : "fields";
  const needsWord = count === 1 ? "needs" : "need";
  const title = `Changes not saved — ${count} ${fieldWord} ${needsWord} attention.`;
  const detail = `Fix the highlighted ${fieldWord} below and save again. Your other edits are kept.`;
  return { count, title, detail, message: `${title} ${detail}` };
}

export function serviceCatalogueFormErrorState(input: {
  code?: string | null;
  message?: string | null;
  fields?: { field: string; message: string }[];
}): ServiceCatalogueFormState {
  const fieldErrors: ServiceCatalogueFieldErrors = {};
  for (const field of input.fields ?? []) {
    const message = (field.message ?? "").trim();
    if (!message) continue;
    if (
      field.field === "code" ||
      field.field === "name" ||
      field.field === "description" ||
      field.field === "sac_code" ||
      field.field === "standard_charge_paise" ||
      field.field === "gst_rate_bp" ||
      field.field === "active"
    ) {
      fieldErrors[field.field] = fieldErrors[field.field] ?? message;
    } else {
      fieldErrors.form = fieldErrors.form ?? message;
    }
  }
  if (input.code === "SERVICE_CATALOGUE_ALREADY_EXISTS") {
    fieldErrors.code =
      fieldErrors.code ?? "Code already exists — choose another.";
  }
  if (input.code === "NOT_FOUND") {
    return {
      error: "This service no longer exists. Reload the list.",
      fieldErrors,
      savedMessage: null,
      serviceCatalogue: null,
    };
  }
  if (input.code === "FORBIDDEN") {
    return {
      error: "Your role cannot manage the Service Master.",
      fieldErrors,
      savedMessage: null,
      serviceCatalogue: null,
    };
  }
  if (Object.keys(fieldErrors).length > 0) {
    return {
      error: fieldErrors.form ?? null,
      fieldErrors,
      savedMessage: null,
      serviceCatalogue: null,
    };
  }
  return {
    error:
      (input.message ?? "").trim() ||
      "The service could not be saved. Check the fields and try again.",
    fieldErrors,
    savedMessage: null,
    serviceCatalogue: null,
  };
}

export function serviceCatalogueSavedMessage(
  mode: "create" | "update",
  name: string,
): string {
  const label = normalizeText(name) || "Service";
  return `${label} ${mode === "create" ? "created" : "updated"}.`;
}

export function serviceCatalogueDeactivationWarning(): string {
  return CATALOGUE_STATUS_HELP;
}

/** Raw rupee/GST text for the edit form, derived from stored paise/bp. */
export function catalogueChargeInput(
  value: number | null | undefined,
): string {
  return paiseToRupeeInput(value);
}

export function catalogueGstInput(
  value: number | null | undefined,
): string {
  return value === null || value === undefined
    ? ""
    : basisPointsToPercentInput(value);
}

export function serviceCatalogueDirty(input: {
  name: string;
  description: string;
  sacCode: string;
  chargeRupees: string;
  gstPercent: string;
  active: boolean;
  baseline: ServiceCatalogue;
}): boolean {
  const charge = parseRupeesToPaise(input.chargeRupees);
  const gst = parseGstPercentToBasisPoints(input.gstPercent);
  if (normalizeText(input.name) !== input.baseline.name) return true;
  if ((normalizeText(input.description) || null) !== input.baseline.description)
    return true;
  if ((normalizeText(input.sacCode) || null) !== input.baseline.sac_code)
    return true;
  if (!charge.ok || (charge.value ?? null) !== input.baseline.standard_charge_paise)
    return true;
  if (!gst.ok || (gst.value ?? null) !== input.baseline.gst_rate_bp) return true;
  if (input.active !== input.baseline.active) return true;
  return false;
}

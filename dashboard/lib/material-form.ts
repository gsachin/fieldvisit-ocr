// G07 / MDA-144: material create/edit action-state helpers - preserve
// submitted values on server errors, map backend field/duplicate conflict
// payloads to form fields and identify the conflicting material for linking.

import type { MaterialLocationMinimum, MaterialMaster } from "../domain/types";
import {
  LOCATION_MINIMUM_FIELD_PREFIX,
} from "./material-minimums";
import {
  basisPointsToPercentInput,
  paiseToRupeeInput,
} from "./material-pricing";

export type MaterialFieldKey =
  | "code"
  | "name"
  | "unit"
  | "category"
  | "part_number"
  | "barcode"
  | "description"
  | "minimum_level"
  | "default_location_id"
  | "chargeable"
  | "sale_price"
  | "cost_price"
  | "gst_rate_percent"
  | "hsn_sac"
  | "serialised"
  | "image"
  | "location_minimums"
  | "form";

export type MaterialFieldErrors = Partial<Record<MaterialFieldKey, string>>;

export interface MaterialFormValues {
  code: string;
  name: string;
  unit: string;
  category: string;
  part_number: string;
  barcode: string;
  description: string;
  minimum_level: string;
  default_location_id: string;
  serialised: boolean;
  chargeable: boolean;
  sale_price: string;
  cost_price: string;
  gst_rate_percent: string;
  hsn_sac: string;
  location_minimums: Record<string, string>;
}

export interface MaterialConflict {
  field: "code" | "barcode" | "part_number";
  materialId: string | null;
  materialCode: string | null;
}

export interface MaterialFormState {
  error: string | null;
  code: string | null;
  fieldErrors: MaterialFieldErrors;
  values: MaterialFormValues;
  conflict: MaterialConflict | null;
}

export const EMPTY_MATERIAL_FORM_VALUES: MaterialFormValues = {
  code: "",
  name: "",
  unit: "",
  category: "",
  part_number: "",
  barcode: "",
  description: "",
  minimum_level: "",
  default_location_id: "",
  serialised: false,
  chargeable: false,
  sale_price: "",
  cost_price: "",
  gst_rate_percent: "",
  hsn_sac: "",
  location_minimums: {},
};

export const INITIAL_MATERIAL_FORM_STATE: MaterialFormState = {
  error: null,
  code: null,
  fieldErrors: {},
  values: EMPTY_MATERIAL_FORM_VALUES,
  conflict: null,
};

function rawText(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "");
}

function numberInput(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value);
}

export function initialMaterialFormValues(
  material?: MaterialMaster,
  locationMinimums: readonly MaterialLocationMinimum[] = [],
  options: { canViewCost?: boolean } = {},
): MaterialFormValues {
  if (!material) {
    return { ...EMPTY_MATERIAL_FORM_VALUES, location_minimums: {} };
  }
  const location_minimums: Record<string, string> = {};
  for (const item of locationMinimums) {
    location_minimums[item.location_id] = numberInput(item.minimum_level);
  }
  return {
    code: material.code,
    name: material.name,
    unit: material.unit,
    category: material.category ?? "",
    part_number: material.part_number ?? "",
    barcode: material.barcode ?? "",
    description: material.description ?? "",
    minimum_level: numberInput(material.minimum_level),
    default_location_id: material.default_location_id ?? "",
    serialised: material.serialised,
    chargeable: material.chargeable,
    sale_price:
      material.price_visible === false
        ? ""
        : paiseToRupeeInput(material.unit_price_minor),
    cost_price:
      options.canViewCost === false
        ? ""
        : paiseToRupeeInput(material.cost_price_minor),
    gst_rate_percent:
      material.price_visible === false
        ? ""
        : basisPointsToPercentInput(material.gst_rate_bp),
    hsn_sac: material.hsn_sac ?? "",
    location_minimums,
  };
}

export function materialFormValuesFromFormData(
  formData: FormData,
  options: { includeCommercial: boolean; includeCost: boolean },
): MaterialFormValues {
  const location_minimums: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (!key.startsWith(LOCATION_MINIMUM_FIELD_PREFIX)) continue;
    location_minimums[key.slice(LOCATION_MINIMUM_FIELD_PREFIX.length)] =
      typeof value === "string" ? value : "";
  }
  return {
    code: rawText(formData, "code"),
    name: rawText(formData, "name"),
    unit: rawText(formData, "unit"),
    category: rawText(formData, "category"),
    part_number: rawText(formData, "part_number"),
    barcode: rawText(formData, "barcode"),
    description: rawText(formData, "description"),
    minimum_level: rawText(formData, "minimum_level"),
    default_location_id: rawText(formData, "default_location_id"),
    serialised:
      formData.get("serialised") === "on" ||
      formData.get("serialised") === "true",
    chargeable:
      options.includeCommercial && formData.get("chargeable") === "on",
    sale_price: options.includeCommercial ? rawText(formData, "sale_price") : "",
    cost_price:
      options.includeCommercial && options.includeCost
        ? rawText(formData, "cost_price")
        : "",
    gst_rate_percent: options.includeCommercial
      ? rawText(formData, "gst_rate_percent")
      : "",
    hsn_sac: options.includeCommercial ? rawText(formData, "hsn_sac") : "",
    location_minimums,
  };
}

const API_FIELD_KEYS: Record<string, MaterialFieldKey> = {
  code: "code",
  name: "name",
  unit: "unit",
  category: "category",
  part_number: "part_number",
  barcode: "barcode",
  description: "description",
  minimum_level: "minimum_level",
  default_location_id: "default_location_id",
  serialised: "serialised",
  chargeable: "chargeable",
  sale_price: "sale_price",
  unit_price_minor: "sale_price",
  gst_rate_percent: "gst_rate_percent",
  gst_rate_bp: "gst_rate_percent",
  hsn_sac: "hsn_sac",
  cost_price: "cost_price",
  cost_price_minor: "cost_price",
  image: "image",
  location_minimums: "location_minimums",
};

const DUPLICATE_CODE_FIELD: Record<
  string,
  MaterialConflict["field"]
> = {
  MATERIAL_ALREADY_EXISTS: "code",
  BARCODE_DUPLICATE: "barcode",
  PART_NUMBER_DUPLICATE: "part_number",
};

export function normalizeMaterialFieldName(
  field: string,
): MaterialFieldKey | null {
  const leaf = field.split(".").pop() ?? field;
  return API_FIELD_KEYS[leaf] ?? null;
}

export function materialErrorMessage(
  input: {
    code?: string | null;
    message?: string | null;
    fields?: { field: string; message: string }[];
  },
  fallback = "The material could not be saved.",
): string {
  const message = (input.message ?? "").trim();
  const firstFieldMessage =
    input.fields?.find((field) => {
      const name = field.field.split(".").pop() ?? field.field;
      return name !== "existing_material_id" && name !== "existing_material_code";
    })?.message?.trim() ?? "";
  switch (input.code ?? "") {
    case "MATERIAL_ALREADY_EXISTS":
      return firstFieldMessage || "A material with that code already exists.";
    case "BARCODE_DUPLICATE":
      return firstFieldMessage || "Another material already uses that barcode.";
    case "PART_NUMBER_DUPLICATE":
      return (
        firstFieldMessage || "Another material already uses that part number."
      );
    case "MATERIAL_IMAGE_TOO_LARGE":
      return "The image must be 5 MB or smaller.";
    case "MATERIAL_IMAGE_INVALID":
      return "Use a JPEG, PNG or WebP image.";
    case "COMMERCIAL_FIELD_FORBIDDEN":
      return "Only master-data or system admins can edit pricing, cost, chargeability, GST or HSN/SAC.";
    case "LOCATION_ID_REQUIRED":
      return "Choose a stock location from the list. Free-text locations are no longer accepted.";
    case "MATERIAL_UNIT_LOCKED":
      return "Unit cannot change because stock or ledger history exists for this material. Create a new material if the unit is different.";
    case "MATERIAL_SERIALISED_LOCKED":
      return "Serial tracking cannot change while stock, holds or pending movements exist.";
    case "VALIDATION_FAILED":
      return firstFieldMessage || message || fallback;
    case "FORBIDDEN":
      return "Your role cannot edit the material master.";
    default:
      return message || fallback;
  }
}

export function materialFormErrorState(input: {
  code?: string | null;
  message?: string | null;
  fields?: { field: string; message: string }[];
  values: MaterialFormValues;
  fallback?: string;
}): MaterialFormState {
  const fieldErrors: MaterialFieldErrors = {};
  const duplicateField = input.code
    ? DUPLICATE_CODE_FIELD[input.code]
    : undefined;
  let conflict: MaterialConflict | null = duplicateField
    ? { field: duplicateField, materialId: null, materialCode: null }
    : null;

  for (const item of input.fields ?? []) {
    const raw = (item.message ?? "").trim();
    if (!raw) continue;
    const leaf = item.field.split(".").pop() ?? item.field;
    if (leaf === "existing_material_id") {
      if (conflict) conflict = { ...conflict, materialId: raw };
      continue;
    }
    if (leaf === "existing_material_code") {
      if (conflict) conflict = { ...conflict, materialCode: raw };
      continue;
    }
    const key = API_FIELD_KEYS[leaf];
    if (key) {
      fieldErrors[key] = fieldErrors[key] ?? raw;
    } else {
      fieldErrors.form = fieldErrors.form ?? raw;
    }
  }

  if (duplicateField) {
    const fallbackMessage = materialErrorMessage(
      {
        code: input.code,
        message: input.message,
        fields: input.fields,
      },
      input.fallback,
    );
    fieldErrors[duplicateField] =
      fieldErrors[duplicateField] ?? fallbackMessage;
  }
  if (input.code === "LOCATION_INACTIVE") {
    fieldErrors.default_location_id =
      fieldErrors.default_location_id ??
      (input.message?.trim() || "The default stock location is inactive.");
  }
  if (input.code === "MATERIAL_UNIT_LOCKED") {
    fieldErrors.unit =
      fieldErrors.unit ??
      materialErrorMessage(input, "Unit cannot change.");
  }
  if (input.code === "MATERIAL_SERIALISED_LOCKED") {
    fieldErrors.serialised =
      fieldErrors.serialised ??
      materialErrorMessage(input, "Serial tracking cannot change.");
  }
  if (
    input.code === "MATERIAL_IMAGE_TOO_LARGE" ||
    input.code === "MATERIAL_IMAGE_INVALID"
  ) {
    fieldErrors.image =
      fieldErrors.image ?? materialErrorMessage(input, "Invalid image.");
  }

  const hasFieldErrors =
    Object.keys(fieldErrors).filter((key) => key !== "form").length > 0;
  const error = fieldErrors.form
    ? fieldErrors.form
    : conflict || hasFieldErrors
      ? null
      : materialErrorMessage(input, input.fallback ?? "The material could not be saved.");
  return {
    error,
    code: input.code ?? null,
    fieldErrors,
    values: input.values,
    conflict,
  };
}

const MATERIAL_ERROR_ORDER: (keyof MaterialFieldErrors)[] = [
  "code",
  "name",
  "unit",
  "category",
  "part_number",
  "barcode",
  "description",
  "minimum_level",
  "default_location_id",
  "chargeable",
  "sale_price",
  "gst_rate_percent",
  "hsn_sac",
  "cost_price",
  "serialised",
  "image",
  "location_minimums",
  "form",
];

export function firstMaterialErrorKey(
  errors: MaterialFieldErrors,
): MaterialFieldKey | null {
  for (const key of MATERIAL_ERROR_ORDER) {
    if (errors[key]) return key;
  }
  return null;
}

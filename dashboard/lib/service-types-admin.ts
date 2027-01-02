// G11 / MDA-053..057: admin service-type field copy, code normalisation,
// checklist validation/preview and action-state/error mapping.

import type { ServiceType } from "../domain/types";

export const SERVICE_CODE_HELP =
  "Permanent identifier used in tickets and reports; saved lower-case with spaces and hyphens converted to underscores.";
export const SERVICE_LABEL_HELP =
  "Shown to field engineers in the visit-purpose picker.";
export const SERVICE_APPROVAL_HELP =
  "On: new tickets start as Pending approval and wait for a manager. Off: new tickets start Approved — unless an active approval rule still applies.";
export const SERVICE_APPROVAL_RULE_HINT =
  "An active approval rule may still require approval when this is Off.";
export const SERVICE_STATUS_HELP =
  "Inactive hides this service type from the field app's visit-purpose picker; existing tickets keep their service type.";
export const SERVICE_CHECKLIST_HELP =
  "Engineers tick these items before completing a visit. Up to 50 items, 200 characters each.";

export const SERVICE_CODE_RULES = [
  "Saved lower-case; spaces and hyphens become underscores — PM-CT-SCAN becomes pm_ct_scan.",
  "2–40 characters: lower-case letters, digits or underscores; first character is a letter or digit.",
  "The preview updates as you type; the server still checks for duplicates on save.",
] as const;

export const SERVICE_CODE_PATTERN = /^[a-z0-9][a-z0-9_]{1,39}$/;
export const MAX_SERVICE_CHECKLIST_ITEMS = 50;
export const MAX_SERVICE_CHECKLIST_ITEM_LENGTH = 200;

export function normalizeServiceCode(raw: string): string {
  return (raw ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .replace(/-/g, "_")
    .replace(/ /g, "_");
}

export function suggestServiceCode(label: string): string {
  const normalized = normalizeServiceCode(label)
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return normalized;
}

export function serviceCodeError(raw: string): string | null {
  const normalized = normalizeServiceCode(raw);
  if (!normalized) return "Enter a service type code.";
  if (!SERVICE_CODE_PATTERN.test(normalized)) {
    return "Use 2-40 lower-case letters, digits or underscores; spaces and hyphens become underscores.";
  }
  return null;
}

export function normalizeChecklistItem(raw: string): string {
  return (raw ?? "").replace(/\s+/g, " ").trim();
}

export function checklistItemError(
  raw: string,
  index: number,
  all: string[],
): string | null {
  const text = normalizeChecklistItem(raw);
  if (!text) return null;
  if (text.length > MAX_SERVICE_CHECKLIST_ITEM_LENGTH) {
    return "Keep each item to 200 characters or fewer.";
  }
  const firstIndex = all.findIndex(
    (value) => normalizeChecklistItem(value) === text,
  );
  if (firstIndex !== -1 && firstIndex !== index) {
    return "Duplicate item — remove one.";
  }
  return null;
}

export function cleanedChecklist(values: string[]): string[] {
  const cleaned: string[] = [];
  for (const value of values) {
    const text = normalizeChecklistItem(value);
    if (!text) continue;
    if (!cleaned.includes(text)) cleaned.push(text);
  }
  return cleaned;
}

export function checklistPreviewItems(values: string[]): string[] {
  return cleanedChecklist(values);
}

export function serviceApprovalEffectiveHint(requiresApproval: boolean): string {
  return requiresApproval
    ? "Effective for new tickets: Pending approval until a manager decides."
    : "Effective for new tickets: Approved — unless an active approval rule still applies.";
}

export type ServiceTypeFieldKey =
  | "code"
  | "label"
  | "checklist"
  | "active"
  | "requires_approval"
  | "form";

export type ServiceTypeFieldErrors = Partial<
  Record<ServiceTypeFieldKey, string>
>;

export interface ServiceTypeFormState {
  error: string | null;
  fieldErrors: ServiceTypeFieldErrors;
  savedMessage: string | null;
  serviceType: ServiceType | null;
}

export const INITIAL_SERVICE_TYPE_FORM_STATE: ServiceTypeFormState = {
  error: null,
  fieldErrors: {},
  savedMessage: null,
  serviceType: null,
};

export function validateServiceTypeInput(input: {
  mode: "create" | "update";
  code?: string;
  label: string;
  checklist: string[];
}): {
  fieldErrors: ServiceTypeFieldErrors;
  cleanedChecklist: string[];
  normalizedCode: string;
} {
  const fieldErrors: ServiceTypeFieldErrors = {};
  const normalizedCode =
    input.mode === "create" ? normalizeServiceCode(input.code ?? "") : "";
  if (input.mode === "create") {
    const codeProblem = serviceCodeError(input.code ?? "");
    if (codeProblem) fieldErrors.code = codeProblem;
  }
  const label = normalizeChecklistItem(input.label);
  if (!label) {
    fieldErrors.label = "Enter a service type label.";
  } else if (label.length < 2 || label.length > 120) {
    fieldErrors.label = "Label must be 2-120 characters.";
  }

  const nonEmpty = input.checklist
    .map((value) => normalizeChecklistItem(value))
    .filter(Boolean);
  if (nonEmpty.length > MAX_SERVICE_CHECKLIST_ITEMS) {
    fieldErrors.checklist = "Keep 50 checklist items or fewer.";
  } else {
    for (let index = 0; index < input.checklist.length; index += 1) {
      const problem = checklistItemError(
        input.checklist[index] ?? "",
        index,
        input.checklist,
      );
      if (problem) {
        fieldErrors.checklist = problem;
        break;
      }
    }
  }
  return {
    fieldErrors,
    cleanedChecklist: cleanedChecklist(input.checklist),
    normalizedCode,
  };
}

export interface ServiceTypeValidationSummary {
  count: number;
  title: string;
  detail: string;
  message: string;
}

export function serviceTypeValidationSummary(
  errors: Partial<Record<string, string | undefined>>,
): ServiceTypeValidationSummary | null {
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

export function serviceTypeFormErrorState(input: {
  code?: string | null;
  message?: string | null;
  fields?: { field: string; message: string }[];
}): ServiceTypeFormState {
  const fieldErrors: ServiceTypeFieldErrors = {};
  for (const field of input.fields ?? []) {
    const message = (field.message ?? "").trim();
    if (!message) continue;
    if (
      field.field === "code" ||
      field.field === "label" ||
      field.field === "checklist" ||
      field.field === "active" ||
      field.field === "requires_approval"
    ) {
      fieldErrors[field.field] = fieldErrors[field.field] ?? message;
    } else {
      fieldErrors.form = fieldErrors.form ?? message;
    }
  }
  if (input.code === "SERVICE_TYPE_ALREADY_EXISTS") {
    fieldErrors.code =
      fieldErrors.code ?? "Code already exists — choose another.";
  }
  if (input.code === "NOT_FOUND") {
    return {
      error: "This service type no longer exists. Reload the list.",
      fieldErrors,
      savedMessage: null,
      serviceType: null,
    };
  }
  if (input.code === "FORBIDDEN") {
    return {
      error: "Your role cannot manage service types.",
      fieldErrors,
      savedMessage: null,
      serviceType: null,
    };
  }
  if (Object.keys(fieldErrors).length > 0) {
    return {
      error: fieldErrors.form ?? null,
      fieldErrors,
      savedMessage: null,
      serviceType: null,
    };
  }
  return {
    error:
      (input.message ?? "").trim() ||
      "The service type could not be saved. Check the fields and try again.",
    fieldErrors,
    savedMessage: null,
    serviceType: null,
  };
}

export function serviceTypeSavedMessage(
  mode: "create" | "update",
  label: string,
): string {
  const name = normalizeChecklistItem(label) || "Service type";
  return `${name} ${mode === "create" ? "created" : "updated"}.`;
}

export function serviceTypeDeactivationWarning(): string {
  return `${SERVICE_STATUS_HELP}`;
}

export function serviceTypeChecklistFromFormData(formData: FormData): string[] {
  const values = formData.getAll("checklist").map((value) => String(value));
  if (values.length === 1 && values[0].includes("\n")) {
    return values[0].split("\n");
  }
  return values;
}

export function serviceTypeDirty(input: {
  label: string;
  active: boolean;
  requiresApproval: boolean;
  checklist: string[];
  baseline: Pick<ServiceType, "label" | "active" | "requires_approval" | "checklist">;
}): boolean {
  if (normalizeChecklistItem(input.label) !== input.baseline.label) return true;
  if (input.active !== input.baseline.active) return true;
  if (input.requiresApproval !== input.baseline.requires_approval) return true;
  const current = cleanedChecklist(input.checklist);
  const baseline = cleanedChecklist(input.baseline.checklist);
  if (current.length !== baseline.length) return true;
  return current.some((item, index) => item !== baseline[index]);
}

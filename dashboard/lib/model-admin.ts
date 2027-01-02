// G11 / MDA-037..041: admin models list filters, field consequence copy,
// validation and action-state/error mapping.

import type { Model } from "../domain/types";

export const MODEL_CODE_HELP =
  "Permanent identifier; appears as Name · Code in pickers and cannot be edited later.";
export const MODEL_BRAND_HELP =
  "Used as equipment Make when linking when Make is blank; an existing Make is kept.";
export const MODEL_STATUS_HELP =
  "Inactive hides this model from equipment entry and the model-review link picker; existing equipment stays linked.";
export const MODEL_PUBLISH_HELP =
  "Saves the flag and description for the website catalogue; the public catalogue is not live yet.";
export const MODEL_FAMILY_HELP =
  "Optional grouping shown in admin lists and pickers.";
export const MODEL_DESCRIPTION_MAX = 2000;
export const MODEL_PUBLICATION_ERROR =
  "An inactive model cannot be published to the website. Unpublish it or keep it active.";

export type ModelListTab = "all" | "active" | "inactive" | "published";

export const MODEL_LIST_TABS: { value: ModelListTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "published", label: "Published" },
];

export interface ModelListFilters {
  q: string;
  tab: ModelListTab;
}

export function isModelListTab(value: string): value is ModelListTab {
  return MODEL_LIST_TABS.some((tab) => tab.value === value);
}

export function parseModelListFilters(input: {
  q?: string;
  tab?: string;
}): { filters: ModelListFilters; query: string; error: string | null } {
  const q = (input.q ?? "").trim().slice(0, 200);
  const rawTab = (input.tab ?? "").trim();
  const tab = isModelListTab(rawTab) ? rawTab : "all";
  const error =
    rawTab && !isModelListTab(rawTab)
      ? "Choose a valid model filter."
      : null;
  const params = new URLSearchParams({ limit: "200" });
  if (q) params.set("q", q);
  if (tab === "all") {
    params.set("include_inactive", "true");
  } else if (tab === "active") {
    params.set("active", "true");
  } else if (tab === "inactive") {
    params.set("active", "false");
    params.set("include_inactive", "true");
  } else {
    params.set("include_inactive", "true");
    params.set("website_published", "true");
  }
  return { filters: { q, tab }, query: params.toString(), error };
}

export function buildModelListHref(
  filters: ModelListFilters,
  overrides: Partial<ModelListFilters> = {},
): string {
  const merged = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (merged.q) params.set("q", merged.q);
  if (merged.tab && merged.tab !== "all") params.set("tab", merged.tab);
  const query = params.toString();
  return query ? `/admin/models?${query}` : "/admin/models";
}

export function parseModelEditorId(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  return /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : "";
}

/** Preserve list filters while opening/closing the single inline editor. */
export function buildModelEditorHref(
  filters: ModelListFilters,
  editId: string | null,
): string {
  const base = buildModelListHref(filters);
  if (!editId) return base;
  const params = new URLSearchParams(base.split("?")[1] ?? "");
  params.set("edit", editId);
  return `/admin/models?${params.toString()}#model-${editId}`;
}

export function modelPublicationWarning(
  active: boolean,
  websitePublished: boolean,
): string | null {
  return !active && websitePublished ? MODEL_PUBLICATION_ERROR : null;
}

export function modelPublishedLabel(published: boolean): string {
  return published ? "Published" : "Not published";
}

export type ModelFieldKey =
  | "product_code"
  | "name"
  | "brand"
  | "family"
  | "public_description"
  | "active"
  | "website_published"
  | "form";

export type ModelFieldErrors = Partial<Record<ModelFieldKey, string>>;

export interface ModelFormState {
  error: string | null;
  fieldErrors: ModelFieldErrors;
  savedMessage: string | null;
  model: Model | null;
}

export const INITIAL_MODEL_FORM_STATE: ModelFormState = {
  error: null,
  fieldErrors: {},
  savedMessage: null,
  model: null,
};

export function validateModelInput(input: {
  mode: "create" | "update";
  product_code?: string;
  name: string;
  brand?: string;
  family?: string;
  public_description?: string;
  active?: boolean;
  website_published?: boolean;
}): ModelFieldErrors {
  const errors: ModelFieldErrors = {};
  if (input.mode === "create") {
    const code = (input.product_code ?? "").trim();
    if (!code) {
      errors.product_code = "Enter a product code.";
    } else if (code.length > 80) {
      errors.product_code = "Product code must be 80 characters or fewer.";
    }
  }
  const name = (input.name ?? "").trim();
  if (!name) {
    errors.name = "Enter the model name.";
  } else if (name.length > 200) {
    errors.name = "Model name must be 200 characters or fewer.";
  }
  if ((input.brand ?? "").trim().length > 120) {
    errors.brand = "Brand must be 120 characters or fewer.";
  }
  if ((input.family ?? "").trim().length > 120) {
    errors.family = "Family must be 120 characters or fewer.";
  }
  if ((input.public_description ?? "").length > MODEL_DESCRIPTION_MAX) {
    errors.public_description = `Public description must be ${MODEL_DESCRIPTION_MAX} characters or fewer.`;
  }
  if (input.active === false && input.website_published === true) {
    errors.website_published = MODEL_PUBLICATION_ERROR;
  }
  return errors;
}

export interface ModelValidationSummary {
  count: number;
  title: string;
  detail: string;
  message: string;
}

export function modelValidationSummary(
  errors: Partial<Record<string, string | undefined>>,
): ModelValidationSummary | null {
  const entries = Object.entries(errors).filter(
    ([key, value]) => key !== "form" && Boolean(value),
  );
  if (entries.length === 0) return null;
  const count = entries.length;
  const fieldWord = count === 1 ? "field" : "fields";
  const needsWord = count === 1 ? "needs" : "need";
  const title = `Changes not saved — ${count} ${fieldWord} ${needsWord} attention.`;
  const detail =
    count === 1 && entries[0][0] === "website_published"
      ? "Unpublish the website flag or keep the model active, then save again."
      : `Fix the highlighted ${fieldWord} below and save again. Your other edits are kept.`;
  return { count, title, detail, message: `${title} ${detail}` };
}

export function modelFormErrorState(input: {
  code?: string | null;
  message?: string | null;
  fields?: { field: string; message: string }[];
}): ModelFormState {
  const fieldErrors: ModelFieldErrors = {};
  for (const field of input.fields ?? []) {
    const message = (field.message ?? "").trim();
    if (!message) continue;
    if (
      field.field === "product_code" ||
      field.field === "name" ||
      field.field === "brand" ||
      field.field === "family" ||
      field.field === "public_description" ||
      field.field === "active" ||
      field.field === "website_published"
    ) {
      fieldErrors[field.field] = fieldErrors[field.field] ?? message;
    } else {
      fieldErrors.form = fieldErrors.form ?? message;
    }
  }
  if (input.code === "MODEL_ALREADY_EXISTS") {
    fieldErrors.product_code =
      fieldErrors.product_code ??
      "A model with this product code already exists.";
  }
  if (input.code === "FORBIDDEN") {
    return {
      error: "Your role cannot manage catalogue models.",
      fieldErrors,
      savedMessage: null,
      model: null,
    };
  }
  if (Object.keys(fieldErrors).length > 0) {
    return {
      error: fieldErrors.form ?? null,
      fieldErrors,
      savedMessage: null,
      model: null,
    };
  }
  return {
    error:
      (input.message ?? "").trim() ||
      "The model could not be saved. Check the fields and try again.",
    fieldErrors,
    savedMessage: null,
    model: null,
  };
}

export function modelSavedMessage(mode: "create" | "update", name: string): string {
  const label = name.trim() || "Model";
  return `${label} ${mode === "create" ? "created" : "updated"}.`;
}

export function modelUsageLabel(count: number | null | undefined): string {
  const value = Math.max(0, Number(count ?? 0));
  return `Used by ${value} equipment record${value === 1 ? "" : "s"}`;
}

export function modelDeactivationWarning(model: Model): string {
  return `${MODEL_STATUS_HELP} ${modelUsageLabel(
    model.equipment_usage_count,
  )}.`;
}

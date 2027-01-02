// MW-12: pure helpers for the /admin/import page, upload form validation,
// status/dataset labels and backend error mapping.

import type { ImportBatch, ImportError, ImportPreviewRow } from "../domain/types";

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const IMPORT_MAX_ROWS = 5000;

export type ImportDataset = "materials" | "opening_stock";

export const IMPORT_DATASETS: {
  value: ImportDataset;
  label: string;
  description: string;
  templateHref: string;
}[] = [
  {
    value: "materials",
    label: "Materials & prices",
    description:
      "Create new materials (create_only) or update existing materials by code (upsert) with pricing, GST, chargeability, cost, minimum level and default location.",
    templateHref: "/api/imports/templates/materials",
  },
  {
    value: "opening_stock",
    label: "Opening stock",
    description:
      "Post direct opening stock for existing materials at existing active locations. Each material/location pair can only be opened once and cannot have prior movements or pending proposals.",
    templateHref: "/api/imports/templates/opening_stock",
  },
];

export function isImportDataset(value: string | undefined): value is ImportDataset {
  return value === "materials" || value === "opening_stock";
}

export function importDatasetLabel(dataset: string): string {
  return (
    IMPORT_DATASETS.find((item) => item.value === dataset)?.label ?? dataset
  );
}

export function importModeLabel(dataset: string, mode: string): string {
  if (dataset === "opening_stock") return "Create opening stock";
  if (mode === "upsert") return "Upsert by code";
  return "Create only";
}

export function importBatchOpenLabel(batch: {
  status: string;
  error_count: number;
}): string {
  if (batch.status === "validated") {
    return batch.error_count > 0 ? "Review errors" : "Review & confirm";
  }
  if (batch.status === "queued" || batch.status === "running") {
    return "View progress";
  }
  if (batch.status === "completed") return "View result";
  if (batch.status === "failed") return "Retry import";
  return "Open batch";
}

export function importStatusLabel(status: string): string {
  switch (status) {
    case "validated":
      return "Validated";
    case "queued":
      return "Queued";
    case "running":
      return "Running";
    case "completed":
      return "Completed";
    case "failed":
      return "Failed";
    case "cancelled":
      return "Cancelled";
    default:
      return status;
  }
}

export function importActionLabel(action: string): string {
  switch (action) {
    case "created":
      return "Created";
    case "updated":
      return "Updated";
    case "opening_posted":
      return "Opening posted";
    case "skipped":
      return "Skipped";
    case "create":
      return "Create";
    case "update":
      return "Update";
    case "opening":
      return "Opening stock";
    default:
      return action;
  }
}

export interface ImportActionState {
  error: string | null;
  code: string | null;
}

export const INITIAL_IMPORT_ACTION_STATE: ImportActionState = {
  error: null,
  code: null,
};

export function validateImportFileSelection(file: {
  name: string;
  size: number;
}): string | null {
  if (!file.name) return "Choose a CSV file to upload.";
  if (!file.name.toLowerCase().endsWith(".csv")) {
    return "Upload a .csv file (UTF-8, comma-separated).";
  }
  if (file.size <= 0) return "The CSV file is empty.";
  if (file.size > IMPORT_MAX_BYTES) {
    return "The file must be 5 MB or smaller.";
  }
  return null;
}

export function importErrorMessage(
  code: string | null | undefined,
  message?: string | null,
): string {
  switch (code ?? "UNKNOWN") {
    case "IMPORT_FILE_TOO_LARGE":
      return "The file is larger than 5 MB. Split the file into smaller batches and upload again.";
    case "IMPORT_TOO_MANY_ROWS":
      return message ?? `The file has more than ${IMPORT_MAX_ROWS} rows. Split it into batches of 5,000 rows or fewer.`;
    case "IMPORT_FILE_INVALID":
      return message ?? "Upload a valid UTF-8 .csv file (comma-separated).";
    case "IMPORT_FILE_EMPTY":
      return message ?? "The CSV file is empty or has no data rows.";
    case "IMPORT_DATASET_INVALID":
    case "IMPORT_MODE_INVALID":
      return message ?? "Choose a valid dataset and import mode.";
    case "IMPORT_HAS_ERRORS":
      return "This batch has validation errors. Fix the CSV and upload a new batch — nothing was applied.";
    case "IMPORT_ALREADY_APPLIED":
      return "This batch was already applied. Refresh to see its result; upload a new batch for further changes.";
    case "IMPORT_IN_PROGRESS":
      return "This batch is already being applied. Wait for it to finish.";
    case "IMPORT_APPLY_FAILED":
      return message ?? "The import failed and was rolled back. No rows were applied; retry the same batch.";
    case "IMPORT_NOT_FOUND":
      return "That import batch was not found. Upload the file again.";
    case "FORBIDDEN":
      return "Your role cannot run bulk imports. Ask a master-data or system admin.";
    case "SESSION_INVALID":
    case "ACTOR_REQUIRED":
    case "UNAUTHORIZED":
      return "Your session has expired or could not be verified. Sign in again to continue.";
    default:
      return message ?? "The import request could not be completed.";
  }
}

export function importConfirmSummary(
  dataset: string,
  counts: { create: number; update: number; skip: number },
): string {
  if (dataset === "opening_stock") {
    return `Posts opening stock for ${counts.create} material-location pair${
      counts.create === 1 ? "" : "s"
    }. This cannot be undone automatically.`;
  }
  const parts: string[] = [];
  if (counts.create > 0) {
    parts.push(
      `Creates ${counts.create} material${counts.create === 1 ? "" : "s"}`,
    );
  }
  if (counts.update > 0) {
    parts.push(
      `updates ${counts.update} existing material${
        counts.update === 1 ? "" : "s"
      }`,
    );
  }
  if (counts.skip > 0) {
    parts.push(
      `skips ${counts.skip} unchanged material${counts.skip === 1 ? "" : "s"}`,
    );
  }
  const summary = parts.length > 0 ? parts.join(", ") : "No changes to apply";
  return `${summary}. This cannot be undone automatically.`;
}


// --- G07 P2 import workflow, guide, error help and opening totals ----------

export const IMPORT_WORKFLOW_STEPS = [
  {
    number: 1,
    label: "Choose dataset",
    detail: "Pick Materials & prices or Opening stock.",
  },
  {
    number: 2,
    label: "Download & fill template",
    detail: "Use the exact CSV header and UTF-8 comma-separated format.",
  },
  {
    number: 3,
    label: "Upload & validate",
    detail: "Dry-run validates every row; nothing changes yet.",
  },
  {
    number: 4,
    label: "Review errors / preview",
    detail: "Fix the original CSV and upload again while errors remain.",
  },
  {
    number: 5,
    label: "Confirm",
    detail: "One all-or-nothing transaction with no automatic undo.",
  },
  {
    number: 6,
    label: "Results",
    detail: "Download result or error report CSV and verify records.",
  },
] as const;

export function importPrerequisiteNotice(dataset: ImportDataset): string {
  if (dataset === "opening_stock") {
    return "Prerequisite: opening-stock rows need existing active materials and existing active stock locations. Each material/location pair can be opened only once, with no prior movements or pending proposals.";
  }
  return "Prerequisite: choose create_only to add new material codes, or upsert to update existing codes; default_location_code must refer to an existing active stock location when supplied.";
}

export interface ImportFieldGuideRow {
  column: string;
  required: string;
  rules: string;
  example: string;
}

export const IMPORT_FIELD_GUIDES: Record<ImportDataset, ImportFieldGuideRow[]> = {
  materials: [
    { column: "code", required: "Required", rules: "Unique material code, max 80 characters; existing codes fail create_only.", example: "FIL-001" },
    { column: "name", required: "Required", rules: "Material name.", example: "CT Filter" },
    { column: "unit", required: "Required", rules: "Unit such as pcs, box or kit.", example: "pcs" },
    { column: "description", required: "Optional", rules: "Free-text description.", example: "Reusable CT filter" },
    { column: "category", required: "Optional", rules: "Category label.", example: "Filters" },
    { column: "part_number", required: "Optional", rules: "Unique part number when supplied.", example: "PN-104" },
    { column: "barcode", required: "Optional", rules: "Unique barcode when supplied.", example: "8901234567890" },
    { column: "hsn_sac", required: "Optional", rules: "HSN/SAC code.", example: "90229090" },
    { column: "gst_rate_percent", required: "Optional", rules: "GST rate 0-100 (for example 18).", example: "18" },
    { column: "sale_price_inr", required: "Optional", rules: "Non-negative sale price in rupees.", example: "1250.00" },
    { column: "chargeable", required: "Optional", rules: "true or false (default false).", example: "true" },
    { column: "cost_price_inr", required: "Optional", rules: "Non-negative cost price in rupees.", example: "900.00" },
    { column: "minimum_level", required: "Optional", rules: "Non-negative stock threshold.", example: "5" },
    { column: "default_location_code", required: "Optional", rules: "Existing active stock location code.", example: "STORE-MAIN" },
    { column: "serialised", required: "Optional", rules: "true or false; locked after stock movements.", example: "false" },
    { column: "active", required: "Optional", rules: "true or false (default true).", example: "true" },
  ],
  opening_stock: [
    { column: "material_code", required: "Required", rules: "Existing active material code.", example: "FIL-001" },
    { column: "location_code", required: "Required", rules: "Existing active stock location code.", example: "STORE-MAIN" },
    { column: "quantity", required: "Required", rules: "Positive number; serialised materials need one row per unit/serial if supported.", example: "10" },
    { column: "condition", required: "Optional", rules: "new or used (default new).", example: "new" },
    { column: "reason", required: "Optional", rules: "Reason text; default Opening stock import when supplied blank.", example: "Opening stock import" },
    { column: "received_cost_inr", required: "Optional", rules: "Non-negative cost in rupees.", example: "900.00" },
  ],
};

export const IMPORT_ERROR_HELP: Record<string, string> = {
  IMPORT_ROW_INVALID:
    "A cell is missing or invalid for its column. Compare the row against the field guide, fix the original CSV and upload a new file.",
  IMPORT_HEADER_INVALID:
    "The CSV header does not exactly match the template. Download the template and keep the exact column names and order.",
  IMPORT_DUPLICATE_KEY:
    "The same material/location pair appears more than once. Keep one row per pair and upload again.",
  MATERIAL_NOT_FOUND:
    "The material_code does not exist yet. Import or create the material first, then upload opening stock.",
  MATERIAL_INACTIVE:
    "The material is inactive. Reactivate it before importing or updating it.",
  MATERIAL_ALREADY_EXISTS:
    "The code already exists (or is duplicated in the file). Use upsert mode for existing codes or correct the duplicate.",
  MATERIAL_UNIT_LOCKED:
    "The unit cannot be changed after movements exist for this material. Leave the existing unit unchanged.",
  MATERIAL_SERIALISED_LOCKED:
    "The serialised flag cannot be changed after movements exist. Leave it unchanged or use the correct material.",
  PART_NUMBER_DUPLICATE:
    "The part number is already assigned to another material. Use a unique part number or clear it.",
  BARCODE_DUPLICATE:
    "The barcode is already assigned to another material or repeats in the file. Use a unique barcode.",
  LOCATION_UNKNOWN:
    "The location code was not found. Create/activate the stock location or correct the code.",
  LOCATION_INACTIVE:
    "The stock location is inactive. Choose an active location or reactivate it first.",
  OPENING_STOCK_ALREADY_POSTED:
    "Opening stock was already posted for this material/location, or a movement/proposal exists. Use an adjustment or supplier receipt instead.",
  IMPORT_FILE_TOO_LARGE: "The file is larger than 5 MB. Split it into smaller files and upload each separately.",
  IMPORT_TOO_MANY_ROWS: "The file has more than 5,000 rows. Split it into batches of 5,000 rows or fewer.",
  IMPORT_FILE_EMPTY: "The file has no data rows. Add rows and upload again.",
  IMPORT_FILE_INVALID: "The file is not valid UTF-8 CSV. Save as UTF-8 comma-separated CSV and upload again.",
  IMPORT_NOT_FOUND: "The batch was not found. Upload the file again.",
};

export function importErrorHelp(code: string): string {
  return (
    IMPORT_ERROR_HELP[code] ??
    "Fix the row in the original CSV, download a fresh template if needed, and upload a new file."
  );
}

export interface ImportErrorGroup {
  code: string;
  count: number;
  help: string;
}

export function groupImportErrors(errors: ImportError[]): ImportErrorGroup[] {
  const counts = new Map<string, number>();
  for (const error of errors) {
    counts.set(error.code, (counts.get(error.code) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([code, count]) => ({ code, count, help: importErrorHelp(code) }))
    .sort((left, right) => right.count - left.count || left.code.localeCompare(right.code));
}

export interface OpeningStockLocationTotal {
  locationCode: string;
  entries: number;
  quantities: { unit: string; quantity: number }[];
}

export function openingStockLocationTotals(
  rows: ImportPreviewRow[],
): OpeningStockLocationTotal[] {
  const byLocation = new Map<
    string,
    { entries: number; units: Map<string, number> }
  >();
  for (const row of rows) {
    const location = (row.location_code ?? "Unspecified").trim() || "Unspecified";
    const bucket =
      byLocation.get(location) ?? { entries: 0, units: new Map<string, number>() };
    bucket.entries += 1;
    const unit = (row.unit ?? "units").trim() || "units";
    const quantity = Number(row.quantity ?? 0);
    if (Number.isFinite(quantity)) {
      bucket.units.set(unit, (bucket.units.get(unit) ?? 0) + quantity);
    }
    byLocation.set(location, bucket);
  }
  return Array.from(byLocation.entries())
    .map(([locationCode, bucket]) => ({
      locationCode,
      entries: bucket.entries,
      quantities: Array.from(bucket.units.entries())
        .map(([unit, quantity]) => ({
          unit,
          quantity: Number(quantity.toFixed(3)),
        }))
        .sort((left, right) => left.unit.localeCompare(right.unit)),
    }))
    .sort((left, right) => left.locationCode.localeCompare(right.locationCode));
}

export function formatOpeningLocationTotals(totals: OpeningStockLocationTotal[]): string {
  if (totals.length === 0) return "No opening stock rows to preview.";
  return totals
    .map((total) => {
      const quantities = total.quantities
        .map((entry) => `${entry.quantity} ${entry.unit}`)
        .join(" + ");
      return `${total.locationCode}: ${total.entries} entr${
        total.entries === 1 ? "y" : "ies"
      }${quantities ? ` · ${quantities}` : ""}`;
    })
    .join("; ");
}

// --- Flow 08 rows 68-71: import stepper, summary cards and error repair table ---

export type ImportStepState = "done" | "active" | "error" | "pending";

export interface ImportStepperStep {
  number: number;
  label: string;
  state: ImportStepState;
}

export function importStepperSteps(
  batch?: Pick<ImportBatch, "status" | "error_count"> | null,
): ImportStepperStep[] {
  if (!batch) {
    return [
      { number: 1, label: "Upload CSV", state: "active" },
      { number: 2, label: "Dry run", state: "pending" },
      { number: 3, label: "Confirm import", state: "pending" },
      { number: 4, label: "Result", state: "pending" },
    ];
  }
  const errors = Math.max(0, batch.error_count);
  const errorLabel = `Dry run — ${errors} error${errors === 1 ? "" : "s"} found`;
  if (batch.status === "validated") {
    if (errors > 0) {
      return [
        { number: 1, label: "Upload CSV", state: "done" },
        { number: 2, label: errorLabel, state: "error" },
        { number: 3, label: "Confirm import", state: "pending" },
        { number: 4, label: "Result", state: "pending" },
      ];
    }
    return [
      { number: 1, label: "Upload CSV", state: "done" },
      { number: 2, label: "Dry run — no errors", state: "done" },
      { number: 3, label: "Confirm import", state: "active" },
      { number: 4, label: "Result", state: "pending" },
    ];
  }
  if (batch.status === "queued" || batch.status === "running") {
    return [
      { number: 1, label: "Upload CSV", state: "done" },
      { number: 2, label: "Dry run — no errors", state: "done" },
      { number: 3, label: "Confirm import", state: "active" },
      { number: 4, label: "Result", state: "pending" },
    ];
  }
  if (batch.status === "completed") {
    return [
      { number: 1, label: "Upload CSV", state: "done" },
      { number: 2, label: errorLabel, state: errors > 0 ? "error" : "done" },
      { number: 3, label: "Confirm import", state: "done" },
      { number: 4, label: "Result", state: "done" },
    ];
  }
  if (batch.status === "failed") {
    return [
      { number: 1, label: "Upload CSV", state: "done" },
      { number: 2, label: errorLabel, state: "done" },
      { number: 3, label: "Confirm import", state: "error" },
      { number: 4, label: "Result", state: "active" },
    ];
  }
  return [
    { number: 1, label: "Upload CSV", state: "done" },
    { number: 2, label: errorLabel, state: "done" },
    { number: 3, label: "Confirm import", state: "pending" },
    { number: 4, label: "Result", state: "pending" },
  ];
}

export interface ImportBatchCounts {
  total: number;
  valid: number;
  errors: number;
}

export function importBatchCounts(
  batch: Pick<ImportBatch, "row_count" | "error_count">,
): ImportBatchCounts {
  const total = Math.max(0, batch.row_count);
  const errors = Math.max(0, batch.error_count);
  return { total, valid: Math.max(0, total - errors), errors };
}

export function importBlockedBanner(errorCount: number): string | null {
  if (errorCount <= 0) return null;
  return `Import blocked until the ${errorCount} error row${
    errorCount === 1 ? " is" : "s are"
  } fixed. Correct the CSV and upload it again — no rows have been imported yet.`;
}

export interface ImportErrorRowView {
  row: number;
  code: string;
  problem: string;
  howToFix: string;
}

export function importErrorRowView(
  error: ImportError,
  preview: ImportPreviewRow[] = [],
): ImportErrorRowView {
  const previewRow = preview.find((item) => item.line === error.line);
  const code =
    previewRow?.material_code?.trim() ||
    error.value?.trim() ||
    error.column ||
    "—";
  const detail =
    error.value && error.value !== code ? ` (value: ${error.value})` : "";
  return {
    row: error.line,
    code,
    problem: `${error.message}${detail} [${error.column}]`,
    howToFix: `How to fix: ${importErrorHelp(error.code)}`,
  };
}

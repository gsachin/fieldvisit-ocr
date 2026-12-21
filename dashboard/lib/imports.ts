// MW-12: pure helpers for the /admin/import page, upload form validation,
// status/dataset labels and backend error mapping.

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

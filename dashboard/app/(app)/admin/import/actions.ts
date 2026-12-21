"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost, apiUploadForm } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import type { ImportBatch } from "@/domain/types";
import {
  INITIAL_IMPORT_ACTION_STATE,
  importErrorMessage,
  validateImportFileSelection,
  type ImportActionState,
} from "@/lib/imports";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function failure(error: string, code: string): ImportActionState {
  return { ...INITIAL_IMPORT_ACTION_STATE, error, code };
}

function failureFromError(error: unknown): ImportActionState {
  if (error instanceof ApiError) {
    return failure(importErrorMessage(error.code, error.message), error.code);
  }
  return failure(importErrorMessage("UNKNOWN"), "UNKNOWN");
}

export async function dryRunImportAction(
  _previousState: ImportActionState,
  formData: FormData,
): Promise<ImportActionState> {
  const session = await requireRole(MASTER_DATA_ROLES);
  const dataset = text(formData, "dataset");
  const file = formData.get("file");
  if (!(file instanceof File) || !file.name) {
    return failure("Choose a CSV file to upload.", "IMPORT_FILE_EMPTY");
  }
  const fileError = validateImportFileSelection({
    name: file.name,
    size: file.size,
  });
  if (fileError) {
    return failure(fileError, "VALIDATION_FAILED");
  }
  const mode =
    dataset === "opening_stock"
      ? "create_only"
      : text(formData, "mode") || "create_only";

  const body = new FormData();
  body.append("dataset", dataset);
  body.append("mode", mode);
  body.append("file", file, file.name || "import.csv");

  let batch: ImportBatch;
  try {
    batch = await apiUploadForm<ImportBatch>(
      "/v1/imports/dry-run",
      body,
      session.phone,
    );
  } catch (error) {
    return failureFromError(error);
  }

  revalidatePath("/admin/import");
  redirect(
    `/admin/import?dataset=${encodeURIComponent(
      batch.dataset,
    )}&batch_id=${encodeURIComponent(batch.id)}`,
  );
}

export async function confirmImportAction(
  _previousState: ImportActionState,
  formData: FormData,
): Promise<ImportActionState> {
  const session = await requireRole(MASTER_DATA_ROLES);
  const batchId = text(formData, "batchId");
  const dataset = text(formData, "dataset");
  if (!batchId) {
    return failure("The import batch was not specified.", "VALIDATION_FAILED");
  }
  const suppliedKey = text(formData, "idempotencyKey");
  if (suppliedKey.length > 128) {
    return failure(
      "The form key was too long. Reload the page and try again.",
      "VALIDATION_FAILED",
    );
  }
  const idempotencyKey = suppliedKey || crypto.randomUUID();

  let batch: ImportBatch;
  try {
    batch = await apiPost<ImportBatch>(
      `/v1/imports/${encodeURIComponent(batchId)}/confirm`,
      {},
      session.phone,
      idempotencyKey,
    );
  } catch (error) {
    return failureFromError(error);
  }

  revalidatePath("/admin/import");
  redirect(
    `/admin/import?dataset=${encodeURIComponent(
      batch.dataset || dataset,
    )}&batch_id=${encodeURIComponent(batch.id)}&confirmed=1`,
  );
}

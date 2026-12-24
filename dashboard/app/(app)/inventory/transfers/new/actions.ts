"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiGet, apiPost } from "@/infrastructure/api";
import { TRANSFER_ROLES, requireRole } from "@/infrastructure/auth";
import type {
  AvailabilityList,
  MaterialMasterList,
  StockTransfer,
} from "@/domain/types";
import {
  INITIAL_TRANSFER_ACTION_STATE,
  transferErrorMapping,
  validateTransferDraft,
  type TransferActionState,
  type TransferLineInput,
} from "@/lib/transfers";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function dispatchTransferAction(
  _previousState: TransferActionState,
  formData: FormData,
): Promise<TransferActionState> {
  const session = await requireRole(TRANSFER_ROLES);
  const sourceId = text(formData, "sourceId");
  const destinationId = text(formData, "destinationId");
  const reason = text(formData, "reason");
  let parsedLines: TransferLineInput[] = [];
  try {
    const raw = JSON.parse(text(formData, "linesJson") || "[]");
    if (Array.isArray(raw)) {
      parsedLines = raw.map((line) => ({
        materialId: String(line.materialId ?? ""),
        quantity: String(line.quantity ?? ""),
        condition: line.condition === "used" ? "used" : "new",
        serials: String(line.serials ?? ""),
        materialSerialised: Boolean(line.materialSerialised),
      }));
    }
  } catch {
    return {
      ...INITIAL_TRANSFER_ACTION_STATE,
      error: "The transfer lines were not valid. Reload and try again.",
      code: "VALIDATION_FAILED",
    };
  }
  const validation = validateTransferDraft({
    sourceId,
    destinationId,
    reason,
    lines: parsedLines,
  });
  if (validation.values === null) {
    const firstError = Object.values(validation.errors)[0];
    return {
      ...INITIAL_TRANSFER_ACTION_STATE,
      error: firstError ?? "Check the transfer fields.",
      code: "VALIDATION_FAILED",
      errors: validation.errors,
    };
  }
  const idempotencyKey =
    text(formData, "idempotencyKey") || crypto.randomUUID();
  if (idempotencyKey.length > 128) {
    return {
      ...INITIAL_TRANSFER_ACTION_STATE,
      error: "The form key was too long. Reload the form and try again.",
      code: "VALIDATION_FAILED",
    };
  }

  let transfer: StockTransfer;
  try {
    transfer = await apiPost<StockTransfer>(
      "/v1/inventory/transfers",
      validation.values,
      session.phone,
      idempotencyKey,
    );
  } catch (error) {
    if (error instanceof ApiError) {
      const mapping = transferErrorMapping({
        code: error.code,
        message: error.message,
        fields: error.fields,
        allowedActions: error.allowedActions,
      });
      return {
        ...INITIAL_TRANSFER_ACTION_STATE,
        error: mapping.message,
        code: mapping.code,
        errors: mapping.fieldErrors,
        allowedActions: mapping.allowedActions,
      };
    }
    return {
      ...INITIAL_TRANSFER_ACTION_STATE,
      error: "The stock transfer could not be dispatched.",
      code: "UNKNOWN",
    };
  }

  revalidatePath("/inventory");
  revalidatePath("/inventory/transfers");
  revalidatePath(`/inventory/transfers/${transfer.id}`);
  revalidatePath("/inventory/locations");
  revalidatePath("/inventory/materials");
  for (const line of transfer.lines) {
    revalidatePath(`/inventory/materials/${line.material_id}`);
  }
  redirect(`/inventory/transfers/${transfer.id}?dispatched=1`);
}

export interface TransferMaterialSearchResult {
  items: MaterialMasterList["items"];
  error: string | null;
  code: string | null;
}

/**
 * G04/MDA-191: server-backed material lookup for the transfer picker. Uses
 * the existing `/v1/materials?q=` cursor/list search (code, name, part number
 * and canonical barcode) so any valid material is selectable beyond the first
 * 200-row page.
 */
export async function searchTransferMaterialsAction(
  rawQuery: string,
): Promise<TransferMaterialSearchResult> {
  const session = await requireRole(TRANSFER_ROLES);
  const query = String(rawQuery ?? "").trim();
  if (!query) {
    return {
      items: [],
      error: "Enter a barcode, material code, name or part number.",
      code: "VALIDATION_FAILED",
    };
  }
  if (query.length > 200) {
    return {
      items: [],
      error: "Search text must be 200 characters or fewer.",
      code: "VALIDATION_FAILED",
    };
  }
  try {
    const response = await apiGet<MaterialMasterList>(
      `/v1/materials?q=${encodeURIComponent(query)}&limit=50`,
      session.phone,
    );
    return { items: response.items, error: null, code: null };
  } catch (error) {
    if (error instanceof ApiError) {
      const mapping = transferErrorMapping({
        code: error.code,
        message: error.message,
        fields: error.fields,
        allowedActions: error.allowedActions,
      });
      return { items: [], error: mapping.message, code: mapping.code };
    }
    return {
      items: [],
      error: "Material search failed. Check your connection and try again.",
      code: "UNKNOWN",
    };
  }
}

export interface TransferMaterialAvailabilityResult {
  items: AvailabilityList["items"];
  error: string | null;
  code: string | null;
}

const MATERIAL_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** G04/MDA-191: fetch availability rows for an explicitly chosen material. */
export async function loadTransferMaterialAvailabilityAction(
  rawMaterialId: string,
): Promise<TransferMaterialAvailabilityResult> {
  const session = await requireRole(TRANSFER_ROLES);
  const materialId = String(rawMaterialId ?? "").trim();
  if (!MATERIAL_ID_PATTERN.test(materialId)) {
    return {
      items: [],
      error: "Choose a valid material before loading stock.",
      code: "VALIDATION_FAILED",
    };
  }
  try {
    const response = await apiGet<AvailabilityList>(
      `/v1/inventory/availability?material_id=${encodeURIComponent(
        materialId,
      )}&limit=500&include_inactive=false`,
      session.phone,
    );
    return { items: response.items, error: null, code: null };
  } catch (error) {
    if (error instanceof ApiError) {
      const mapping = transferErrorMapping({
        code: error.code,
        message: error.message,
        fields: error.fields,
        allowedActions: error.allowedActions,
      });
      return { items: [], error: mapping.message, code: mapping.code };
    }
    return {
      items: [],
      error: "Stock availability could not be loaded. Try again.",
      code: "UNKNOWN",
    };
  }
}

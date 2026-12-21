"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import { TRANSFER_ROLES, requireRole } from "@/infrastructure/auth";
import type { StockTransfer } from "@/domain/types";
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
      });
      return {
        ...INITIAL_TRANSFER_ACTION_STATE,
        error: mapping.message,
        code: mapping.code,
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

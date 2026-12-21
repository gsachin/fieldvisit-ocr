"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import { TRANSFER_ROLES, requireRole } from "@/infrastructure/auth";
import type { StockTransfer } from "@/domain/types";
import {
  INITIAL_TRANSFER_CANCEL_STATE,
  cancelReasonValidation,
  transferErrorMapping,
  type TransferCancelActionState,
} from "@/lib/transfers";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function receiveTransferAction(formData: FormData): Promise<void> {
  const session = await requireRole(TRANSFER_ROLES);
  const transferId = text(formData, "transferId");
  if (!transferId) {
    redirect("/inventory/transfers?error=The%20transfer%20was%20not%20specified.");
  }
  try {
    await apiPost<StockTransfer>(
      `/v1/inventory/transfers/${transferId}/receive`,
      {},
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    const message =
      error instanceof ApiError
        ? transferErrorMapping({
            code: error.code,
            message: error.message,
            fields: error.fields,
          }).message
        : "The transfer could not be received.";
    redirect(
      `/inventory/transfers/${transferId}?error=${encodeURIComponent(message)}`,
    );
  }
  revalidatePath("/inventory");
  revalidatePath("/inventory/transfers");
  revalidatePath(`/inventory/transfers/${transferId}`);
  revalidatePath("/inventory/locations");
  redirect(`/inventory/transfers/${transferId}?received=1`);
}

export async function cancelTransferAction(
  _previousState: TransferCancelActionState,
  formData: FormData,
): Promise<TransferCancelActionState> {
  const session = await requireRole(TRANSFER_ROLES);
  const transferId = text(formData, "transferId");
  const reason = text(formData, "reason");
  if (!transferId) {
    return {
      ...INITIAL_TRANSFER_CANCEL_STATE,
      error: "The transfer was not specified.",
      code: "VALIDATION_FAILED",
    };
  }
  const validation = cancelReasonValidation(reason);
  if (validation) {
    return {
      ...INITIAL_TRANSFER_CANCEL_STATE,
      error: validation,
      code: "VALIDATION_FAILED",
    };
  }
  try {
    await apiPost<StockTransfer>(
      `/v1/inventory/transfers/${transferId}/cancel`,
      { reason },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    if (error instanceof ApiError) {
      const mapping = transferErrorMapping({
        code: error.code,
        message: error.message,
        fields: error.fields,
      });
      return {
        ...INITIAL_TRANSFER_CANCEL_STATE,
        error: mapping.message,
        code: mapping.code,
      };
    }
    return {
      ...INITIAL_TRANSFER_CANCEL_STATE,
      error: "The transfer could not be cancelled.",
      code: "UNKNOWN",
    };
  }
  revalidatePath("/inventory");
  revalidatePath("/inventory/transfers");
  revalidatePath(`/inventory/transfers/${transferId}`);
  revalidatePath("/inventory/locations");
  redirect(`/inventory/transfers/${transferId}?cancelled=1`);
}

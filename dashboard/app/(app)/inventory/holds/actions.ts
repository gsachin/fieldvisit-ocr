"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import type { InventoryHold } from "@/domain/types";

function holdError(message: string): never {
  redirect(`/inventory/holds?error=${encodeURIComponent(message)}`);
}

function messageFor(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  if (error.code === "HOLD_EXCEEDS_AVAILABLE") {
    return "Not enough available stock for that hold. Reduce the quantity or record opening stock.";
  }
  if (error.code === "NEGATIVE_STOCK_HOLD_BLOCKED") {
    return "This material has negative on-hand stock at that location. Clear the negative balance with a receipt or adjustment before creating holds.";
  }
  if (error.code === "LOCATION_INACTIVE") {
    return "That stock location is inactive. Choose an active location.";
  }
  if (error.code === "FORBIDDEN") {
    return "Your role cannot manage inventory holds.";
  }
  return error.message;
}

export async function createHoldAction(formData: FormData) {
  const session = await requireRole(INVENTORY_ROLES);
  const materialId = String(formData.get("materialId") ?? "").trim();
  const locationId = String(formData.get("locationId") ?? "").trim();
  const quantity = Number.parseFloat(String(formData.get("quantity") ?? "").trim());
  const expiresRaw = String(formData.get("expiresAt") ?? "").trim();
  const sourceType =
    String(formData.get("sourceType") ?? "manual").trim() || "manual";
  const sourceNote = String(formData.get("sourceNote") ?? "").trim();

  if (!materialId || !locationId) {
    holdError("Choose a material and a stock location.");
  }
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000) {
    holdError("Enter a quantity between 0 and 1,000,000.");
  }
  if (sourceType.length > 30) {
    holdError("The source type must be 30 characters or fewer.");
  }

  let expiresAt: string | null = null;
  if (expiresRaw) {
    const parsed = new Date(expiresRaw);
    if (Number.isNaN(parsed.getTime())) {
      holdError("The expiry date is not valid.");
    }
    if (parsed.getTime() <= Date.now()) {
      holdError("The expiry must be in the future.");
    }
    expiresAt = parsed.toISOString();
  }

  try {
    await apiPost<InventoryHold>(
      "/v1/inventory/holds",
      {
        material_id: materialId,
        location_id: locationId,
        quantity,
        source_type: sourceType,
        source_id: sourceNote || null,
        expires_at: expiresAt,
      },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    holdError(messageFor(error, "The hold could not be created."));
  }

  revalidatePath("/inventory/holds");
  revalidatePath("/inventory");
  redirect("/inventory/holds?created=1");
}

export async function releaseHoldAction(formData: FormData) {
  const session = await requireRole(INVENTORY_ROLES);
  const holdId = String(formData.get("holdId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();

  if (!holdId) {
    holdError("The hold was not specified.");
  }

  try {
    await apiPost<InventoryHold>(
      `/v1/inventory/holds/${holdId}/release`,
      { reason: reason || null },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    const message =
      error instanceof ApiError && error.code === "HOLD_NOT_ACTIVE"
        ? "This hold is no longer active."
        : messageFor(error, "The hold could not be released.");
    holdError(message);
  }

  revalidatePath("/inventory/holds");
  revalidatePath("/inventory");
  redirect("/inventory/holds?released=1");
}

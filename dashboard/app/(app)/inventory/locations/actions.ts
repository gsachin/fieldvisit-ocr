"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPatch, apiPost } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import type { StockLocation } from "@/domain/types";

function messageFor(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export async function createLocationAction(formData: FormData) {
  const session = await requireRole(INVENTORY_ROLES);
  const code = String(formData.get("code") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const kind = String(formData.get("kind") ?? "stores");
  const userId = String(formData.get("userId") ?? "").trim();
  const warehouseId = String(formData.get("warehouseId") ?? "").trim();

  if (!code || !name) {
    redirect("/inventory/locations?error=Code%20and%20name%20are%20required.");
  }

  const body: Record<string, unknown> = { code, name, kind, active: true };
  if (userId) body.user_id = userId;
  if (warehouseId) body.warehouse_location_id = warehouseId;

  try {
    await apiPost<StockLocation>(
      "/v1/stock-locations",
      body,
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    const message = messageFor(error, "The location could not be created.");
    redirect(`/inventory/locations?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/inventory/locations");
  redirect("/inventory/locations?created=1");
}

export async function toggleLocationAction(formData: FormData) {
  const session = await requireRole(INVENTORY_ROLES);
  const locationId = String(formData.get("locationId") ?? "");
  const active = String(formData.get("active") ?? "") === "true";
  if (!locationId) {
    redirect("/inventory/locations?error=Missing%20location.");
  }

  try {
    await apiPatch<StockLocation>(
      `/v1/stock-locations/${locationId}`,
      { active: !active },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    const message = messageFor(error, "The location could not be updated.");
    redirect(`/inventory/locations?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/inventory/locations");
  redirect("/inventory/locations?updated=1");
}

export async function updateLocationAction(formData: FormData) {
  const session = await requireRole(INVENTORY_ROLES);
  const locationId = String(formData.get("locationId") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const kind = String(formData.get("kind") ?? "").trim();
  const userId = String(formData.get("userId") ?? "").trim();
  const warehouseId = String(formData.get("warehouseId") ?? "").trim();

  if (!locationId || !name || !kind) {
    redirect("/inventory/locations?error=Location%20name%20and%20kind%20are%20required.");
  }

  const body: Record<string, unknown> = { name, kind };
  if (kind === "engineer") body.user_id = userId || null;
  if (kind === "van") body.warehouse_location_id = warehouseId || null;

  try {
    await apiPatch<StockLocation>(
      `/v1/stock-locations/${locationId}`,
      body,
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    const message = messageFor(error, "The location could not be updated.");
    redirect(`/inventory/locations?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/inventory/locations");
  redirect("/inventory/locations?updated=1");
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPatch, apiPost } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import type { StockLocation } from "@/domain/types";
import {
  INITIAL_LOCATION_FORM_STATE,
  isUuid,
  locationFormErrorState,
  validateLocationCreateInput,
  validateLocationUpdateInput,
  type LocationFormState,
  type LocationKind,
} from "@/lib/location-form";

function messageFor(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

/**
 * G07 / MDA-003: return field-level validation/ApiError `fields[]` to the
 * create form instead of redirecting with a single message string, so the
 * form can highlight/focus the invalid link and keep the typed values.
 * Success still redirects to the trusted `?created=1` confirmation.
 */
export async function createLocationAction(
  _previousState: LocationFormState,
  formData: FormData,
): Promise<LocationFormState> {
  const session = await requireRole(INVENTORY_ROLES);
  const code = String(formData.get("code") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const kind = String(formData.get("kind") ?? "stores").trim();
  const userId = String(formData.get("userId") ?? "").trim();
  const warehouseId = String(formData.get("warehouseId") ?? "").trim();

  const errors = validateLocationCreateInput({
    code,
    name,
    kind,
    userId,
    warehouseId,
  });
  if (Object.keys(errors).length > 0) {
    return { ...INITIAL_LOCATION_FORM_STATE, fieldErrors: errors };
  }

  const resolvedKind = kind as LocationKind;
  const body: Record<string, unknown> = {
    code,
    name,
    kind: resolvedKind,
    active: true,
  };
  if (resolvedKind === "engineer") body.user_id = userId;
  if (resolvedKind === "van") body.warehouse_location_id = warehouseId;

  try {
    await apiPost<StockLocation>(
      "/v1/stock-locations",
      body,
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    if (error instanceof ApiError) {
      return locationFormErrorState({
        code: error.code,
        message: error.message,
        fields: error.fields,
      });
    }
    return {
      ...INITIAL_LOCATION_FORM_STATE,
      error:
        error instanceof Error && error.message
          ? error.message
          : "The location could not be created.",
    };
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
    // G07 / MDA-008: carry the blocked-deactivation code and backend
    // allowed_actions so the page can explain the block with resolution links.
    if (
      error instanceof ApiError &&
      (error.code === "LOCATION_HAS_STOCK" ||
        error.code === "LOCATION_HAS_TRANSIT") &&
      isUuid(locationId)
    ) {
      const params = new URLSearchParams({
        blocked: error.code,
        blocked_location: locationId,
      });
      for (const action of error.allowedActions ?? []) {
        params.append("action", action);
      }
      redirect(`/inventory/locations?${params.toString()}`);
    }
    const message = messageFor(error, "The location could not be updated.");
    redirect(`/inventory/locations?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/inventory/locations");
  redirect("/inventory/locations?updated=1");
}

/**
 * G07 / MDA-012: edit form action returns field-level validation/API errors
 * (action state) so the edit form highlights/focuses the invalid field and
 * keeps typed values, like the create form; success still redirects.
 */
export async function updateLocationAction(
  _previousState: LocationFormState,
  formData: FormData,
): Promise<LocationFormState> {
  const session = await requireRole(INVENTORY_ROLES);
  const locationId = String(formData.get("locationId") ?? "").trim();
  const previousKind = String(formData.get("previousKind") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const kind = String(formData.get("kind") ?? "").trim();
  const userId = String(formData.get("userId") ?? "").trim();
  const warehouseId = String(formData.get("warehouseId") ?? "").trim();

  if (!locationId) {
    return {
      ...INITIAL_LOCATION_FORM_STATE,
      error: "The location was not specified. Reload the list and try again.",
    };
  }

  const errors = validateLocationUpdateInput({
    name,
    kind,
    userId,
    warehouseId,
  });
  if (Object.keys(errors).length > 0) {
    return { ...INITIAL_LOCATION_FORM_STATE, fieldErrors: errors };
  }

  const resolvedKind = kind as LocationKind;
  const body: Record<string, unknown> = { name, kind: resolvedKind };
  if (resolvedKind === "engineer") {
    body.user_id = userId;
    if (previousKind !== "engineer") body.warehouse_location_id = null;
  } else if (resolvedKind === "van") {
    body.warehouse_location_id = warehouseId;
    body.user_id = null;
  } else {
    body.user_id = null;
    if (previousKind !== "stores") body.warehouse_location_id = null;
  }

  try {
    await apiPatch<StockLocation>(
      `/v1/stock-locations/${locationId}`,
      body,
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    if (error instanceof ApiError) {
      return locationFormErrorState({
        code: error.code,
        message: error.message,
        fields: error.fields,
      });
    }
    return {
      ...INITIAL_LOCATION_FORM_STATE,
      error:
        error instanceof Error && error.message
          ? error.message
          : "The location could not be updated.",
    };
  }

  revalidatePath("/inventory/locations");
  redirect("/inventory/locations?updated=1");
}

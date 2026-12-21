"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import {
  COST_ROLES,
  INVENTORY_ROLES,
  OPENING_STOCK_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import type { MaterialTransaction } from "@/domain/types";
import {
  INITIAL_STOCK_MOVEMENT_STATE,
  adjustmentDirection,
  isMovementKind,
  validateAdjustment,
  validateOpeningStock,
  type MovementKind,
  type StockMovementActionState,
} from "@/lib/stock-movement";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function openingMessageFor(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  switch (error.code) {
    case "STOCK_CHANGED":
      return "Stock changed since the preview was shown. Updated figures are loaded — review them and submit again.";
    case "OPENING_STOCK_ALREADY_POSTED":
      return "Opening stock has already been posted for this material at this location. Use an adjustment or supplier receipt instead.";
    case "COMMERCIAL_FIELD_FORBIDDEN":
      return "Only master-data or system admins can set the received cost price.";
    case "LOCATION_INACTIVE":
      return "That stock location is inactive. Choose an active location.";
    case "LOCATION_UNKNOWN":
      return "That stock location was not found. Choose a location from the list.";
    case "VALIDATION_FAILED":
      return error.fields[0]?.message ?? error.message;
    case "FORBIDDEN":
      return "Your role cannot record opening stock. Ask an inventory user or system admin.";
    case "SESSION_INVALID":
    case "ACTOR_REQUIRED":
    case "UNAUTHORIZED":
      return "Your session has expired or could not be verified. Sign in again to continue.";
    default:
      return error.message;
  }
}

function adjustmentMessageFor(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  switch (error.code) {
    case "STOCK_CHANGED":
      return "Stock changed since the preview was shown. Updated figures are loaded — review them and submit the adjustment again.";
    case "LOCATION_INACTIVE":
      return "That stock location is inactive. Choose an active location.";
    case "LOCATION_UNKNOWN":
      return "That stock location was not found. Choose a location from the list.";
    case "VALIDATION_FAILED":
      return error.fields[0]?.message ?? error.message;
    case "FORBIDDEN":
      return "Your role cannot propose stock adjustments. Ask an inventory user, master-data or system admin.";
    case "SESSION_INVALID":
    case "ACTOR_REQUIRED":
    case "UNAUTHORIZED":
      return "Your session has expired or could not be verified. Sign in again to continue.";
    default:
      return error.message;
  }
}

function appendExpectedSnapshot(
  payload: Record<string, unknown>,
  formData: FormData,
): string | null {
  for (const field of [
    "expected_on_hand",
    "expected_proposed",
    "expected_held",
  ]) {
    const raw = text(formData, field);
    if (raw === "") continue;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      return "The stock preview is invalid. Refresh and try again.";
    }
    payload[field] = parsed;
  }
  return null;
}

function readIdempotencyKey(formData: FormData): string | null {
  const suppliedKey = text(formData, "idempotencyKey");
  if (suppliedKey.length > 128) return null;
  return suppliedKey || crypto.randomUUID();
}

export async function createOpeningStockAction(
  _previousState: StockMovementActionState,
  formData: FormData,
): Promise<StockMovementActionState> {
  const session = await requireRole(OPENING_STOCK_ROLES);
  const includeCost = hasRole(session, COST_ROLES);

  const validation = validateOpeningStock({
    materialId: text(formData, "materialId"),
    locationId: text(formData, "locationId"),
    quantity: text(formData, "quantity"),
    condition: text(formData, "condition"),
    reason: text(formData, "reason"),
    partSerial: text(formData, "part_serial"),
    costPrice: text(formData, "cost_price"),
    materialSerialised: text(formData, "materialSerialised") === "true",
    includeCost,
  });
  if (validation.values === null) {
    const firstError = Object.values(validation.errors).find(
      (message) => typeof message === "string" && message.length > 0,
    );
    return {
      ...INITIAL_STOCK_MOVEMENT_STATE,
      kind: "opening",
      error: firstError ?? "Check the opening stock fields.",
      code: "VALIDATION_FAILED",
    };
  }

  const payload: Record<string, unknown> = { ...validation.values };
  if (!includeCost) delete payload.received_cost_price_minor;

  const snapshotError = appendExpectedSnapshot(payload, formData);
  if (snapshotError) {
    return {
      ...INITIAL_STOCK_MOVEMENT_STATE,
      kind: "opening",
      error: snapshotError,
      code: "VALIDATION_FAILED",
    };
  }

  const idempotencyKey = readIdempotencyKey(formData);
  if (!idempotencyKey) {
    return {
      ...INITIAL_STOCK_MOVEMENT_STATE,
      kind: "opening",
      error: "The form key was too long. Reload the form and try again.",
      code: "VALIDATION_FAILED",
    };
  }

  let row: MaterialTransaction;
  try {
    row = await apiPost<MaterialTransaction>(
      "/v1/inventory/opening-stock",
      payload,
      session.phone,
      idempotencyKey,
    );
  } catch (error) {
    return {
      ...INITIAL_STOCK_MOVEMENT_STATE,
      kind: "opening",
      error: openingMessageFor(error, "Opening stock could not be recorded."),
      code: error instanceof ApiError ? error.code : "UNKNOWN",
    };
  }

  const materialId = validation.values.material_id;
  const locationId = validation.values.location_id;
  revalidatePath("/inventory");
  revalidatePath("/inventory/materials");
  revalidatePath(`/inventory/materials/${materialId}`);
  revalidatePath("/inventory/locations");
  revalidatePath(`/inventory/${row.id}`);
  redirect(
    `/inventory/${row.id}?opened=1&material=${encodeURIComponent(
      materialId,
    )}&location=${encodeURIComponent(locationId)}`,
  );
}

export async function createAdjustmentAction(
  _previousState: StockMovementActionState,
  formData: FormData,
): Promise<StockMovementActionState> {
  const session = await requireRole(INVENTORY_ROLES);
  const requestedKind = text(formData, "movementKind");
  const kind: MovementKind =
    isMovementKind(requestedKind) && requestedKind !== "opening"
      ? requestedKind
      : "adjustment_increase";
  const direction = adjustmentDirection(kind);
  const fail = (
    error: string,
    code: string,
    stateKind: MovementKind = kind,
  ): StockMovementActionState => ({
    ...INITIAL_STOCK_MOVEMENT_STATE,
    kind: stateKind,
    error,
    code,
  });

  if (!direction) {
    return fail(
      "Choose adjustment increase or decrease.",
      "VALIDATION_FAILED",
    );
  }

  const validation = validateAdjustment({
    materialId: text(formData, "materialId"),
    locationId: text(formData, "locationId"),
    direction,
    quantity: text(formData, "quantity"),
    condition: text(formData, "condition"),
    reason: text(formData, "reason"),
    partSerial: text(formData, "part_serial"),
  });
  if (validation.values === null) {
    const firstError = Object.values(validation.errors).find(
      (message) => typeof message === "string" && message.length > 0,
    );
    return fail(firstError ?? "Check the adjustment fields.", "VALIDATION_FAILED");
  }

  const payload: Record<string, unknown> = { ...validation.values };
  const snapshotError = appendExpectedSnapshot(payload, formData);
  if (snapshotError) {
    return fail(snapshotError, "VALIDATION_FAILED");
  }

  const idempotencyKey = readIdempotencyKey(formData);
  if (!idempotencyKey) {
    return fail(
      "The form key was too long. Reload the form and try again.",
      "VALIDATION_FAILED",
    );
  }

  let row: MaterialTransaction;
  try {
    row = await apiPost<MaterialTransaction>(
      "/v1/inventory/adjustments",
      payload,
      session.phone,
      idempotencyKey,
    );
  } catch (error) {
    return fail(
      adjustmentMessageFor(
        error,
        "The stock adjustment could not be submitted.",
      ),
      error instanceof ApiError ? error.code : "UNKNOWN",
    );
  }

  const materialId = validation.values.material_id;
  const locationId = validation.values.location_id;
  revalidatePath("/inventory");
  revalidatePath("/inventory/materials");
  revalidatePath(`/inventory/materials/${materialId}`);
  revalidatePath("/inventory/locations");
  revalidatePath(`/inventory/${row.id}`);
  redirect(
    `/inventory/${row.id}?submitted=1&material=${encodeURIComponent(
      materialId,
    )}&location=${encodeURIComponent(locationId)}`,
  );
}

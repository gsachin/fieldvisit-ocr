"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import type { StockCountPreview, StockCountSession } from "@/domain/types";
import { ApiError, apiGet, apiPatch, apiPost } from "@/infrastructure/api";
import {
  INVENTORY_ROLES,
  SYSTEM_ADMIN_ROLES,
  requireRole,
} from "@/infrastructure/auth";
import {
  INITIAL_CYCLE_COUNT_CREATE_STATE,
  canDisableBlindCount,
  countErrorMapping,
  parseCountRefreshPreview,
  validateAdminCloseReason,
  validateCancelReason,
  type CountRefreshPreviewResult,
  type CountSetupPreviewResult,
  type CycleCountActionResult,
  type CycleCountCreateState,
} from "@/lib/cycle-counts";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function failure(error: unknown, fallback: string): CycleCountActionResult {
  if (error instanceof ApiError) {
    const mapping = countErrorMapping({
      code: error.code,
      message: error.message,
      fields: error.fields,
    });
    const extra = (error as { extra?: Record<string, unknown> }).extra;
    return {
      session: null,
      error: mapping.message,
      code: mapping.code,
      stale: mapping.stale,
      details: mapping.details,
      staleDetails: parseCountRefreshPreview(extra?.stale),
    };
  }
  return {
    session: null,
    error: error instanceof Error && error.message ? error.message : fallback,
    code: "UNKNOWN",
    stale: false,
    details: [],
  };
}

function revalidateCountPaths(countId?: string): void {
  revalidatePath("/inventory");
  revalidatePath("/inventory/locations");
  revalidatePath("/inventory/cycle-counts");
  if (countId) revalidatePath(`/inventory/cycle-counts/${countId}`);
}

/** MW-20: create (and start) a count session from the setup form. */
export async function createCountAction(
  _previous: CycleCountCreateState,
  formData: FormData,
): Promise<CycleCountCreateState> {
  const session = await requireRole(INVENTORY_ROLES);
  const locationId = text(formData, "location_id");
  const previousId = text(formData, "previous_count_id");
  if (!locationId && !previousId) {
    return {
      ...INITIAL_CYCLE_COUNT_CREATE_STATE,
      error: "Choose an active stock location.",
      code: "VALIDATION_FAILED",
    };
  }
  const scopeTypeRaw = text(formData, "scope_type");
  const scopeType: "all" | "category" | "materials" =
    scopeTypeRaw === "category" || scopeTypeRaw === "materials"
      ? scopeTypeRaw
      : "all";
  const category = text(formData, "category");
  const materialIds = formData
    .getAll("material_ids")
    .map((value) => String(value).trim())
    .filter(Boolean);
  const blindRequested = formData.get("blind_count") === "on";
  if (!previousId && !canDisableBlindCount(session.roles) && !blindRequested) {
    return {
      ...INITIAL_CYCLE_COUNT_CREATE_STATE,
      error:
        "Only a system administrator can turn off blind count. Keep blind count on or ask a system administrator to create a non-blind count.",
      code: "BLIND_COUNT_FORBIDDEN",
    };
  }
  const note = text(formData, "note");
  // MDA-207: a linked recount sends only the previous session id, note and
  // start flag; the backend locks location, scope and blind setting to the
  // previous count.
  const payload: Record<string, unknown> = {
    note: note || null,
    start: true,
  };
  if (previousId) {
    payload.previous_count_id = previousId;
  } else {
    payload.scope = {
      type: scopeType,
      category: scopeType === "category" ? category : null,
      material_ids: scopeType === "materials" ? materialIds : [],
    };
    payload.blind_count = blindRequested;
    if (locationId) payload.location_id = locationId;
  }
  const idempotencyKey =
    text(formData, "idempotencyKey") || crypto.randomUUID();
  if (idempotencyKey.length > 128) {
    return {
      ...INITIAL_CYCLE_COUNT_CREATE_STATE,
      error: "The form key was too long. Reload the form and try again.",
      code: "VALIDATION_FAILED",
    };
  }
  let created: StockCountSession;
  try {
    created = await apiPost<StockCountSession>(
      "/v1/inventory/counts",
      payload,
      session.phone,
      idempotencyKey,
    );
  } catch (error) {
    const result = failure(error, "The count session could not be started.");
    return {
      error: result.error,
      code: result.code,
      details: result.details,
    };
  }
  revalidateCountPaths(created.id);
  redirect(`/inventory/cycle-counts/${created.id}`);
}

/** MDA-206/MDA-226/IU-106: pre-flight scope review (material/line count). */
export async function previewCountSetupAction(input: {
  locationId?: string | null;
  scope?: {
    type: "all" | "category" | "materials";
    category?: string | null;
    material_ids?: string[];
  };
  previousCountId?: string | null;
}): Promise<CountSetupPreviewResult> {
  const session = await requireRole(INVENTORY_ROLES);
  const body: Record<string, unknown> = {};
  if (input.previousCountId) {
    body.previous_count_id = input.previousCountId;
  } else {
    if (!input.locationId) {
      return {
        preview: null,
        error: "Choose a stock location to review the count scope.",
        code: "VALIDATION_FAILED",
        details: [],
      };
    }
    body.location_id = input.locationId;
    body.scope = {
      type: input.scope?.type ?? "all",
      category: input.scope?.category ?? null,
      material_ids: input.scope?.material_ids ?? [],
    };
  }
  try {
    const preview = await apiPost<StockCountPreview>(
      "/v1/inventory/counts/preview",
      body,
      session.phone,
    );
    return { preview, error: null, code: null, details: [] };
  } catch (error) {
    if (error instanceof ApiError) {
      const mapping = countErrorMapping({
        code: error.code,
        message: error.message,
        fields: error.fields,
      });
      return {
        preview: null,
        error: mapping.message,
        code: mapping.code,
        details: mapping.details,
      };
    }
    return {
      preview: null,
      error:
        error instanceof Error && error.message
          ? error.message
          : "The setup review could not load.",
      code: "UNKNOWN",
      details: [],
    };
  }
}

export async function startCountAction(
  countId: string,
): Promise<CycleCountActionResult> {
  const session = await requireRole(INVENTORY_ROLES);
  if (!countId) {
    return {
      session: null,
      error: "The count session was not specified.",
      code: "VALIDATION_FAILED",
      stale: false,
      details: [],
    };
  }
  try {
    const updated = await apiPost<StockCountSession>(
      `/v1/inventory/counts/${countId}/start`,
      {},
      session.phone,
    );
    revalidateCountPaths(countId);
    return {
      session: updated,
      error: null,
      code: null,
      stale: false,
      details: [],
    };
  } catch (error) {
    return failure(error, "The count could not be started.");
  }
}

export async function saveCountLineAction(
  countId: string,
  lineId: string,
  countedQuantity: number | null,
): Promise<CycleCountActionResult> {
  const session = await requireRole(INVENTORY_ROLES);
  if (!countId || !lineId) {
    return {
      session: null,
      error: "The count line was not specified.",
      code: "VALIDATION_FAILED",
      stale: false,
      details: [],
    };
  }
  const body =
    countedQuantity === null
      ? { counted: false }
      : { counted_quantity: countedQuantity };
  try {
    const updated = await apiPatch<StockCountSession>(
      `/v1/inventory/counts/${countId}/lines/${lineId}`,
      body,
      session.phone,
    );
    revalidateCountPaths(countId);
    return {
      session: updated,
      error: null,
      code: null,
      stale: false,
      details: [],
    };
  } catch (error) {
    return failure(error, "The counted quantity could not be saved.");
  }
}

export async function submitCountAction(
  countId: string,
): Promise<CycleCountActionResult> {
  const session = await requireRole(INVENTORY_ROLES);
  if (!countId) {
    return {
      session: null,
      error: "The count session was not specified.",
      code: "VALIDATION_FAILED",
      stale: false,
      details: [],
    };
  }
  try {
    const updated = await apiPost<StockCountSession>(
      `/v1/inventory/counts/${countId}/submit`,
      {},
      session.phone,
    );
    revalidateCountPaths(countId);
    return {
      session: updated,
      error: null,
      code: null,
      stale: false,
      details: [],
    };
  } catch (error) {
    return failure(error, "The count could not be submitted.");
  }
}

export async function refreshCountAction(
  countId: string,
): Promise<CycleCountActionResult> {
  const session = await requireRole(INVENTORY_ROLES);
  if (!countId) {
    return {
      session: null,
      error: "The count session was not specified.",
      code: "VALIDATION_FAILED",
      stale: false,
      details: [],
    };
  }
  try {
    const updated = await apiPost<StockCountSession>(
      `/v1/inventory/counts/${countId}/refresh`,
      {},
      session.phone,
    );
    revalidateCountPaths(countId);
    return {
      session: updated,
      error: null,
      code: null,
      stale: false,
      details: [],
    };
  } catch (error) {
    return failure(error, "The count snapshot could not be refreshed.");
  }
}

/** MDA-222: preview which lines/counted entries a snapshot refresh clears. */
export async function previewRefreshCountAction(
  countId: string,
): Promise<CountRefreshPreviewResult> {
  const session = await requireRole(INVENTORY_ROLES);
  if (!countId) {
    return {
      preview: null,
      error: "The count session was not specified.",
      code: "VALIDATION_FAILED",
      details: [],
    };
  }
  try {
    const raw = await apiGet<unknown>(
      `/v1/inventory/counts/${countId}/refresh-preview`,
      session.phone,
    );
    const preview = parseCountRefreshPreview(raw);
    if (!preview) {
      return {
        preview: null,
        error: "The refresh preview could not be read. Reload the count.",
        code: "INVALID_RESPONSE",
        details: [],
      };
    }
    return { preview, error: null, code: null, details: [] };
  } catch (error) {
    if (error instanceof ApiError) {
      const mapping = countErrorMapping({
        code: error.code,
        message: error.message,
        fields: error.fields,
      });
      return {
        preview: null,
        error: mapping.message,
        code: mapping.code,
        details: mapping.details,
      };
    }
    return {
      preview: null,
      error:
        error instanceof Error && error.message
          ? error.message
          : "The refresh preview could not load.",
      code: "UNKNOWN",
      details: [],
    };
  }
}

/** G06/MDA-250: system-admin audited close for a stuck submitted count. */
export async function adminCloseCountAction(
  countId: string,
  reason: string,
): Promise<CycleCountActionResult> {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);
  const reasonError = validateAdminCloseReason(reason);
  if (!countId) {
    return {
      session: null,
      error: "The count session was not specified.",
      code: "VALIDATION_FAILED",
      stale: false,
      details: [],
    };
  }
  if (reasonError) {
    return {
      session: null,
      error: reasonError,
      code: "VALIDATION_FAILED",
      stale: false,
      details: [],
    };
  }
  try {
    const updated = await apiPost<StockCountSession>(
      `/v1/inventory/counts/${countId}/admin-close`,
      { reason: reason.trim() },
      session.phone,
      crypto.randomUUID(),
    );
    revalidateCountPaths(countId);
    return {
      session: updated,
      error: null,
      code: null,
      stale: false,
      details: [],
    };
  } catch (error) {
    return failure(error, "The count could not be closed by an administrator.");
  }
}

export async function cancelCountAction(
  countId: string,
  reason: string,
): Promise<CycleCountActionResult> {
  const session = await requireRole(INVENTORY_ROLES);
  const reasonError = validateCancelReason(reason);
  if (!countId) {
    return {
      session: null,
      error: "The count session was not specified.",
      code: "VALIDATION_FAILED",
      stale: false,
      details: [],
    };
  }
  if (reasonError) {
    return {
      session: null,
      error: reasonError,
      code: "VALIDATION_FAILED",
      stale: false,
      details: [],
    };
  }
  try {
    const updated = await apiPost<StockCountSession>(
      `/v1/inventory/counts/${countId}/cancel`,
      { reason: reason.trim() },
      session.phone,
    );
    revalidateCountPaths(countId);
    return {
      session: updated,
      error: null,
      code: null,
      stale: false,
      details: [],
    };
  } catch (error) {
    return failure(error, "The count could not be cancelled.");
  }
}

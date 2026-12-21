"use server";

import { revalidatePath } from "next/cache";

import type {
  ProjectionRepair,
  ProjectionStatus,
} from "@/domain/types";
import { ApiError, apiGet, apiPost } from "@/infrastructure/api";
import { SYSTEM_ADMIN_ROLES, requireRole } from "@/infrastructure/auth";
import {
  PROJECTION_CHECK_LIMIT,
  projectionErrorMapping,
  projectionStatusFromApi,
  validateProjectionRepairReason,
  type ProjectionPanelState,
  type ProjectionPanelStatus,
} from "@/lib/projection-health";

function errorState(
  previous: ProjectionPanelState,
  error: unknown,
  fallback: string,
  fallbackCode: string,
  status?: ProjectionPanelStatus | null,
): ProjectionPanelState {
  if (error instanceof ApiError) {
    const mapping = projectionErrorMapping({
      code: error.code,
      message: error.message,
      fields: error.fields,
    });
    return {
      status: status === undefined ? previous.status : status,
      error: mapping.message,
      errorCode: mapping.code,
      repaired: null,
    };
  }
  return {
    status: status === undefined ? previous.status : status,
    error: error instanceof Error ? error.message : fallback,
    errorCode: fallbackCode,
    repaired: null,
  };
}

async function fetchProjectionStatus(
  phone: string,
  offset = 0,
): Promise<ProjectionStatus> {
  const query = new URLSearchParams({
    limit: String(PROJECTION_CHECK_LIMIT),
  });
  if (offset > 0) query.set("offset", String(offset));
  return apiGet<ProjectionStatus>(
    `/v1/inventory/projection-status?${query.toString()}`,
    phone,
  );
}

function revalidateProjectionPaths(): void {
  revalidatePath("/inventory");
  revalidatePath("/admin/config");
  revalidatePath("/inventory/materials");
  revalidatePath("/inventory/locations");
  revalidatePath("/audit");
}

/**
 * MW-15 / DEC-07: system-admin-only projection drift check and reasoned
 * repair. Every action repeats the role gate; the backend re-checks the
 * resolved actor and enforces reason bounds + expired-drift precondition.
 */
export async function projectionAction(
  previous: ProjectionPanelState,
  formData: FormData,
): Promise<ProjectionPanelState> {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);
  const intent = String(formData.get("intent") ?? "").trim();

  if (intent === "check") {
    const rawOffset = String(formData.get("offset") ?? "0").trim();
    const offset = /^\d+$/.test(rawOffset) ? Number(rawOffset) : 0;
    try {
      const result = await fetchProjectionStatus(session.phone, offset);
      revalidateProjectionPaths();
      return {
        status: projectionStatusFromApi(result),
        error: null,
        errorCode: null,
        repaired: null,
      };
    } catch (error) {
      return errorState(
        previous,
        error,
        "The projection check could not be completed. Try again.",
        "UNKNOWN",
      );
    }
  }

  if (intent === "repair") {
    const reasonValidation = validateProjectionRepairReason(
      String(formData.get("reason") ?? ""),
    );
    if (!reasonValidation.ok) {
      return {
        ...previous,
        error:
          reasonValidation.error ??
          "Add a repair reason of 10–500 characters.",
        errorCode: "VALIDATION_FAILED",
        repaired: null,
      };
    }
    const materialId = String(formData.get("material_id") ?? "").trim();
    const locationId = String(formData.get("location_id") ?? "").trim();
    const expectedVersion = String(
      formData.get("expected_drift_version") ?? "",
    ).trim();
    const payload: Record<string, string> = { reason: reasonValidation.value };
    if (materialId) payload.material_id = materialId;
    if (locationId) payload.location_id = locationId;
    if (expectedVersion) payload.expected_drift_version = expectedVersion;
    try {
      const repair = await apiPost<ProjectionRepair>(
        "/v1/inventory/projection-repair",
        payload,
        session.phone,
      );
      revalidateProjectionPaths();
      return {
        status: {
          state: "in_sync",
          checkedAt: repair.checked_at,
          driftCount: 0,
          checkedMaterials: previous.status?.checkedMaterials ?? null,
          checkedPairs: previous.status?.checkedPairs ?? null,
          driftVersion: repair.drift_version_after,
          items: [],
          nextOffset: null,
        },
        error: null,
        errorCode: null,
        repaired: repair,
      };
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.code === "DRIFT_CHANGED" || error.code === "NO_DRIFT_DETECTED")
      ) {
        let refreshed: ProjectionPanelStatus | null = null;
        try {
          refreshed = projectionStatusFromApi(
            await fetchProjectionStatus(session.phone),
          );
        } catch {
          refreshed = null;
        }
        return errorState(
          previous,
          error,
          "The projection drift changed. Run the check again.",
          error.code,
          refreshed,
        );
      }
      return errorState(
        previous,
        error,
        "The projection could not be repaired. Try again.",
        "UNKNOWN",
      );
    }
  }

  return {
    ...previous,
    error: "The projection action was not valid.",
    errorCode: "VALIDATION_FAILED",
    repaired: null,
  };
}

"use server";

import { revalidatePath } from "next/cache";

import type { ServiceType } from "@/domain/types";
import { ApiError, apiPatch, apiPost } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import {
  INITIAL_SERVICE_TYPE_FORM_STATE,
  serviceTypeChecklistFromFormData,
  serviceTypeFormErrorState,
  serviceTypeSavedMessage,
  validateServiceTypeInput,
  type ServiceTypeFormState,
} from "@/lib/service-types-admin";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function failure(error: unknown, fallback: string): ServiceTypeFormState {
  if (error instanceof ApiError) {
    return serviceTypeFormErrorState({
      code: error.code,
      message: error.message,
      fields: error.fields,
    });
  }
  return {
    ...INITIAL_SERVICE_TYPE_FORM_STATE,
    error: error instanceof Error && error.message ? error.message : fallback,
  };
}

/**
 * G11 / MDA-053..056: create a service type with inline error/warning state,
 * structured checklist rows and an Idempotency-Key (double-submit safe).
 */
export async function createServiceTypeAction(
  _previousState: ServiceTypeFormState,
  formData: FormData,
): Promise<ServiceTypeFormState> {
  const session = await requireRole(MASTER_DATA_ROLES);
  const code = text(formData, "code");
  const label = text(formData, "label");
  const requiresApproval = formData.get("requires_approval") === "on";
  const checklist = serviceTypeChecklistFromFormData(formData);
  const idempotencyKey =
    text(formData, "idempotencyKey") || crypto.randomUUID();

  const validation = validateServiceTypeInput({
    mode: "create",
    code,
    label,
    checklist,
  });
  if (Object.keys(validation.fieldErrors).length > 0) {
    return {
      ...INITIAL_SERVICE_TYPE_FORM_STATE,
      fieldErrors: validation.fieldErrors,
    };
  }

  let created: ServiceType;
  try {
    created = await apiPost<ServiceType>(
      "/v1/service-types",
      {
        code: validation.normalizedCode,
        label,
        requires_approval: requiresApproval,
        checklist: validation.cleanedChecklist,
      },
      session.phone,
      idempotencyKey,
    );
  } catch (error) {
    return failure(error, "The service type could not be created.");
  }
  revalidatePath("/admin/service-types");
  return {
    error: null,
    fieldErrors: {},
    savedMessage: serviceTypeSavedMessage("create", created.label),
    serviceType: created,
  };
}

/**
 * G11 / MDA-053, MDA-054, MDA-057: update one service type inline; other
 * panels stay mounted with their typed values, and errors return field state
 * instead of redirecting.
 */
export async function updateServiceTypeAction(
  _previousState: ServiceTypeFormState,
  formData: FormData,
): Promise<ServiceTypeFormState> {
  const session = await requireRole(MASTER_DATA_ROLES);
  const serviceTypeId = text(formData, "serviceTypeId");
  const label = text(formData, "label");
  const active = String(formData.get("active") ?? "true") !== "false";
  const requiresApproval = formData.get("requires_approval") === "on";
  const checklist = serviceTypeChecklistFromFormData(formData);

  if (!serviceTypeId) {
    return {
      ...INITIAL_SERVICE_TYPE_FORM_STATE,
      error: "The service type was not valid. Reload the list and try again.",
    };
  }
  const validation = validateServiceTypeInput({
    mode: "update",
    label,
    checklist,
  });
  if (Object.keys(validation.fieldErrors).length > 0) {
    return {
      ...INITIAL_SERVICE_TYPE_FORM_STATE,
      fieldErrors: validation.fieldErrors,
    };
  }

  let updated: ServiceType;
  try {
    updated = await apiPatch<ServiceType>(
      `/v1/service-types/${encodeURIComponent(serviceTypeId)}`,
      {
        label,
        active,
        requires_approval: requiresApproval,
        checklist: validation.cleanedChecklist,
      },
      session.phone,
    );
  } catch (error) {
    return failure(error, "The service type could not be saved.");
  }
  revalidatePath("/admin/service-types");
  return {
    error: null,
    fieldErrors: {},
    savedMessage: serviceTypeSavedMessage("update", updated.label),
    serviceType: updated,
  };
}

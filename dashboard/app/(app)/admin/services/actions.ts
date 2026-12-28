"use server";

import { revalidatePath } from "next/cache";

import type { ServiceCatalogue } from "@/domain/types";
import { ApiError, apiPatch, apiPost } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import {
  INITIAL_SERVICE_CATALOGUE_FORM_STATE,
  serviceCatalogueFormErrorState,
  serviceCatalogueSavedMessage,
  validateServiceCatalogueInput,
  type ServiceCatalogueFormState,
} from "@/lib/service-catalogue-admin";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function failure(error: unknown, fallback: string): ServiceCatalogueFormState {
  if (error instanceof ApiError) {
    return serviceCatalogueFormErrorState({
      code: error.code,
      message: error.message,
      fields: error.fields,
    });
  }
  return {
    ...INITIAL_SERVICE_CATALOGUE_FORM_STATE,
    error: error instanceof Error && error.message ? error.message : fallback,
  };
}

/**
 * T13/AND-03: create a Service Master entry with inline error state, rupee/GST
 * text converted to paise/basis points, and an Idempotency-Key (double-submit
 * safe). The server stores the price; no client-side price is trusted.
 */
export async function createServiceCatalogueAction(
  _previousState: ServiceCatalogueFormState,
  formData: FormData,
): Promise<ServiceCatalogueFormState> {
  const session = await requireRole(MASTER_DATA_ROLES);
  const idempotencyKey =
    text(formData, "idempotencyKey") || crypto.randomUUID();

  const validation = validateServiceCatalogueInput({
    mode: "create",
    code: text(formData, "code"),
    name: text(formData, "name"),
    description: text(formData, "description"),
    sacCode: text(formData, "sac_code"),
    chargeRupees: text(formData, "standard_charge_rupees"),
    gstPercent: text(formData, "gst_percent"),
  });
  if (Object.keys(validation.fieldErrors).length > 0) {
    return {
      ...INITIAL_SERVICE_CATALOGUE_FORM_STATE,
      fieldErrors: validation.fieldErrors,
    };
  }

  let created: ServiceCatalogue;
  try {
    created = await apiPost<ServiceCatalogue>(
      "/v1/service-catalogue",
      {
        code: validation.normalizedCode,
        name: validation.name,
        description: validation.description,
        sac_code: validation.sacCode,
        standard_charge_paise: validation.standardChargePaise,
        gst_rate_bp: validation.gstRateBp,
      },
      session.phone,
      idempotencyKey,
    );
  } catch (error) {
    return failure(error, "The service could not be created.");
  }
  revalidatePath("/admin/services");
  return {
    error: null,
    fieldErrors: {},
    savedMessage: serviceCatalogueSavedMessage("create", created.name),
    serviceCatalogue: created,
  };
}

/**
 * T13/AND-03: update one Service Master entry inline; other panels stay
 * mounted with their typed values and errors return field state instead of
 * redirecting. The code is immutable, so it is never sent.
 */
export async function updateServiceCatalogueAction(
  _previousState: ServiceCatalogueFormState,
  formData: FormData,
): Promise<ServiceCatalogueFormState> {
  const session = await requireRole(MASTER_DATA_ROLES);
  const serviceId = text(formData, "serviceId");
  const active = String(formData.get("active") ?? "true") !== "false";

  if (!serviceId) {
    return {
      ...INITIAL_SERVICE_CATALOGUE_FORM_STATE,
      error: "The service was not valid. Reload the list and try again.",
    };
  }
  const validation = validateServiceCatalogueInput({
    mode: "update",
    name: text(formData, "name"),
    description: text(formData, "description"),
    sacCode: text(formData, "sac_code"),
    chargeRupees: text(formData, "standard_charge_rupees"),
    gstPercent: text(formData, "gst_percent"),
  });
  if (Object.keys(validation.fieldErrors).length > 0) {
    return {
      ...INITIAL_SERVICE_CATALOGUE_FORM_STATE,
      fieldErrors: validation.fieldErrors,
    };
  }

  let updated: ServiceCatalogue;
  try {
    updated = await apiPatch<ServiceCatalogue>(
      `/v1/service-catalogue/${encodeURIComponent(serviceId)}`,
      {
        name: validation.name,
        description: validation.description,
        sac_code: validation.sacCode,
        standard_charge_paise: validation.standardChargePaise,
        gst_rate_bp: validation.gstRateBp,
        active,
      },
      session.phone,
    );
  } catch (error) {
    return failure(error, "The service could not be saved.");
  }
  revalidatePath("/admin/services");
  return {
    error: null,
    fieldErrors: {},
    savedMessage: serviceCatalogueSavedMessage("update", updated.name),
    serviceCatalogue: updated,
  };
}

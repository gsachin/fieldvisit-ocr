"use server";

import { revalidatePath } from "next/cache";

import type { Model } from "@/domain/types";
import { ApiError, apiPatch, apiPost } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import {
  INITIAL_MODEL_FORM_STATE,
  modelFormErrorState,
  modelSavedMessage,
  validateModelInput,
  type ModelFormState,
} from "@/lib/model-admin";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function failure(error: unknown, fallback: string): ModelFormState {
  if (error instanceof ApiError) {
    return modelFormErrorState({
      code: error.code,
      message: error.message,
      fields: error.fields,
    });
  }
  return {
    ...INITIAL_MODEL_FORM_STATE,
    error: error instanceof Error && error.message ? error.message : fallback,
  };
}

/**
 * G11 / MDA-037, MDA-038, MDA-039: create a catalogue model with client/action
 * validation and inline state (no redirect, so typed values stay in place).
 */
export async function createModelAction(
  _previousState: ModelFormState,
  formData: FormData,
): Promise<ModelFormState> {
  const session = await requireRole(MASTER_DATA_ROLES);
  const productCode = text(formData, "product_code");
  const name = text(formData, "name");
  const brand = text(formData, "brand");
  const family = text(formData, "family");
  const description = text(formData, "public_description");
  const active = String(formData.get("active") ?? "true") !== "false";
  const websitePublished = formData.get("website_published") === "on";

  const errors = validateModelInput({
    mode: "create",
    product_code: productCode,
    name,
    brand,
    family,
    public_description: description,
    active,
    website_published: websitePublished,
  });
  if (Object.keys(errors).length > 0) {
    return { ...INITIAL_MODEL_FORM_STATE, fieldErrors: errors };
  }

  let created: Model;
  try {
    created = await apiPost<Model>(
      "/v1/models",
      {
        product_code: productCode,
        name,
        brand: brand || null,
        family: family || null,
        active,
        public_description: description || null,
        website_published: websitePublished,
      },
      session.phone,
    );
  } catch (error) {
    return failure(error, "The model could not be created.");
  }
  revalidatePath("/admin/models");
  return {
    error: null,
    fieldErrors: {},
    savedMessage: modelSavedMessage("create", created.name),
    model: created,
  };
}

/**
 * G11 / MDA-038, MDA-039, MDA-041: update one model and return an inline
 * named confirmation ("<Name> updated.") plus the saved row.
 */
export async function updateModelAction(
  _previousState: ModelFormState,
  formData: FormData,
): Promise<ModelFormState> {
  const session = await requireRole(MASTER_DATA_ROLES);
  const modelId = text(formData, "modelId");
  const name = text(formData, "name");
  const brand = text(formData, "brand");
  const family = text(formData, "family");
  const description = text(formData, "public_description");
  const active = String(formData.get("active") ?? "true") !== "false";
  const websitePublished = formData.get("website_published") === "on";

  if (!modelId) {
    return {
      ...INITIAL_MODEL_FORM_STATE,
      error: "The model was not valid. Reload the list and try again.",
    };
  }
  const errors = validateModelInput({
    mode: "update",
    name,
    brand,
    family,
    public_description: description,
    active,
    website_published: websitePublished,
  });
  if (Object.keys(errors).length > 0) {
    return { ...INITIAL_MODEL_FORM_STATE, fieldErrors: errors };
  }

  let updated: Model;
  try {
    updated = await apiPatch<Model>(
      `/v1/models/${encodeURIComponent(modelId)}`,
      {
        name,
        brand: brand || null,
        family: family || null,
        public_description: description || null,
        active,
        website_published: websitePublished,
      },
      session.phone,
    );
  } catch (error) {
    return failure(error, "The model could not be saved.");
  }
  revalidatePath("/admin/models");
  return {
    error: null,
    fieldErrors: {},
    savedMessage: modelSavedMessage("update", updated.name),
    model: updated,
  };
}

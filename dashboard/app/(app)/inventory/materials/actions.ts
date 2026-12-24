"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  ApiError,
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
  apiPutForm,
} from "@/infrastructure/api";
import {
  COST_ROLES,
  INVENTORY_ROLES,
  MASTER_DATA_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import type {
  MaterialLocationMinimumList,
  MaterialMaster,
} from "@/domain/types";
import {
  INITIAL_MATERIAL_FORM_STATE,
  materialErrorMessage,
  materialFormErrorState,
  materialFormValuesFromFormData,
  type MaterialFieldErrors,
  type MaterialFormState,
} from "@/lib/material-form";
import {
  diffLocationMinimums,
  overrideMap,
  parseLocationMinimumEntries,
  type LocationMinimumChange,
} from "@/lib/material-minimums";
import { validateMaterialPricing } from "@/lib/material-pricing";
import { isMaterialId } from "@/lib/materials-list";

const MATERIALS_PATH = "/inventory/materials";
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

type ParsedImage = { file: File | null } | { error: string };

function fail(message: string): never {
  redirect(`${MATERIALS_PATH}?error=${encodeURIComponent(message)}`);
}

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function messageFor(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  return materialErrorMessage(
    { code: error.code, message: error.message, fields: error.fields },
    fallback,
  );
}

function readFields(
  formData: FormData,
  includeCommercial: boolean,
  includeCost: boolean,
): { values: Record<string, unknown>; fieldErrors: MaterialFieldErrors } {
  const fieldErrors: MaterialFieldErrors = {};
  const name = text(formData, "name");
  const unit = text(formData, "unit");
  if (!name) {
    fieldErrors.name = "Enter a material name.";
  } else if (name.length > 200) {
    fieldErrors.name = "Material name must be 200 characters or fewer.";
  }
  if (!unit) {
    fieldErrors.unit = "Enter a unit.";
  } else if (unit.length > 20) {
    fieldErrors.unit = "Unit must be 20 characters or fewer.";
  }

  const description = text(formData, "description");
  const category = text(formData, "category");
  const partNumber = text(formData, "part_number");
  const barcode = text(formData, "barcode");
  if (description.length > 2000) {
    fieldErrors.description = "The description must be 2000 characters or fewer.";
  }
  if (category.length > 80) {
    fieldErrors.category = "The category must be 80 characters or fewer.";
  }
  if (partNumber.length > 80) {
    fieldErrors.part_number = "The part number must be 80 characters or fewer.";
  }
  if (barcode.length > 80) {
    fieldErrors.barcode = "The barcode must be 80 characters or fewer.";
  }

  const minimumRaw = text(formData, "minimum_level");
  let minimumLevel: number | null = null;
  if (minimumRaw) {
    const parsed = Number(minimumRaw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      fieldErrors.minimum_level =
        "The minimum level must be zero or a positive number.";
    } else {
      minimumLevel = parsed;
    }
  }

  const values: Record<string, unknown> = {
    name,
    description: description || null,
    unit,
    category: category || null,
    part_number: partNumber || null,
    barcode: barcode || null,
    serialised:
      formData.get("serialised") === "on" ||
      formData.get("serialised") === "true",
    default_location_id: text(formData, "default_location_id") || null,
    minimum_level: minimumLevel,
  };

  // DEC-02/MW-04/MW-06: inventory_user edits stock fields only. Commercial
  // fields are omitted entirely so PATCH leaves them unchanged and POST uses
  // the backend defaults; the backend independently rejects any supplied
  // commercial field with COMMERCIAL_FIELD_FORBIDDEN. Cost is only parsed for
  // COST_ROLES and is omitted for every other role.
  if (includeCommercial) {
    const pricing = validateMaterialPricing({
      chargeable: formData.get("chargeable") === "on",
      salePrice: text(formData, "sale_price"),
      costPrice: text(formData, "cost_price"),
      gstPercent: text(formData, "gst_rate_percent"),
      hsnSac: text(formData, "hsn_sac"),
      includeCost,
    });
    if (pricing.values === null) {
      for (const [key, message] of Object.entries(pricing.errors)) {
        if (message) fieldErrors[key as keyof MaterialFieldErrors] = message;
      }
    } else {
      Object.assign(values, pricing.values);
    }
  }
  return { values, fieldErrors };
}

function readImage(formData: FormData): ParsedImage {
  const value = formData.get("image");
  if (!(value instanceof File) || value.size === 0) {
    return { file: null };
  }
  if (value.size > IMAGE_MAX_BYTES) {
    return { error: "The image must be 5 MB or smaller." };
  }
  if (value.type && !IMAGE_TYPES.includes(value.type)) {
    return { error: "Use a JPEG, PNG or WebP image." };
  }
  return { file: value };
}

async function uploadImage(
  materialId: string,
  file: File,
  actorId: string,
): Promise<void> {
  const body = new FormData();
  body.append("file", file, file.name || "material-image");
  await apiPutForm<MaterialMaster>(
    `/v1/materials/${materialId}/image`,
    body,
    actorId,
  );
}

async function loadLocationMinimums(
  materialId: string,
  actorId: string,
): Promise<Record<string, number | null>> {
  const response = await apiGet<MaterialLocationMinimumList>(
    `/v1/materials/${materialId}/location-minimums`,
    actorId,
  );
  return overrideMap(response.items);
}

async function applyLocationMinimums(
  materialId: string,
  changes: readonly LocationMinimumChange[],
  actorId: string,
): Promise<string[]> {
  const errors: string[] = [];
  for (const change of changes) {
    try {
      await apiPut(
        `/v1/materials/${materialId}/location-minimums/${change.locationId}`,
        { minimum_level: change.minimumLevel },
        actorId,
      );
    } catch (error) {
      errors.push(
        messageFor(error, "A per-location minimum could not be saved."),
      );
    }
  }
  return errors;
}

export async function createMaterialAction(
  _previousState: MaterialFormState,
  formData: FormData,
): Promise<MaterialFormState> {
  const session = await requireRole(INVENTORY_ROLES);
  const includeCommercial = hasRole(session, MASTER_DATA_ROLES);
  const includeCost = includeCommercial && hasRole(session, COST_ROLES);
  const values = materialFormValuesFromFormData(formData, {
    includeCommercial,
    includeCost,
  });
  const code = text(formData, "code");
  const fieldErrors: MaterialFieldErrors = {};
  if (!code) {
    fieldErrors.code = "Enter a material code.";
  } else if (code.length > 80) {
    fieldErrors.code = "The material code must be 80 characters or fewer.";
  }

  const fields = readFields(formData, includeCommercial, includeCost);
  Object.assign(fieldErrors, fields.fieldErrors);
  const image = readImage(formData);
  const imageFile = "file" in image ? image.file : null;
  if ("error" in image) fieldErrors.image = image.error;
  const parsedMinimums = parseLocationMinimumEntries(formData.entries());
  if (parsedMinimums.error) {
    fieldErrors.location_minimums = parsedMinimums.error;
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ...INITIAL_MATERIAL_FORM_STATE, values, fieldErrors };
  }
  const minimumChanges = diffLocationMinimums(parsedMinimums.values, {});
  const createdChargeable =
    includeCommercial && fields.values.chargeable === true;

  let material: MaterialMaster;
  try {
    material = await apiPost<MaterialMaster>(
      "/v1/materials",
      { code, active: true, ...fields.values },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    if (error instanceof ApiError) {
      return materialFormErrorState({
        code: error.code,
        message: error.message,
        fields: error.fields,
        values,
        fallback: "The material could not be created.",
      });
    }
    return {
      ...INITIAL_MATERIAL_FORM_STATE,
      values,
      error:
        error instanceof Error && error.message
          ? error.message
          : "The material could not be created.",
    };
  }

  let imageError: string | null = null;
  if (imageFile) {
    try {
      await uploadImage(material.id, imageFile, session.phone);
    } catch (error) {
      imageError = messageFor(error, "The image could not be uploaded.");
    }
  }
  const minimumErrors = await applyLocationMinimums(
    material.id,
    minimumChanges,
    session.phone,
  );

  const problems: string[] = [];
  if (imageError) problems.push(`the image failed: ${imageError}`);
  if (minimumErrors.length > 0) {
    problems.push(`per-location minimums failed: ${minimumErrors.join(" ")}`);
  }
  // MDA-145: carry the created material id so the success panel can offer
  // role-aware next steps (view material, record opening stock, add another).
  const successParams = new URLSearchParams({ created: "1" });
  if (isMaterialId(material.id)) {
    successParams.set("created_id", material.id);
  }
  if (createdChargeable) successParams.set("chargeable", "1");
  revalidatePath(MATERIALS_PATH);
  revalidatePath("/inventory");
  revalidatePath(`/inventory/materials/${material.id}`);
  revalidatePath("/inventory/locations");
  if (problems.length > 0) {
    const errorParams = new URLSearchParams(successParams);
    errorParams.set("error", `Material created, but ${problems.join("; ")}`);
    redirect(`${MATERIALS_PATH}?${errorParams.toString()}`);
  }
  redirect(`${MATERIALS_PATH}?${successParams.toString()}`);
}

export async function updateMaterialAction(
  _previousState: MaterialFormState,
  formData: FormData,
): Promise<MaterialFormState> {
  const session = await requireRole(INVENTORY_ROLES);
  const includeCommercial = hasRole(session, MASTER_DATA_ROLES);
  const includeCost = includeCommercial && hasRole(session, COST_ROLES);
  const values = materialFormValuesFromFormData(formData, {
    includeCommercial,
    includeCost,
  });
  const materialId = text(formData, "materialId");
  if (!materialId) {
    return {
      ...INITIAL_MATERIAL_FORM_STATE,
      values,
      error: "The material was not specified.",
    };
  }

  const fields = readFields(formData, includeCommercial, includeCost);
  const fieldErrors: MaterialFieldErrors = { ...fields.fieldErrors };
  const image = readImage(formData);
  const imageFile = "file" in image ? image.file : null;
  if ("error" in image) fieldErrors.image = image.error;
  const parsedMinimums = parseLocationMinimumEntries(formData.entries());
  if (parsedMinimums.error) {
    fieldErrors.location_minimums = parsedMinimums.error;
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ...INITIAL_MATERIAL_FORM_STATE, values, fieldErrors };
  }

  let existingMinimums: Record<string, number | null>;
  try {
    existingMinimums = await loadLocationMinimums(materialId, session.phone);
  } catch (error) {
    return {
      ...INITIAL_MATERIAL_FORM_STATE,
      values,
      error: messageFor(
        error,
        "Current per-location minimums could not load.",
      ),
    };
  }
  const minimumChanges = diffLocationMinimums(
    parsedMinimums.values,
    existingMinimums,
  );

  // Re-sending an unchanged (possibly now-inactive) default location would
  // trip the backend's LOCATION_INACTIVE rule. Omit it unless it changed.
  const payload: Record<string, unknown> = { ...fields.values };
  const originalDefault = text(formData, "original_default_location_id");
  if ((payload.default_location_id ?? null) === (originalDefault || null)) {
    delete payload.default_location_id;
  }

  try {
    await apiPatch<MaterialMaster>(
      `/v1/materials/${materialId}`,
      payload,
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    if (error instanceof ApiError) {
      return materialFormErrorState({
        code: error.code,
        message: error.message,
        fields: error.fields,
        values,
        fallback: "The material could not be saved.",
      });
    }
    return {
      ...INITIAL_MATERIAL_FORM_STATE,
      values,
      error:
        error instanceof Error && error.message
          ? error.message
          : "The material could not be saved.",
    };
  }

  let imageError: string | null = null;
  if (imageFile) {
    try {
      await uploadImage(materialId, imageFile, session.phone);
    } catch (error) {
      imageError = messageFor(error, "The image could not be uploaded.");
    }
  }
  const minimumErrors = await applyLocationMinimums(
    materialId,
    minimumChanges,
    session.phone,
  );

  const problems: string[] = [];
  if (imageError) problems.push(`the image failed: ${imageError}`);
  if (minimumErrors.length > 0) {
    problems.push(`per-location minimums failed: ${minimumErrors.join(" ")}`);
  }
  revalidatePath(MATERIALS_PATH);
  revalidatePath("/inventory");
  revalidatePath(`/inventory/materials/${materialId}`);
  revalidatePath("/inventory/locations");
  if (problems.length > 0) {
    redirect(
      `${MATERIALS_PATH}?updated=1&error=${encodeURIComponent(
        `Material saved, but ${problems.join("; ")}`,
      )}`,
    );
  }
  redirect(`${MATERIALS_PATH}?updated=1`);
}

export async function toggleMaterialActiveAction(formData: FormData) {
  const session = await requireRole(INVENTORY_ROLES);
  const materialId = text(formData, "materialId");
  const active = text(formData, "active") === "true";
  if (!materialId) fail("The material was not specified.");

  try {
    await apiPatch<MaterialMaster>(
      `/v1/materials/${materialId}`,
      { active: !active },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    fail(messageFor(error, "The material status could not be changed."));
  }

  revalidatePath(MATERIALS_PATH);
  revalidatePath("/inventory");
  redirect(`${MATERIALS_PATH}?updated=1`);
}

export async function removeMaterialImageAction(formData: FormData) {
  const session = await requireRole(INVENTORY_ROLES);
  const materialId = text(formData, "materialId");
  if (!materialId) fail("The material was not specified.");

  try {
    await apiDelete(`/v1/materials/${materialId}/image`, session.phone);
  } catch (error) {
    const message =
      error instanceof ApiError && error.status === 404
        ? "This material has no image to remove."
        : messageFor(error, "The image could not be removed.");
    fail(message);
  }

  revalidatePath(MATERIALS_PATH);
  revalidatePath("/inventory");
  redirect(`${MATERIALS_PATH}?updated=1`);
}

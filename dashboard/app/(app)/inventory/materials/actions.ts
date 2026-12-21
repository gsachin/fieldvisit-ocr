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
  diffLocationMinimums,
  overrideMap,
  parseLocationMinimumEntries,
  type LocationMinimumChange,
} from "@/lib/material-minimums";
import { validateMaterialPricing } from "@/lib/material-pricing";

const MATERIALS_PATH = "/inventory/materials";
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

type ParsedFields =
  | { values: Record<string, unknown> }
  | { error: string };
type ParsedImage = { file: File | null } | { error: string };

function fail(message: string): never {
  redirect(`${MATERIALS_PATH}?error=${encodeURIComponent(message)}`);
}

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function messageFor(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  switch (error.code) {
    case "MATERIAL_ALREADY_EXISTS":
      return "A material with that code already exists.";
    case "BARCODE_DUPLICATE":
      return "Another material already uses that barcode.";
    case "PART_NUMBER_DUPLICATE":
      return "Another material already uses that part number.";
    case "MATERIAL_IMAGE_TOO_LARGE":
      return "The image must be 5 MB or smaller.";
    case "MATERIAL_IMAGE_INVALID":
      return "Use a JPEG, PNG or WebP image.";
    case "COMMERCIAL_FIELD_FORBIDDEN":
      return "Only master-data or system admins can edit pricing, cost, chargeability, GST or HSN/SAC.";
    case "LOCATION_ID_REQUIRED":
      return "Choose a stock location from the list. Free-text locations are no longer accepted.";
    case "LOCATION_INACTIVE":
      return error.message;
    case "MATERIAL_UNIT_LOCKED":
      return "Unit cannot change because stock or ledger history exists for this material. Create a new material if the unit is different.";
    case "MATERIAL_SERIALISED_LOCKED":
      return "Serial tracking cannot change while stock, holds or pending movements exist.";
    case "MATERIAL_HAS_STOCK":
    case "MATERIAL_HAS_HOLDS":
    case "MATERIAL_HAS_PENDING_TXNS":
    case "MATERIAL_INACTIVE":
      return error.message;
    case "VALIDATION_FAILED":
      return error.fields[0]?.message ?? error.message;
    case "FORBIDDEN":
      return "Your role cannot edit the material master.";
    default:
      return error.message;
  }
}

function readFields(
  formData: FormData,
  includeCommercial: boolean,
  includeCost: boolean,
): ParsedFields {
  const name = text(formData, "name");
  const unit = text(formData, "unit");
  if (!name) return { error: "Material name is required." };
  if (!unit) return { error: "Unit is required." };

  const description = text(formData, "description");
  const category = text(formData, "category");
  const partNumber = text(formData, "part_number");
  const barcode = text(formData, "barcode");
  if (description.length > 2000) {
    return { error: "The description must be 2000 characters or fewer." };
  }
  if (category.length > 80) {
    return { error: "The category must be 80 characters or fewer." };
  }
  if (partNumber.length > 80) {
    return { error: "The part number must be 80 characters or fewer." };
  }
  if (barcode.length > 80) {
    return { error: "The barcode must be 80 characters or fewer." };
  }

  const minimumRaw = text(formData, "minimum_level");
  let minimumLevel: number | null = null;
  if (minimumRaw) {
    const parsed = Number(minimumRaw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return { error: "The minimum level must be zero or a positive number." };
    }
    minimumLevel = parsed;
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
      const firstError = Object.values(pricing.errors).find(
        (message) => typeof message === "string" && message.length > 0,
      );
      return { error: firstError ?? "Check the pricing fields." };
    }
    Object.assign(values, pricing.values);
  }
  return { values };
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

export async function createMaterialAction(formData: FormData) {
  const session = await requireRole(INVENTORY_ROLES);
  const includeCommercial = hasRole(session, MASTER_DATA_ROLES);
  const includeCost = includeCommercial && hasRole(session, COST_ROLES);
  const code = text(formData, "code");
  if (!code) fail("Material code is required.");
  if (code.length > 80) fail("The material code must be 80 characters or fewer.");

  const fields = readFields(formData, includeCommercial, includeCost);
  if ("error" in fields) fail(fields.error);
  const image = readImage(formData);
  if ("error" in image) fail(image.error);
  const parsedMinimums = parseLocationMinimumEntries(formData.entries());
  if (parsedMinimums.error) fail(parsedMinimums.error);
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
    fail(messageFor(error, "The material could not be created."));
  }

  let imageError: string | null = null;
  if (image.file) {
    try {
      await uploadImage(material.id, image.file, session.phone);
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
  const chargeableQuery = createdChargeable ? "&chargeable=1" : "";
  revalidatePath(MATERIALS_PATH);
  revalidatePath("/inventory");
  revalidatePath(`/inventory/materials/${material.id}`);
  revalidatePath("/inventory/locations");
  if (problems.length > 0) {
    redirect(
      `${MATERIALS_PATH}?created=1${chargeableQuery}&error=${encodeURIComponent(
        `Material created, but ${problems.join("; ")}`,
      )}`,
    );
  }
  redirect(`${MATERIALS_PATH}?created=1${chargeableQuery}`);
}

export async function updateMaterialAction(formData: FormData) {
  const session = await requireRole(INVENTORY_ROLES);
  const includeCommercial = hasRole(session, MASTER_DATA_ROLES);
  const includeCost = includeCommercial && hasRole(session, COST_ROLES);
  const materialId = text(formData, "materialId");
  if (!materialId) fail("The material was not specified.");
  const failUpdate = (message: string): never => {
    redirect(
      `/inventory/materials/${materialId}/edit?error=${encodeURIComponent(message)}`,
    );
  };

  const fields = readFields(formData, includeCommercial, includeCost);
  if ("error" in fields) return failUpdate(fields.error);
  const image = readImage(formData);
  if ("error" in image) return failUpdate(image.error);
  const parsedMinimums = parseLocationMinimumEntries(formData.entries());
  if (parsedMinimums.error) return failUpdate(parsedMinimums.error);

  let existingMinimums: Record<string, number | null>;
  try {
    existingMinimums = await loadLocationMinimums(materialId, session.phone);
  } catch (error) {
    return failUpdate(
      messageFor(error, "Current per-location minimums could not load."),
    );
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
    failUpdate(messageFor(error, "The material could not be saved."));
  }

  let imageError: string | null = null;
  if (image.file) {
    try {
      await uploadImage(materialId, image.file, session.phone);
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

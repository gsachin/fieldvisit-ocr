"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  ApiError,
  apiDelete,
  apiPatch,
  apiPost,
  apiPutForm,
} from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import type { MaterialMaster } from "@/domain/types";

const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

type MaterialValues = {
  name: string;
  description: string | null;
  unit: string;
  category: string | null;
  part_number: string | null;
  barcode: string | null;
  hsn_sac: string | null;
  gst_rate_bp: number | null;
  serialised: boolean;
  default_location_id: string | null;
  minimum_level: number | null;
};

type ParsedFields = { values: MaterialValues } | { error: string };
type ParsedImage = { file: File | null } | { error: string };

function fail(message: string): never {
  redirect(`/admin/materials?error=${encodeURIComponent(message)}`);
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
    case "FORBIDDEN":
      return "Your role cannot edit the material master.";
    default:
      return error.message;
  }
}

function readFields(formData: FormData): ParsedFields {
  const name = text(formData, "name");
  const unit = text(formData, "unit");
  if (!name) return { error: "Material name is required." };
  if (!unit) return { error: "Unit is required." };

  const description = text(formData, "description");
  const category = text(formData, "category");
  const partNumber = text(formData, "part_number");
  const barcode = text(formData, "barcode");
  const hsnSac = text(formData, "hsn_sac");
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
  if (hsnSac.length > 20) {
    return { error: "The HSN/SAC must be 20 characters or fewer." };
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

  const gstRaw = text(formData, "gst_rate_bp");
  let gstRateBp: number | null = null;
  if (gstRaw) {
    const parsed = Number(gstRaw);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 10000) {
      return { error: "GST rate must be a whole number between 0 and 10000 basis points." };
    }
    gstRateBp = parsed;
  }

  const defaultLocationId = text(formData, "default_location_id");
  return {
    values: {
      name,
      description: description || null,
      unit,
      category: category || null,
      part_number: partNumber || null,
      barcode: barcode || null,
      hsn_sac: hsnSac || null,
      gst_rate_bp: gstRateBp,
      serialised: formData.get("serialised") === "on",
      default_location_id: defaultLocationId || null,
      minimum_level: minimumLevel,
    },
  };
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

export async function createMaterialAction(formData: FormData) {
  const session = await requireRole(MASTER_DATA_ROLES);
  const code = text(formData, "code");
  if (!code) fail("Material code is required.");
  if (code.length > 80) fail("The material code must be 80 characters or fewer.");

  const fields = readFields(formData);
  if ("error" in fields) fail(fields.error);
  const image = readImage(formData);
  if ("error" in image) fail(image.error);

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

  revalidatePath("/admin/materials");
  revalidatePath("/inventory");
  if (imageError) {
    redirect(
      `/admin/materials?created=1&error=${encodeURIComponent(
        `Material created, but the image failed: ${imageError}`,
      )}`,
    );
  }
  redirect("/admin/materials?created=1");
}

export async function updateMaterialAction(formData: FormData) {
  const session = await requireRole(MASTER_DATA_ROLES);
  const materialId = text(formData, "materialId");
  if (!materialId) fail("The material was not specified.");

  const fields = readFields(formData);
  if ("error" in fields) fail(fields.error);
  const image = readImage(formData);
  if ("error" in image) fail(image.error);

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
    fail(messageFor(error, "The material could not be saved."));
  }

  let imageError: string | null = null;
  if (image.file) {
    try {
      await uploadImage(materialId, image.file, session.phone);
    } catch (error) {
      imageError = messageFor(error, "The image could not be uploaded.");
    }
  }

  revalidatePath("/admin/materials");
  revalidatePath("/inventory");
  if (imageError) {
    redirect(
      `/admin/materials?updated=1&error=${encodeURIComponent(
        `Material saved, but the image failed: ${imageError}`,
      )}`,
    );
  }
  redirect("/admin/materials?updated=1");
}

export async function toggleMaterialActiveAction(formData: FormData) {
  const session = await requireRole(MASTER_DATA_ROLES);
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

  revalidatePath("/admin/materials");
  revalidatePath("/inventory");
  redirect("/admin/materials?updated=1");
}

export async function removeMaterialImageAction(formData: FormData) {
  const session = await requireRole(MASTER_DATA_ROLES);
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

  revalidatePath("/admin/materials");
  revalidatePath("/inventory");
  redirect("/admin/materials?updated=1");
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPatch } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import type { Model } from "@/domain/types";

export async function updateModelAction(formData: FormData) {
  const session = await requireRole(MASTER_DATA_ROLES);
  const modelId = String(formData.get("modelId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const brand = String(formData.get("brand") ?? "").trim();
  const family = String(formData.get("family") ?? "").trim();
  const description = String(formData.get("public_description") ?? "").trim();
  const active = String(formData.get("active") ?? "true") === "true";
  const websitePublished = formData.get("website_published") === "on";

  if (!modelId || !name) {
    redirect(
      `/admin/models?error=${encodeURIComponent("The model was not valid.")}`,
    );
  }

  try {
    await apiPatch<Model>(
      `/v1/models/${modelId}`,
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
    const message =
      error instanceof ApiError ? error.message : "The model could not be saved.";
    redirect(`/admin/models?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/admin/models");
  redirect("/admin/models?updated=1");
}

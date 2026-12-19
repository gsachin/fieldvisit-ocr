"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPatch, apiPost } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import type { ServiceType } from "@/domain/types";

function checklistFrom(formData: FormData): string[] {
  return String(formData.get("checklist") ?? "")
    .split("\n")
    .map((item) => item.trim())
    .filter(Boolean);
}

export async function createServiceTypeAction(formData: FormData) {
  const session = await requireRole(MASTER_DATA_ROLES);
  const code = String(formData.get("code") ?? "").trim();
  const label = String(formData.get("label") ?? "").trim();
  const requiresApproval = formData.get("requires_approval") === "on";

  if (!code || !label) {
    redirect(
      `/admin/service-types?error=${encodeURIComponent("Enter a code and a label.")}`,
    );
  }

  try {
    await apiPost<ServiceType>(
      "/v1/service-types",
      {
        code,
        label,
        requires_approval: requiresApproval,
        checklist: checklistFrom(formData),
      },
      session.phone,
    );
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "The service type could not be saved.";
    redirect(`/admin/service-types?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/admin/service-types");
  redirect("/admin/service-types?created=1");
}

export async function updateServiceTypeAction(formData: FormData) {
  const session = await requireRole(MASTER_DATA_ROLES);
  const serviceTypeId = String(formData.get("serviceTypeId") ?? "");
  const label = String(formData.get("label") ?? "").trim();
  const active = String(formData.get("active") ?? "true") === "true";
  const requiresApproval = formData.get("requires_approval") === "on";

  if (!serviceTypeId || !label) {
    redirect(
      `/admin/service-types?error=${encodeURIComponent("The service type was not valid.")}`,
    );
  }

  try {
    await apiPatch<ServiceType>(
      `/v1/service-types/${serviceTypeId}`,
      {
        label,
        active,
        requires_approval: requiresApproval,
        checklist: checklistFrom(formData),
      },
      session.phone,
    );
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "The service type could not be saved.";
    redirect(`/admin/service-types?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/admin/service-types");
  redirect("/admin/service-types?updated=1");
}

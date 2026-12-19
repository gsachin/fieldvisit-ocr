"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPatch, apiPost } from "@/infrastructure/api";
import { SYSTEM_ADMIN_ROLES, requireRole } from "@/infrastructure/auth";
import type { UserAdmin } from "@/domain/types";

export async function createUserAction(formData: FormData) {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);
  const phone = String(formData.get("phone") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim() || null;
  const employeeCode = String(formData.get("employee_code") ?? "").trim() || null;
  const roles = formData.getAll("roles").map(String).filter(Boolean);
  const teamId = String(formData.get("team_id") ?? "") || null;

  if (!phone || !name) {
    redirect(
      `/admin/users?error=${encodeURIComponent("Enter a phone number and a name.")}`,
    );
  }

  try {
    await apiPost<UserAdmin>(
      "/v1/users",
      {
        phone,
        name,
        email,
        employee_code: employeeCode,
        roles,
        team_id: teamId,
        status: "active",
      },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "The user could not be created.";
    redirect(`/admin/users?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/admin/users");
  redirect("/admin/users?created=1");
}

export async function updateUserAction(formData: FormData) {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);
  const userId = String(formData.get("userId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const status = String(formData.get("status") ?? "active");
  const roles = formData.getAll("roles").map(String).filter(Boolean);
  const teamId = String(formData.get("team_id") ?? "") || null;

  if (!userId || !name) {
    redirect(
      `/admin/users?error=${encodeURIComponent("The user was not valid.")}`,
    );
  }

  try {
    await apiPatch<UserAdmin>(
      `/v1/users/${userId}`,
      { name, status, roles, team_id: teamId },
      session.phone,
    );
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "The user could not be saved.";
    redirect(`/admin/users?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/admin/users");
  redirect("/admin/users?updated=1");
}

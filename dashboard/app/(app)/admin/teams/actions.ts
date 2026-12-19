"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPatch, apiPost } from "@/infrastructure/api";
import { SYSTEM_ADMIN_ROLES, requireRole } from "@/infrastructure/auth";
import type { TeamAdmin } from "@/domain/types";

export async function createTeamAction(formData: FormData) {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);
  const name = String(formData.get("name") ?? "").trim();
  const managerId = String(formData.get("manager_user_id") ?? "") || null;

  if (!name) {
    redirect(
      `/admin/teams?error=${encodeURIComponent("Enter a team name.")}`,
    );
  }

  try {
    await apiPost<TeamAdmin>(
      "/v1/teams",
      { name, manager_user_id: managerId },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "The team could not be created.";
    redirect(`/admin/teams?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/admin/teams");
  redirect("/admin/teams?created=1");
}

export async function updateTeamAction(formData: FormData) {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);
  const teamId = String(formData.get("teamId") ?? "");
  const name = String(formData.get("name") ?? "").trim();
  const managerId = String(formData.get("manager_user_id") ?? "") || null;

  if (!teamId || !name) {
    redirect(
      `/admin/teams?error=${encodeURIComponent("The team was not valid.")}`,
    );
  }

  try {
    await apiPatch<TeamAdmin>(
      `/v1/teams/${teamId}`,
      { name, manager_user_id: managerId },
      session.phone,
    );
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "The team could not be saved.";
    redirect(`/admin/teams?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/admin/teams");
  redirect("/admin/teams?updated=1");
}

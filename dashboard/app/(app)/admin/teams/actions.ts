"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPatch, apiPost } from "@/infrastructure/api";
import { SYSTEM_ADMIN_ROLES, requireRole } from "@/infrastructure/auth";
import type { TeamAdmin } from "@/domain/types";
import {
  normalizeTeamError,
  TEAM_MESSAGES,
  teamFormValuesFromFormData,
  type TeamFormState,
} from "@/lib/teams-admin";

export async function createTeamAction(
  _previousState: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);
  const values = teamFormValuesFromFormData(formData);
  const name = values.name.trim();
  const managerId = values.manager_user_id || null;

  if (!name) {
    return normalizeTeamError(
      {
        code: "VALIDATION_FAILED",
        message: TEAM_MESSAGES.nameRequired,
        fields: [{ field: "name", message: TEAM_MESSAGES.nameRequired }],
      },
      values,
      "create",
    );
  }

  let created: TeamAdmin;
  try {
    created = await apiPost<TeamAdmin>(
      "/v1/teams",
      { name, manager_user_id: managerId },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    if (error instanceof ApiError) {
      return normalizeTeamError(
        { code: error.code, message: error.message, fields: error.fields },
        values,
        "create",
      );
    }
    return normalizeTeamError({}, values, "create");
  }

  revalidatePath("/admin/teams");
  redirect(
    `/admin/teams?created=1&edit=${encodeURIComponent(created.id)}#team-${created.id}`,
  );
}

export async function updateTeamAction(
  _previousState: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);
  const values = teamFormValuesFromFormData(formData);
  const teamId = String(formData.get("teamId") ?? "");
  const name = values.name.trim();
  const managerId = values.manager_user_id || null;

  if (!teamId) {
    return normalizeTeamError(
      { code: "VALIDATION_FAILED", message: TEAM_MESSAGES.invalidTeam },
      values,
      "edit",
    );
  }
  if (!name) {
    return normalizeTeamError(
      {
        code: "VALIDATION_FAILED",
        message: TEAM_MESSAGES.nameRequired,
        fields: [{ field: "name", message: TEAM_MESSAGES.nameRequired }],
      },
      values,
      "edit",
    );
  }

  let updated: TeamAdmin;
  try {
    updated = await apiPatch<TeamAdmin>(
      `/v1/teams/${encodeURIComponent(teamId)}`,
      { name, manager_user_id: managerId },
      session.phone,
    );
  } catch (error) {
    if (error instanceof ApiError) {
      return normalizeTeamError(
        { code: error.code, message: error.message, fields: error.fields },
        values,
        "edit",
      );
    }
    return normalizeTeamError({}, values, "edit");
  }

  revalidatePath("/admin/teams");
  const savedId = updated?.id || teamId;
  redirect(
    `/admin/teams?updated=1&edit=${encodeURIComponent(savedId)}#team-${savedId}`,
  );
}

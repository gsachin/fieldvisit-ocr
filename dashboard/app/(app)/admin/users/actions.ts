"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPatch, apiPost } from "@/infrastructure/api";
import { SYSTEM_ADMIN_ROLES, requireRole } from "@/infrastructure/auth";
import type { UserAdmin } from "@/domain/types";
import {
  normalizeUserError,
  USER_MESSAGES,
  userFormValuesFromFormData,
  type UserFormState,
} from "@/lib/users-admin";

function failure(
  error: unknown,
  values: ReturnType<typeof userFormValuesFromFormData>,
  mode: "create" | "edit",
): UserFormState {
  if (error instanceof ApiError) {
    return normalizeUserError(
      { code: error.code, message: error.message, fields: error.fields },
      values,
      mode,
    );
  }
  return normalizeUserError({}, values, mode);
}

export async function createUserAction(
  _previousState: UserFormState,
  formData: FormData,
): Promise<UserFormState> {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);
  const values = userFormValuesFromFormData(formData);
  const phone = values.phone.trim();
  const name = values.name.trim();
  const email = values.email.trim() || null;
  const employeeCode = values.employee_code.trim() || null;
  const teamId = values.team_id || null;

  if (!phone || !name) {
    return normalizeUserError(
      { code: "VALIDATION_FAILED", message: USER_MESSAGES.blankCreate },
      values,
      "create",
    );
  }

  let created: UserAdmin;
  try {
    created = await apiPost<UserAdmin>(
      "/v1/users",
      {
        phone,
        name,
        email,
        employee_code: employeeCode,
        roles: values.roles,
        team_id: teamId,
        status: "active",
      },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    return failure(error, values, "create");
  }

  revalidatePath("/admin/users");
  redirect(
    `/admin/users?created=1&edit=${encodeURIComponent(created.id)}#user-${created.id}`,
  );
}

export async function updateUserAction(
  _previousState: UserFormState,
  formData: FormData,
): Promise<UserFormState> {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);
  const values = userFormValuesFromFormData(formData);
  const userId = String(formData.get("userId") ?? "");
  const name = values.name.trim();

  if (!userId) {
    return normalizeUserError(
      { code: "VALIDATION_FAILED", message: USER_MESSAGES.invalidUser },
      values,
      "edit",
    );
  }
  if (!name) {
    return normalizeUserError(
      {
        code: "VALIDATION_FAILED",
        message: USER_MESSAGES.nameRequired,
        fields: [{ field: "name", message: USER_MESSAGES.nameRequired }],
      },
      values,
      "edit",
    );
  }

  let updated: UserAdmin;
  try {
    updated = await apiPatch<UserAdmin>(
      `/v1/users/${encodeURIComponent(userId)}`,
      {
        name,
        status: values.status,
        roles: values.roles,
        team_id: values.team_id || null,
      },
      session.phone,
    );
  } catch (error) {
    return failure(error, values, "edit");
  }

  revalidatePath("/admin/users");
  const savedId = updated?.id || userId;
  redirect(
    `/admin/users?updated=1&edit=${encodeURIComponent(savedId)}#user-${savedId}`,
  );
}

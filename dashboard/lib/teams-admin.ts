// Flow 17: admin Teams form copy, active-manager options and structured error
// mapping. Mirrors the live backend team validation and active-manager rule.

import type { TeamAdmin, UserAdmin } from "../domain/types";
import { roleLabel } from "../domain/access";

export const TEAM_FIELD_HINTS = {
  createManager:
    "The list contains active users only — a suspended user cannot be chosen. They see tickets for this team; leave as No manager if not decided yet.",
  editManager:
    "Only active users appear in this list. Leave as No manager if the team has no manager yet.",
} as const;

export const TEAM_MESSAGES = {
  nameRequired: "Enter a team name.",
  managerRequired: "Choose an active user as the team manager.",
  managerGuidance:
    "The selected manager is suspended or no longer available. Pick an active user or No manager, then save again.",
  blankNameGuidanceCreate:
    "The team was not saved — type the name and choose Create team again.",
  blankNameGuidanceEdit:
    "The team was not saved — type the name and choose Save changes again.",
  created: "Team created.",
  updated: "Team updated.",
  roleDenied: "Your role cannot manage teams.",
  invalidTeam: "The team was not valid. Reload the list and try again.",
  createFallback: "The team could not be created.",
  saveFallback: "The team could not be saved.",
} as const;

export type TeamFormMode = "create" | "edit";

export interface TeamManagerOption {
  id: string;
  name: string;
  label: string;
}

export interface TeamFormValues {
  name: string;
  manager_user_id: string;
}

export interface TeamFormState {
  error: string | null;
  errorCode: string | null;
  bannerNote: string | null;
  fieldErrors: Record<string, string>;
  values: TeamFormValues;
}

export interface TeamApiErrorInput {
  code?: string;
  message?: string;
  fields?: { field?: string; message?: string }[];
}

export function managerOptionLabel(user: UserAdmin): string {
  return user.roles.length > 0
    ? `${user.name} · ${roleLabel(user.roles[0])}`
    : user.name;
}

export function activeManagerOptions(users: UserAdmin[]): TeamManagerOption[] {
  return users
    .filter((user) => user.status === "active")
    .slice()
    .sort((left, right) => left.name.localeCompare(right.name))
    .map((user) => ({
      id: user.id,
      name: user.name,
      label: managerOptionLabel(user),
    }));
}

export function activeManagerId(
  team: TeamAdmin,
  options: TeamManagerOption[],
): string {
  if (!team.manager_user_id) return "";
  return options.some((option) => option.id === team.manager_user_id)
    ? team.manager_user_id
    : "";
}

export function teamMemberCountLabel(count: number): string {
  return `${count} ${count === 1 ? "member" : "members"}`;
}

export function teamCardSummary(team: TeamAdmin): string {
  const manager = team.manager_name
    ? `Manager: ${team.manager_name}`
    : team.manager_user_id
      ? "Manager: unavailable"
      : "No manager";
  return `${manager} · ${teamMemberCountLabel(team.member_count)}`;
}

export function emptyTeamFormValues(): TeamFormValues {
  return { name: "", manager_user_id: "" };
}

export function teamFormValuesFromTeam(
  team: TeamAdmin,
  options?: TeamManagerOption[],
): TeamFormValues {
  return {
    name: team.name,
    manager_user_id: options
      ? activeManagerId(team, options)
      : (team.manager_user_id ?? ""),
  };
}

export function teamFormValuesFromFormData(formData: FormData): TeamFormValues {
  return {
    name: String(formData.get("name") ?? ""),
    manager_user_id: String(formData.get("manager_user_id") ?? ""),
  };
}

export function initialTeamFormState(
  values: TeamFormValues = emptyTeamFormValues(),
): TeamFormState {
  return {
    error: null,
    errorCode: null,
    bannerNote: null,
    fieldErrors: {},
    values,
  };
}

export function normalizeTeamError(
  error: TeamApiErrorInput,
  values: TeamFormValues,
  mode: TeamFormMode,
): TeamFormState {
  const code = error.code ?? "";
  const message = (error.message ?? "").trim();
  const fieldList = error.fields ?? [];
  const fieldError = (field: string) =>
    fieldList.find((candidate) => candidate.field === field)?.message ?? null;

  if (code === "FORBIDDEN") {
    return {
      error: message || TEAM_MESSAGES.roleDenied,
      errorCode: code,
      bannerNote: null,
      fieldErrors: {},
      values,
    };
  }

  const managerField = fieldError("manager_user_id");
  if (managerField || message === "The manager is not available.") {
    const banner = managerField || TEAM_MESSAGES.managerRequired;
    return {
      error: banner,
      errorCode: code || null,
      bannerNote: TEAM_MESSAGES.managerGuidance,
      fieldErrors: { manager_user_id: banner },
      values,
    };
  }

  const nameField = fieldError("name");
  if (
    message === "Enter the team name." ||
    message === TEAM_MESSAGES.nameRequired ||
    nameField === "Enter the team name." ||
    nameField === TEAM_MESSAGES.nameRequired
  ) {
    return {
      error: TEAM_MESSAGES.nameRequired,
      errorCode: code || null,
      bannerNote:
        mode === "create"
          ? TEAM_MESSAGES.blankNameGuidanceCreate
          : TEAM_MESSAGES.blankNameGuidanceEdit,
      fieldErrors: { name: TEAM_MESSAGES.nameRequired },
      values,
    };
  }

  if (code === "VALIDATION_FAILED") {
    const fieldErrors: Record<string, string> = {};
    for (const field of fieldList) {
      if (!field.field || !field.message) continue;
      fieldErrors[field.field] = field.message;
    }
    const banner =
      message ||
      fieldList.find((field) => field.message)?.message ||
      (mode === "create"
        ? TEAM_MESSAGES.createFallback
        : TEAM_MESSAGES.saveFallback);
    return {
      error: banner,
      errorCode: code,
      bannerNote: "Everything you typed is kept.",
      fieldErrors,
      values,
    };
  }

  return {
    error:
      message ||
      (mode === "create"
        ? TEAM_MESSAGES.createFallback
        : TEAM_MESSAGES.saveFallback),
    errorCode: code || null,
    bannerNote: null,
    fieldErrors: {},
    values,
  };
}

/** Flow 08 rows 76/78: direct link from a team card to its members on Users. */
export function teamMembersHref(teamId: string): string {
  return `/admin/users?team=${encodeURIComponent(teamId)}`;
}

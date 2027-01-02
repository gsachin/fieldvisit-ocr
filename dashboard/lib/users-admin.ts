// Flow 17: admin Users form copy, options and structured error mapping.
// Mirrors live backend validation messages and the existing six-role list;
// no API rules change here.

import type { UserAdmin } from "../domain/types";
import { ROLE_LABELS, roleLabel } from "../domain/access";

export const ROLE_OPTIONS: { code: string; label: string }[] = [
  { code: "field_visitor", label: "Field visitor / service engineer" },
  { code: "reporting_manager", label: "Reporting manager" },
  { code: "master_data_admin", label: "Master-data administrator" },
  { code: "inventory_user", label: "Inventory / store user" },
  { code: "website_admin", label: "Website / content administrator" },
  { code: "system_admin", label: "System administrator" },
];

export const USER_STATUSES = [
  "active",
  "suspended",
  "pending_verification",
] as const;

export const USER_FIELD_HINTS = {
  phone: "Digits with country code; 7–15 digits are accepted.",
  email: "Optional. Must be unique when entered.",
  employee_code: "Optional. Must be unique when entered.",
  team: "Controls which team the user belongs to; team scope decides which tickets a manager sees.",
  roles:
    "Choose one or more roles. If no role is ticked, the account is created as Field visitor.",
  status: "Set to suspended to deactivate the account.",
} as const;

export const USER_MESSAGES = {
  blankCreate: "Enter a phone number and a name.",
  phoneInvalid: "Phone number is not valid.",
  duplicatePhone: "A user with this phone number already exists.",
  duplicateEmail: "A user with this email already exists.",
  duplicateEmployeeCode: "A user with this employee code already exists.",
  nameRequired: "Enter the user name.",
  ownRolesStatus: "You cannot change your own roles or status.",
  roleDenied: "Your role cannot manage users.",
  invalidUser: "The user was not valid. Reload the list and try again.",
  createFallback: "The user could not be created.",
  saveFallback: "The user could not be saved.",
  coverageBoth:
    "At least two active inventory approvers and two active override approvers are required so another person can approve every movement. Assign another eligible approver before removing this role or suspending this account.",
  coverageNormal:
    "At least two active inventory approvers are required so another person can approve every movement. Assign another eligible approver before removing this role or suspending this account.",
  coverageOverride:
    "At least two active override approvers (inventory user or system admin) are required so negative-stock overrides can be approved by another person. Assign another override approver before removing this role or suspending this account.",
} as const;

export type UserFormMode = "create" | "edit";

export interface UserFormValues {
  phone: string;
  name: string;
  email: string;
  employee_code: string;
  team_id: string;
  roles: string[];
  status: string;
}

export interface UserErrorAnatomyRow {
  label: string;
  value: string;
}

export interface UserErrorAnatomy {
  whatHappened: string;
  why: string;
  whatToDo: string;
  extra?: UserErrorAnatomyRow[];
}

export interface UserFormState {
  error: string | null;
  errorCode: string | null;
  bannerNote: string | null;
  fieldErrors: Record<string, string>;
  values: UserFormValues;
  anatomy: UserErrorAnatomy | null;
}

export interface UserApiErrorInput {
  code?: string;
  message?: string;
  fields?: { field?: string; message?: string }[];
}

export function userStatusLabel(status: string): string {
  return status.replaceAll("_", " ");
}

export function emptyUserFormValues(): UserFormValues {
  return {
    phone: "",
    name: "",
    email: "",
    employee_code: "",
    team_id: "",
    roles: [],
    status: "active",
  };
}

export function userFormValuesFromUser(user: UserAdmin): UserFormValues {
  return {
    phone: user.phone,
    name: user.name,
    email: user.email ?? "",
    employee_code: user.employee_code ?? "",
    team_id: user.team?.id ?? "",
    roles: [...user.roles],
    status: user.status,
  };
}

export function userFormValuesFromFormData(formData: FormData): UserFormValues {
  return {
    phone: String(formData.get("phone") ?? ""),
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    employee_code: String(formData.get("employee_code") ?? ""),
    team_id: String(formData.get("team_id") ?? ""),
    roles: formData.getAll("roles").map(String).filter(Boolean),
    status: String(formData.get("status") ?? "active") || "active",
  };
}

export function initialUserFormState(
  values: UserFormValues = emptyUserFormValues(),
): UserFormState {
  return {
    error: null,
    errorCode: null,
    bannerNote: null,
    fieldErrors: {},
    values,
    anatomy: null,
  };
}

function coverageKind(detail: string): "both" | "normal" | "override" | "unknown" {
  if (
    detail.includes(
      "two active inventory approvers and two active override approvers",
    )
  ) {
    return "both";
  }
  if (detail.includes("two active override approvers")) return "override";
  if (detail.includes("two active inventory approvers")) return "normal";
  return "unknown";
}

function coverageAnatomy(
  detail: string,
  values: UserFormValues,
): UserErrorAnatomy {
  const kind = coverageKind(detail);
  const accountName = values.name.trim() || "This account";
  if (kind === "both") {
    return {
      whatHappened: `The change to ${accountName} was not saved.`,
      why: "Removing this role or suspending the account would leave fewer than two active inventory approvers and fewer than two active override approvers.",
      whatToDo:
        "Assign another eligible approver first, then make this change.",
    };
  }
  if (kind === "override") {
    return {
      whatHappened: `The change to ${accountName} was not saved.`,
      why: "Removing this role or suspending the account would leave fewer than two active override approvers (inventory user or system admin).",
      whatToDo:
        "Assign another eligible approver first, then make this change.",
    };
  }
  if (kind === "normal") {
    return {
      whatHappened: `The change to ${accountName} was not saved.`,
      why: "Removing this role or suspending the account would leave fewer than two active inventory approvers, and nobody can approve their own movement.",
      whatToDo:
        "Assign another eligible approver first, then make this change.",
      extra: [
        {
          label: "Override group",
          value:
            "At least two active override approvers (inventory user or system admin) must also remain.",
        },
      ],
    };
  }
  return {
    whatHappened: `The change to ${accountName} was not saved.`,
    why: "The change would leave fewer than two active approvers in a required approval group.",
    whatToDo: "Assign another eligible approver first, then make this change.",
  };
}

export function normalizeUserError(
  error: UserApiErrorInput,
  values: UserFormValues,
  mode: UserFormMode,
): UserFormState {
  const code = error.code ?? "";
  const message = (error.message ?? "").trim();
  const notCreated = mode === "create" ? "The new staff account was not created." : "The staff account was not saved.";
  const keptNote =
    mode === "create"
      ? "The account was not created; everything you typed is kept."
      : "The account was not saved; everything you typed is kept.";
  const again = mode === "create" ? "Create user again" : "save again";

  if (code === "USER_ALREADY_REGISTERED") {
    const phone = values.phone.trim() || "entered";
    return {
      error: USER_MESSAGES.duplicatePhone,
      errorCode: code,
      bannerNote: keptNote,
      fieldErrors: {},
      values,
      anatomy: {
        whatHappened: notCreated,
        why: `The phone number ${phone} already belongs to another account. Phone, email and employee code must be unique.`,
        whatToDo:
          mode === "create"
            ? "Search the list and edit the existing account, or enter a different phone number and Create user again."
            : "Enter a different phone number and save again.",
      },
    };
  }

  if (code === "EMAIL_EXISTS") {
    const email = values.email.trim() || "This email address";
    return {
      error: USER_MESSAGES.duplicateEmail,
      errorCode: code,
      bannerNote: keptNote,
      fieldErrors: {},
      values,
      anatomy: {
        whatHappened: notCreated,
        why: `The email address ${email} is already used by another account. Phone, email and employee code must be unique.`,
        whatToDo: `Use a different email address, or leave the field blank, then ${again}.`,
      },
    };
  }

  if (code === "EMPLOYEE_CODE_EXISTS") {
    const employeeCode = values.employee_code.trim() || "This employee code";
    return {
      error: USER_MESSAGES.duplicateEmployeeCode,
      errorCode: code,
      bannerNote: keptNote,
      fieldErrors: {},
      values,
      anatomy: {
        whatHappened: notCreated,
        why: `The employee code ${employeeCode} is already used by another account. Phone, email and employee code must be unique.`,
        whatToDo: `Use a different employee code, or leave the field blank, then ${again}.`,
      },
    };
  }

  if (code === "APPROVER_COVERAGE_REQUIRED") {
    const detail = message || USER_MESSAGES.coverageNormal;
    return {
      error: detail,
      errorCode: code,
      bannerNote: "Nothing was changed; everything you typed is kept.",
      fieldErrors: {},
      values,
      anatomy: coverageAnatomy(detail, values),
    };
  }

  if (code === "FORBIDDEN") {
    if (message === USER_MESSAGES.ownRolesStatus) {
      return {
        error: USER_MESSAGES.ownRolesStatus,
        errorCode: code,
        bannerNote: "Name, team and other fields can still be saved.",
        fieldErrors: {},
        values,
        anatomy: {
          whatHappened: "The change to roles or status was rejected.",
          why: "You are signed in as this account — self-approval and self-elevation are not allowed.",
          whatToDo:
            "Ask another system administrator to change your roles or status. Name, team and other fields can still be saved.",
        },
      };
    }
    return {
      error: message || USER_MESSAGES.roleDenied,
      errorCode: code,
      bannerNote: null,
      fieldErrors: {},
      values,
      anatomy: null,
    };
  }

  if (code === "VALIDATION_FAILED") {
    const fieldErrors: Record<string, string> = {};
    for (const field of error.fields ?? []) {
      if (!field.field || !field.message) continue;
      fieldErrors[field.field] = field.message;
    }
    const banner =
      message ||
      error.fields?.find((field) => field.message)?.message ||
      (mode === "create"
        ? USER_MESSAGES.createFallback
        : USER_MESSAGES.saveFallback);
    if (banner === USER_MESSAGES.phoneInvalid) {
      fieldErrors.phone = USER_MESSAGES.phoneInvalid;
    }
    if (banner === USER_MESSAGES.nameRequired) {
      fieldErrors.name = USER_MESSAGES.nameRequired;
    }
    return {
      error: banner,
      errorCode: code,
      bannerNote: "Everything you typed is kept.",
      fieldErrors,
      values,
      anatomy: null,
    };
  }

  return {
    error:
      message ||
      (mode === "create"
        ? USER_MESSAGES.createFallback
        : USER_MESSAGES.saveFallback),
    errorCode: code || null,
    bannerNote: null,
    fieldErrors: {},
    values,
    anatomy: null,
  };
}

// Flow 08 row 75: canonical role display note (all seven backend roles).
export const CANONICAL_ROLE_ORDER = [
  "reporting_manager",
  "master_data_admin",
  "inventory_user",
  "accounts",
  "website_admin",
  "system_admin",
  "field_visitor",
] as const;

export function canonicalRoleDisplayNames(): string[] {
  return CANONICAL_ROLE_ORDER.map((code) => roleLabel(code));
}

export const ROLE_DISPLAY_NOTE = {
  intro:
    "Roles use the canonical display names below everywhere in the console; raw role codes are never shown as labels.",
  implicitFieldVisitor:
    "Accounts created by registration or CLI without an explicit role are shown as Field visitor. Whether to keep an implicit “Field visitor” caption is a product policy decision (D5/A10).",
  accountsRole:
    "Accounts user is a live role and is displayed canonically for existing accounts; it is not offered in this form’s role checklist (Flow 17 Q5).",
} as const;

export const ROLE_DISPLAY_ALIASES: Record<string, string> = {
  field_visitor: ROLE_LABELS.field_visitor,
  reporting_manager: ROLE_LABELS.reporting_manager,
  master_data_admin: ROLE_LABELS.master_data_admin,
  inventory_user: ROLE_LABELS.inventory_user,
  website_admin: ROLE_LABELS.website_admin,
  system_admin: ROLE_LABELS.system_admin,
  accounts: ROLE_LABELS.accounts,
};

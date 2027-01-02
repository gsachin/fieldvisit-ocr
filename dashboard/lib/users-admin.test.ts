import { describe, expect, it } from "vitest";

import {
  emptyUserFormValues,
  normalizeUserError,
  ROLE_OPTIONS,
  USER_FIELD_HINTS,
  USER_MESSAGES,
  USER_STATUSES,
  userStatusLabel,
  type UserFormValues,
} from "./users-admin";

const values: UserFormValues = {
  phone: "+919811122334",
  name: "Priya Nair",
  email: "priya@example.test",
  employee_code: "EMP-0009",
  team_id: "team-1",
  roles: ["inventory_user"],
  status: "active",
};

describe("users-admin form copy", () => {
  it("lists the live six dashboard roles only", () => {
    expect(ROLE_OPTIONS.map((role) => role.code)).toEqual([
      "field_visitor",
      "reporting_manager",
      "master_data_admin",
      "inventory_user",
      "website_admin",
      "system_admin",
    ]);
    expect(ROLE_OPTIONS.some((role) => role.code === "accounts")).toBe(false);
    expect(ROLE_OPTIONS.map((role) => role.label)).toContain(
      "Field visitor / service engineer",
    );
  });

  it("keeps the live status options and field hints", () => {
    expect(USER_STATUSES).toEqual([
      "active",
      "suspended",
      "pending_verification",
    ]);
    expect(USER_FIELD_HINTS.phone).toContain("7–15 digits");
    expect(USER_FIELD_HINTS.email).toContain("unique");
    expect(USER_FIELD_HINTS.employee_code).toContain("unique");
    expect(USER_FIELD_HINTS.team).toContain("team scope");
    expect(USER_FIELD_HINTS.roles).toContain("Field visitor");
    expect(USER_FIELD_HINTS.status).toBe(
      "Set to suspended to deactivate the account.",
    );
    expect(userStatusLabel("pending_verification")).toBe(
      "pending verification",
    );
    expect(userStatusLabel("suspended")).toBe("suspended");
    expect(emptyUserFormValues()).toEqual({
      phone: "",
      name: "",
      email: "",
      employee_code: "",
      team_id: "",
      roles: [],
      status: "active",
    });
  });
});

describe("users-admin exact error messages and anatomy", () => {
  it("exposes the exact server/dashboard copy table", () => {
    expect(USER_MESSAGES.blankCreate).toBe(
      "Enter a phone number and a name.",
    );
    expect(USER_MESSAGES.phoneInvalid).toBe("Phone number is not valid.");
    expect(USER_MESSAGES.duplicatePhone).toBe(
      "A user with this phone number already exists.",
    );
    expect(USER_MESSAGES.duplicateEmail).toBe(
      "A user with this email already exists.",
    );
    expect(USER_MESSAGES.duplicateEmployeeCode).toBe(
      "A user with this employee code already exists.",
    );
    expect(USER_MESSAGES.nameRequired).toBe("Enter the user name.");
    expect(USER_MESSAGES.ownRolesStatus).toBe(
      "You cannot change your own roles or status.",
    );
    expect(USER_MESSAGES.coverageNormal).toBe(
      "At least two active inventory approvers are required so another person can approve every movement. Assign another eligible approver before removing this role or suspending this account.",
    );
    expect(USER_MESSAGES.coverageOverride).toBe(
      "At least two active override approvers (inventory user or system admin) are required so negative-stock overrides can be approved by another person. Assign another override approver before removing this role or suspending this account.",
    );
    expect(USER_MESSAGES.coverageBoth).toBe(
      "At least two active inventory approvers and two active override approvers are required so another person can approve every movement. Assign another eligible approver before removing this role or suspending this account.",
    );
  });

  it("maps duplicate phone, email and employee code with anatomy", () => {
    const phone = normalizeUserError(
      {
        code: "USER_ALREADY_REGISTERED",
        message: USER_MESSAGES.duplicatePhone,
      },
      { ...values, phone: "+919811122334" },
      "create",
    );
    expect(phone.error).toBe(USER_MESSAGES.duplicatePhone);
    expect(phone.errorCode).toBe("USER_ALREADY_REGISTERED");
    expect(phone.bannerNote).toContain("everything you typed is kept");
    expect(phone.anatomy?.whatHappened).toBe(
      "The new staff account was not created.",
    );
    expect(phone.anatomy?.why).toContain("+919811122334");
    expect(phone.anatomy?.whatToDo).toContain("Search the list");

    const email = normalizeUserError(
      { code: "EMAIL_EXISTS", message: USER_MESSAGES.duplicateEmail },
      values,
      "create",
    );
    expect(email.error).toBe(USER_MESSAGES.duplicateEmail);
    expect(email.anatomy?.why).toContain("priya@example.test");
    expect(email.anatomy?.whatToDo).toContain("different email address");

    const code = normalizeUserError(
      { code: "EMPLOYEE_CODE_EXISTS", message: USER_MESSAGES.duplicateEmployeeCode },
      { ...values, employee_code: "EMP-0009" },
      "create",
    );
    expect(code.error).toBe(USER_MESSAGES.duplicateEmployeeCode);
    expect(code.anatomy?.why).toContain("EMP-0009");
    expect(code.anatomy?.whatToDo).toContain("different employee code");
  });

  it("maps all three coverage variants and keeps the exact server detail", () => {
    const normal = normalizeUserError(
      {
        code: "APPROVER_COVERAGE_REQUIRED",
        message: USER_MESSAGES.coverageNormal,
        fields: [{ field: "roles", message: USER_MESSAGES.coverageNormal }],
      },
      values,
      "edit",
    );
    expect(normal.error).toBe(USER_MESSAGES.coverageNormal);
    expect(normal.errorCode).toBe("APPROVER_COVERAGE_REQUIRED");
    expect(normal.anatomy?.why).toContain("two active inventory approvers".replace("two", "fewer than two"));
    expect(normal.anatomy?.extra?.[0].label).toBe("Override group");
    expect(normal.fieldErrors).toEqual({});

    const override = normalizeUserError(
      {
        code: "APPROVER_COVERAGE_REQUIRED",
        message: USER_MESSAGES.coverageOverride,
      },
      values,
      "edit",
    );
    expect(override.error).toBe(USER_MESSAGES.coverageOverride);
    expect(override.anatomy?.why).toContain("override approvers");
    expect(override.anatomy?.extra).toBeUndefined();

    const both = normalizeUserError(
      {
        code: "APPROVER_COVERAGE_REQUIRED",
        message: USER_MESSAGES.coverageBoth,
      },
      values,
      "edit",
    );
    expect(both.error).toBe(USER_MESSAGES.coverageBoth);
    expect(both.anatomy?.why).toContain("inventory approvers");
    expect(both.anatomy?.why).toContain("override approvers");
  });

  it("maps own-account FORBIDDEN without exposing raw status codes", () => {
    const state = normalizeUserError(
      { code: "FORBIDDEN", message: USER_MESSAGES.ownRolesStatus },
      values,
      "edit",
    );
    expect(state.error).toBe(USER_MESSAGES.ownRolesStatus);
    expect(state.error).not.toContain("403");
    expect(state.error).not.toContain("FORBIDDEN");
    expect(state.bannerNote).toContain("Name, team and other fields");
    expect(state.anatomy?.whatHappened).toBe(
      "The change to roles or status was rejected.",
    );
    expect(state.anatomy?.whatToDo).toContain(
      "Ask another system administrator",
    );
  });

  it("maps validation fields and generic forbidden/fallback copy", () => {
    const phone = normalizeUserError(
      {
        code: "VALIDATION_FAILED",
        message: USER_MESSAGES.phoneInvalid,
        fields: [{ field: "phone", message: "Phone number has no digits." }],
      },
      { ...values, phone: "abc" },
      "create",
    );
    expect(phone.error).toBe(USER_MESSAGES.phoneInvalid);
    expect(phone.fieldErrors.phone).toBe(USER_MESSAGES.phoneInvalid);
    expect(phone.values.phone).toBe("abc");

    const name = normalizeUserError(
      {
        code: "VALIDATION_FAILED",
        message: USER_MESSAGES.nameRequired,
        fields: [{ field: "name", message: USER_MESSAGES.nameRequired }],
      },
      { ...values, name: "" },
      "edit",
    );
    expect(name.fieldErrors.name).toBe(USER_MESSAGES.nameRequired);

    const forbidden = normalizeUserError(
      { code: "FORBIDDEN", message: "Your role does not allow this action." },
      values,
      "edit",
    );
    expect(forbidden.error).toBe("Your role does not allow this action.");
    expect(forbidden.anatomy).toBeNull();

    const fallback = normalizeUserError({}, values, "create");
    expect(fallback.error).toBe(USER_MESSAGES.createFallback);
    expect(fallback.values).toBe(values);
  });
});

describe("canonical role display helpers", () => {
  it("lists all seven canonical role display names in display order with D5/A10 note", async () => {
    const mod = await import("./users-admin");
    expect(mod.canonicalRoleDisplayNames()).toEqual([
      "Reporting manager",
      "Master data admin",
      "Inventory user",
      "Accounts user",
      "Website admin",
      "System admin",
      "Field visitor",
    ]);
    expect(mod.ROLE_DISPLAY_NOTE.implicitFieldVisitor).toContain("D5/A10");
    expect(mod.ROLE_DISPLAY_NOTE.accountsRole).toContain(
      "not offered in this form",
    );
    expect(new Set(Object.values(mod.ROLE_DISPLAY_ALIASES))).toEqual(
      new Set(mod.canonicalRoleDisplayNames()),
    );
  });
});

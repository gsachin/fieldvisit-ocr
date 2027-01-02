import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiPost: vi.fn(),
  apiPatch: vi.fn(),
  requireRole: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/infrastructure/auth", () => ({
  SYSTEM_ADMIN_ROLES: ["system_admin"],
  requireRole: mocks.requireRole,
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code: string;
    fields: { field: string; message: string }[];
    constructor(
      message: string,
      status = 422,
      code = "VALIDATION_FAILED",
      fields: { field: string; message: string }[] = [],
    ) {
      super(message);
      this.status = status;
      this.code = code;
      this.fields = fields;
    }
  },
  apiPost: mocks.apiPost,
  apiPatch: mocks.apiPatch,
}));

import { ApiError } from "@/infrastructure/api";
import {
  initialUserFormState,
  USER_MESSAGES,
} from "@/lib/users-admin";
import { createUserAction, updateUserAction } from "./actions";

function formData(entries: Array<[string, string]>) {
  const data = new FormData();
  for (const [key, value] of entries) data.append(key, value);
  return data;
}

const createEntries: Array<[string, string]> = [
  ["phone", "+919877711223"],
  ["name", "Sneha Kulkarni"],
  ["email", "sneha@example.test"],
  ["employee_code", "EMP-0142"],
  ["team_id", "team-1"],
  ["roles", "reporting_manager"],
  ["roles", "inventory_user"],
];

describe("admin users actions", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.requireRole.mockResolvedValue({
      userId: "actor-1",
      name: "System Admin",
      phone: "+919700000001",
      roles: ["system_admin"],
    });
  });

  it("creates a user and redirects to the created banner and edit anchor", async () => {
    mocks.apiPost.mockResolvedValue({
      id: "new-user-1",
      phone: "+919877711223",
      name: "Sneha Kulkarni",
      roles: ["reporting_manager", "inventory_user"],
    });
    await createUserAction(initialUserFormState(), formData(createEntries));
    expect(mocks.requireRole).toHaveBeenCalledWith(["system_admin"]);
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/users",
      {
        phone: "+919877711223",
        name: "Sneha Kulkarni",
        email: "sneha@example.test",
        employee_code: "EMP-0142",
        roles: ["reporting_manager", "inventory_user"],
        team_id: "team-1",
        status: "active",
      },
      "+919700000001",
      expect.any(String),
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/users");
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/admin/users?created=1&edit=new-user-1#user-new-user-1",
    );
  });

  it("updates a user and redirects to the updated banner and edit anchor", async () => {
    mocks.apiPatch.mockResolvedValue({
      id: "user-2",
      phone: "+919811122334",
      name: "Priya Nair",
      roles: ["inventory_user", "system_admin"],
    });
    await updateUserAction(
      initialUserFormState(),
      formData([
        ["userId", "user-2"],
        ["phone", "+919811122334"],
        ["email", "priya@example.test"],
        ["employee_code", "EMP-0009"],
        ["name", "Priya Nair"],
        ["status", "suspended"],
        ["team_id", "team-1"],
        ["roles", "inventory_user"],
        ["roles", "system_admin"],
      ]),
    );
    expect(mocks.requireRole).toHaveBeenCalledWith(["system_admin"]);
    expect(mocks.apiPatch).toHaveBeenCalledWith(
      "/v1/users/user-2",
      {
        name: "Priya Nair",
        status: "suspended",
        roles: ["inventory_user", "system_admin"],
        team_id: "team-1",
      },
      "+919700000001",
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/users");
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/admin/users?updated=1&edit=user-2#user-user-2",
    );
  });

  it("returns blank-create error state with typed values and does not redirect", async () => {
    const state = await createUserAction(
      initialUserFormState(),
      formData([
        ["phone", ""],
        ["name", "Sneha Kulkarni"],
        ["email", "sneha@example.test"],
        ["employee_code", "EMP-0142"],
        ["team_id", "team-1"],
        ["roles", "reporting_manager"],
      ]),
    );
    expect(state.error).toBe(USER_MESSAGES.blankCreate);
    expect(state.values).toMatchObject({
      phone: "",
      name: "Sneha Kulkarni",
      email: "sneha@example.test",
      employee_code: "EMP-0142",
      team_id: "team-1",
      roles: ["reporting_manager"],
    });
    expect(mocks.apiPost).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("returns duplicate-phone error state with anatomy and preserved input", async () => {
    mocks.apiPost.mockRejectedValue(
      new ApiError(
        USER_MESSAGES.duplicatePhone,
        409,
        "USER_ALREADY_REGISTERED",
      ),
    );
    const state = await createUserAction(
      initialUserFormState(),
      formData(createEntries),
    );
    expect(state.error).toBe(USER_MESSAGES.duplicatePhone);
    expect(state.errorCode).toBe("USER_ALREADY_REGISTERED");
    expect(state.bannerNote).toContain("everything you typed is kept");
    expect(state.anatomy?.whatHappened).toBe(
      "The new staff account was not created.",
    );
    expect(state.anatomy?.why).toContain("+919877711223");
    expect(state.anatomy?.whatToDo).toContain("edit the existing account");
    expect(state.values).toMatchObject({
      phone: "+919877711223",
      name: "Sneha Kulkarni",
      email: "sneha@example.test",
      employee_code: "EMP-0142",
      team_id: "team-1",
      roles: ["reporting_manager", "inventory_user"],
    });
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    [
      "EMAIL_EXISTS",
      USER_MESSAGES.duplicateEmail,
      ["email", "sneha@example.test"],
      "sneha@example.test",
    ],
    [
      "EMPLOYEE_CODE_EXISTS",
      USER_MESSAGES.duplicateEmployeeCode,
      ["employee_code", "EMP-0142"],
      "EMP-0142",
    ],
  ] as const)(
    "passes through %s server copy with anatomy and preserved input",
    async (code, message, [field, value], expectedWhyFragment) => {
      mocks.apiPost.mockRejectedValue(new ApiError(message, 409, code));
      const entries = createEntries.map(([key, current]) =>
        key === field ? ([key, value] as [string, string]) : [key, current],
      );
      const state = await createUserAction(
        initialUserFormState(),
        formData(entries as Array<[string, string]>),
      );
      expect(state.error).toBe(message);
      expect(state.errorCode).toBe(code);
      expect(state.anatomy?.why).toContain(expectedWhyFragment);
      expect(state.values).toMatchObject({
        phone: "+919877711223",
        name: "Sneha Kulkarni",
        email: "sneha@example.test",
        employee_code: "EMP-0142",
      });
      expect(mocks.redirect).not.toHaveBeenCalled();
    },
  );

  it("passes through phone validation copy and keeps typed phone", async () => {
    mocks.apiPost.mockRejectedValue(
      new ApiError(
        USER_MESSAGES.phoneInvalid,
        422,
        "VALIDATION_FAILED",
        [{ field: "phone", message: "Phone number has no digits." }],
      ),
    );
    const state = await createUserAction(
      initialUserFormState(),
      formData(
        createEntries.map(([key, value]) =>
          key === "phone" ? ([key, "abc"] as [string, string]) : [key, value],
        ) as Array<[string, string]>,
      ),
    );
    expect(state.error).toBe(USER_MESSAGES.phoneInvalid);
    expect(state.errorCode).toBe("VALIDATION_FAILED");
    expect(state.fieldErrors.phone).toBe(USER_MESSAGES.phoneInvalid);
    expect(state.values.phone).toBe("abc");
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("returns coverage error state with exact server message and values", async () => {
    mocks.apiPatch.mockRejectedValue(
      new ApiError(
        USER_MESSAGES.coverageOverride,
        409,
        "APPROVER_COVERAGE_REQUIRED",
        [{ field: "roles", message: USER_MESSAGES.coverageOverride }],
      ),
    );
    const state = await updateUserAction(
      initialUserFormState(),
      formData([
        ["userId", "user-2"],
        ["name", "Priya Nair"],
        ["status", "suspended"],
        ["team_id", "team-1"],
        ["roles", "inventory_user"],
      ]),
    );
    expect(state.error).toBe(USER_MESSAGES.coverageOverride);
    expect(state.errorCode).toBe("APPROVER_COVERAGE_REQUIRED");
    expect(state.anatomy?.whatHappened).toContain("Priya Nair");
    expect(state.anatomy?.why).toContain("override approvers");
    expect(state.anatomy?.whatToDo).toContain("Assign another eligible approver");
    expect(state.values).toMatchObject({
      name: "Priya Nair",
      status: "suspended",
      team_id: "team-1",
      roles: ["inventory_user"],
    });
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("returns own-account FORBIDDEN state with anatomy", async () => {
    mocks.apiPatch.mockRejectedValue(
      new ApiError(USER_MESSAGES.ownRolesStatus, 403, "FORBIDDEN"),
    );
    const state = await updateUserAction(
      initialUserFormState(),
      formData([
        ["userId", "actor-1"],
        ["name", "System Admin"],
        ["status", "suspended"],
        ["team_id", ""],
        ["roles", "system_admin"],
      ]),
    );
    expect(state.error).toBe(USER_MESSAGES.ownRolesStatus);
    expect(state.errorCode).toBe("FORBIDDEN");
    expect(state.anatomy?.why).toContain("signed in as this account");
    expect(state.anatomy?.whatToDo).toContain(
      "Ask another system administrator",
    );
    expect(state.values).toMatchObject({
      name: "System Admin",
      status: "suspended",
      roles: ["system_admin"],
    });
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("returns edit blank-name state and preserves values", async () => {
    const state = await updateUserAction(
      initialUserFormState(),
      formData([
        ["userId", "user-2"],
        ["name", ""],
        ["status", "active"],
        ["team_id", "team-1"],
        ["roles", "inventory_user"],
      ]),
    );
    expect(state.error).toBe(USER_MESSAGES.nameRequired);
    expect(state.fieldErrors.name).toBe(USER_MESSAGES.nameRequired);
    expect(state.values.name).toBe("");
    expect(state.values.team_id).toBe("team-1");
    expect(mocks.apiPatch).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});

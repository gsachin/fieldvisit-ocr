// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actionMocks = vi.hoisted(() => ({
  createUserAction: vi.fn(),
  updateUserAction: vi.fn(),
}));

vi.mock("@/app/(app)/admin/users/actions", () => actionMocks);

import type { TeamAdmin, UserAdmin } from "@/domain/types";
import {
  initialUserFormState,
  normalizeUserError,
  ROLE_OPTIONS,
  USER_FIELD_HINTS,
  USER_MESSAGES,
} from "@/lib/users-admin";
import { UserCreateForm, UserEditForm } from "./AdminUserForms";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const teams: TeamAdmin[] = [
  {
    id: "team-1",
    name: "Pune Service Team",
    manager_user_id: null,
    manager_name: null,
    member_count: 2,
  },
  {
    id: "team-2",
    name: "Inventory Operations",
    manager_user_id: null,
    manager_name: null,
    member_count: 1,
  },
];

const editUser: UserAdmin = {
  id: "user-2",
  phone: "+919811122334",
  name: "Priya Nair",
  email: "priya@example.test",
  employee_code: "EMP-0009",
  status: "active",
  roles: ["inventory_user", "system_admin"],
  team: { id: "team-1", name: "Pune Service Team" },
  is_break_glass: false,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  actionMocks.createUserAction.mockReset();
  actionMocks.updateUserAction.mockReset();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderCreateForm() {
  await act(async () => {
    root.render(createElement(UserCreateForm, { teams }));
  });
}

async function renderEditForm() {
  await act(async () => {
    root.render(createElement(UserEditForm, { user: editUser, teams }));
  });
}

function input(name: string, value?: string): HTMLInputElement {
  const element = Array.from(container.querySelectorAll("input")).find(
    (candidate) =>
      candidate.name === name && (value === undefined || candidate.value === value),
  );
  if (!element) throw new Error(`missing input ${name}`);
  return element;
}

function select(name: string): HTMLSelectElement {
  const element = container.querySelector(
    `select[name="${name}"]`,
  ) as HTMLSelectElement | null;
  if (!element) throw new Error(`missing select ${name}`);
  return element;
}

function button(text: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll("button")).find(
    (candidate) => candidate.textContent?.trim() === text,
  );
  if (!found) throw new Error(`missing button ${text}`);
  return found;
}

async function setInputValue(element: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function setSelectValue(element: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(element, value);
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function click(element: HTMLElement) {
  await act(async () => {
    element.click();
  });
}

async function submitForm() {
  const form = container.querySelector("form");
  if (!form) throw new Error("missing form");
  await act(async () => {
    form.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });
}

describe("UserEditForm deactivate preset", () => {
  it("prefills suspended from the Deactivate action, focuses status and Cancel resets to the user status", async () => {
    await act(async () => {
      root.render(
        createElement(UserEditForm, {
          user: editUser,
          teams,
          initialStatus: "suspended",
          focusStatus: true,
        }),
      );
    });
    const status = select("status");
    expect(status.value).toBe("suspended");
    await act(async () => {
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
    });
    expect(document.activeElement).toBe(status);
    await click(button("Cancel"));
    expect(status.value).toBe("active");
  });
});

describe("UserCreateForm", () => {
  it("renders the live fields, hints, six role checkboxes and default-field hint", async () => {
    await renderCreateForm();
    expect(container.querySelector('input[name="phone"]')).not.toBeNull();
    expect(container.querySelector('input[name="name"]')).not.toBeNull();
    expect(container.querySelector('input[name="email"]')).not.toBeNull();
    expect(
      container.querySelector('input[name="employee_code"]'),
    ).not.toBeNull();
    const team = select("team_id");
    expect(Array.from(team.options).map((option) => option.textContent)).toEqual([
      "No team",
      "Pune Service Team",
      "Inventory Operations",
    ]);
    const roles = Array.from(
      container.querySelectorAll<HTMLInputElement>('input[name="roles"]'),
    );
    expect(roles).toHaveLength(ROLE_OPTIONS.length);
    expect(roles.map((role) => role.value)).toEqual(
      ROLE_OPTIONS.map((role) => role.code),
    );
    expect(container.textContent).toContain(USER_FIELD_HINTS.phone);
    expect(container.textContent).toContain(USER_FIELD_HINTS.email);
    expect(container.textContent).toContain(USER_FIELD_HINTS.employee_code);
    expect(container.textContent).toContain(USER_FIELD_HINTS.team);
    expect(container.textContent).toContain(USER_FIELD_HINTS.roles);
    expect(container.querySelectorAll(".req")).toHaveLength(2);
    expect(container.querySelector(".field-row")).not.toBeNull();
  });

  it("submits typed values and multiple roles, then resets on Cancel", async () => {
    actionMocks.createUserAction.mockResolvedValueOnce(initialUserFormState());
    await renderCreateForm();
    await setInputValue(input("phone"), "+919877711223");
    await setInputValue(input("name"), "Sneha Kulkarni");
    await setInputValue(input("email"), "sneha@example.test");
    await setInputValue(input("employee_code"), "EMP-0142");
    await setSelectValue(select("team_id"), "team-1");
    await click(input("roles", "reporting_manager"));
    await click(input("roles", "inventory_user"));
    await submitForm();
    expect(actionMocks.createUserAction).toHaveBeenCalledTimes(1);
    const [, data] = actionMocks.createUserAction.mock.calls[0] as [
      unknown,
      FormData,
    ];
    expect(data.get("phone")).toBe("+919877711223");
    expect(data.get("name")).toBe("Sneha Kulkarni");
    expect(data.get("email")).toBe("sneha@example.test");
    expect(data.get("employee_code")).toBe("EMP-0142");
    expect(data.get("team_id")).toBe("team-1");
    expect(data.getAll("roles")).toEqual([
      "reporting_manager",
      "inventory_user",
    ]);
    await click(button("Cancel"));
    expect(input("phone").value).toBe("");
    expect(input("name").value).toBe("");
    expect(input("roles", "reporting_manager").checked).toBe(false);
    expect(input("roles", "inventory_user").checked).toBe(false);
  });

  it("shows duplicate-phone banner and A24 anatomy with typed values kept and no Retry", async () => {
    actionMocks.createUserAction.mockResolvedValueOnce(
      normalizeUserError(
        {
          code: "USER_ALREADY_REGISTERED",
          message: USER_MESSAGES.duplicatePhone,
        },
        {
          phone: "+919811122334",
          name: "Sneha Kulkarni",
          email: "sneha@example.test",
          employee_code: "EMP-0142",
          team_id: "team-1",
          roles: ["reporting_manager"],
          status: "active",
        },
        "create",
      ),
    );
    await renderCreateForm();
    await setInputValue(input("phone"), "+919811122334");
    await setInputValue(input("name"), "Sneha Kulkarni");
    await setInputValue(input("email"), "sneha@example.test");
    await setInputValue(input("employee_code"), "EMP-0142");
    await setSelectValue(select("team_id"), "team-1");
    await click(input("roles", "reporting_manager"));
    await submitForm();
    const alert = container.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain(USER_MESSAGES.duplicatePhone);
    expect(alert.textContent).toContain("everything you typed is kept");
    const anatomy = container.querySelector(".user-error-anatomy") as HTMLElement;
    expect(anatomy.textContent).toContain("What happened");
    expect(anatomy.textContent).toContain("Why");
    expect(anatomy.textContent).toContain("What to do");
    expect(anatomy.textContent).toContain("+919811122334");
    expect(anatomy.textContent).toContain("edit the existing account");
    expect(input("phone").value).toBe("+919811122334");
    expect(input("name").value).toBe("Sneha Kulkarni");
    expect(input("email").value).toBe("sneha@example.test");
    expect(input("employee_code").value).toBe("EMP-0142");
    expect(select("team_id").value).toBe("team-1");
    expect(input("roles", "reporting_manager").checked).toBe(true);
    expect(
      Array.from(container.querySelectorAll("button")).some((candidate) =>
        /retry/i.test(candidate.textContent ?? ""),
      ),
    ).toBe(false);
    await click(button("Cancel"));
    expect(container.querySelector(".user-error-panel")).toBeNull();
    expect(input("phone").value).toBe("");
  });

  it("clears the error when a field is edited while keeping all other typed values", async () => {
    actionMocks.createUserAction.mockResolvedValueOnce(
      normalizeUserError(
        {
          code: "USER_ALREADY_REGISTERED",
          message: USER_MESSAGES.duplicatePhone,
        },
        {
          phone: "+919811122334",
          name: "Sneha Kulkarni",
          email: "sneha@example.test",
          employee_code: "EMP-0142",
          team_id: "team-1",
          roles: ["reporting_manager"],
          status: "active",
        },
        "create",
      ),
    );
    await renderCreateForm();
    await setInputValue(input("phone"), "+919811122334");
    await setInputValue(input("name"), "Sneha Kulkarni");
    await setInputValue(input("email"), "sneha@example.test");
    await setInputValue(input("employee_code"), "EMP-0142");
    await setSelectValue(select("team_id"), "team-1");
    await click(input("roles", "reporting_manager"));
    await submitForm();
    expect(container.querySelector(".user-error-panel")).not.toBeNull();
    await setInputValue(input("phone"), "+919877711223");
    expect(container.querySelector(".user-error-panel")).toBeNull();
    expect(input("phone").value).toBe("+919877711223");
    expect(input("name").value).toBe("Sneha Kulkarni");
    expect(input("email").value).toBe("sneha@example.test");
    expect(input("employee_code").value).toBe("EMP-0142");
    expect(select("team_id").value).toBe("team-1");
    expect(input("roles", "reporting_manager").checked).toBe(true);
  });
});

describe("UserEditForm", () => {
  it("renders the account card fields, status hint, prechecked roles and no delete", async () => {
    await renderEditForm();
    expect(container.textContent).toContain("+919811122334");
    expect(container.textContent).toContain("priya@example.test");
    expect(container.textContent).toContain("EMP-0009");
    const name = input("name");
    expect(name.value).toBe("Priya Nair");
    expect(name.required).toBe(true);
    expect(container.querySelector(".req")).not.toBeNull();
    const status = select("status");
    expect(Array.from(status.options).map((option) => option.value)).toEqual([
      "active",
      "suspended",
      "pending_verification",
    ]);
    expect(Array.from(status.options).map((option) => option.textContent)).toEqual(
      ["active", "suspended", "pending verification"],
    );
    expect(status.value).toBe("active");
    expect(container.textContent).toContain(USER_FIELD_HINTS.status);
    expect(status.getAttribute("aria-describedby")).toBe(
      `edit-status-hint-${editUser.id}`,
    );
    const team = select("team_id");
    expect(team.value).toBe("team-1");
    expect(
      Array.from(team.options).map((option) => option.textContent),
    ).toContain("No team");
    const roles = Array.from(
      container.querySelectorAll<HTMLInputElement>('input[name="roles"]'),
    );
    expect(roles).toHaveLength(6);
    expect(roles.map((role) => role.value)).not.toContain("accounts");
    expect(
      roles.filter((role) => role.checked).map((role) => role.value),
    ).toEqual(["inventory_user", "system_admin"]);
    expect(
      container.querySelector('input[name="userId"]')?.getAttribute("value"),
    ).toBe(editUser.id);
    expect(container.textContent).toContain("Save changes");
    expect(container.textContent).toContain("Cancel");
    expect(container.textContent).not.toContain("Delete");
  });

  it("resets edited values and roles to the current account on Cancel", async () => {
    await renderEditForm();
    await setInputValue(input("name"), "Changed Name");
    await setSelectValue(select("status"), "suspended");
    await click(input("roles", "system_admin"));
    await click(button("Cancel"));
    expect(input("name").value).toBe("Priya Nair");
    expect(select("status").value).toBe("active");
    expect(input("roles", "system_admin").checked).toBe(true);
  });

  it("shows coverage error with exact message, link and preserved edited values", async () => {
    actionMocks.updateUserAction.mockResolvedValueOnce(
      normalizeUserError(
        {
          code: "APPROVER_COVERAGE_REQUIRED",
          message: USER_MESSAGES.coverageNormal,
        },
        {
          ...editUser,
          phone: editUser.phone,
          email: editUser.email ?? "",
          employee_code: editUser.employee_code ?? "",
          team_id: "team-1",
          roles: ["system_admin"],
        },
        "edit",
      ),
    );
    await renderEditForm();
    await setInputValue(input("name"), "Priya Nair Updated");
    await setSelectValue(select("status"), "suspended");
    await setSelectValue(select("team_id"), "team-2");
    await click(input("roles", "inventory_user"));
    await submitForm();
    const alert = container.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain(USER_MESSAGES.coverageNormal);
    expect(container.querySelector(".user-error-anatomy")?.textContent).toContain(
      "Override group",
    );
    expect(container.querySelector(".user-error-link a")?.getAttribute("href")).toBe(
      "#approval-coverage",
    );
    expect(input("name").value).toBe("Priya Nair Updated");
    expect(select("status").value).toBe("suspended");
    expect(select("team_id").value).toBe("team-2");
    expect(input("roles", "inventory_user").checked).toBe(false);
    expect(input("roles", "system_admin").checked).toBe(true);
  });

  it("shows own-account error anatomy and no raw status codes", async () => {
    actionMocks.updateUserAction.mockResolvedValueOnce(
      normalizeUserError(
        { code: "FORBIDDEN", message: USER_MESSAGES.ownRolesStatus },
        {
          ...editUser,
          phone: editUser.phone,
          email: editUser.email ?? "",
          employee_code: editUser.employee_code ?? "",
          team_id: "team-1",
          roles: ["inventory_user", "system_admin"],
        },
        "edit",
      ),
    );
    await renderEditForm();
    await submitForm();
    const text = container.textContent ?? "";
    expect(text).toContain(USER_MESSAGES.ownRolesStatus);
    expect(text).toContain("What happened");
    expect(text).toContain("signed in as this account");
    expect(text).not.toContain("403");
    expect(text).not.toContain("FORBIDDEN");
  });
});

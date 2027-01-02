// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actionMocks = vi.hoisted(() => ({
  createTeamAction: vi.fn(),
  updateTeamAction: vi.fn(),
}));

vi.mock("@/app/(app)/admin/teams/actions", () => actionMocks);

import type { TeamAdmin } from "@/domain/types";
import {
  activeManagerOptions,
  initialTeamFormState,
  TEAM_FIELD_HINTS,
  TEAM_MESSAGES,
  normalizeTeamError,
  type TeamManagerOption,
} from "@/lib/teams-admin";
import { TeamCreateForm, TeamEditForm } from "./AdminTeamForms";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const team: TeamAdmin = {
  id: "team-1",
  name: "Pune Service Team",
  manager_user_id: "u-2",
  manager_name: "Arjun Deshmukh",
  member_count: 4,
};

const managers: TeamManagerOption[] = [
  { id: "u-1", name: "Sneha Kulkarni", label: "Sneha Kulkarni · Reporting manager" },
  { id: "u-2", name: "Arjun Deshmukh", label: "Arjun Deshmukh · Reporting manager" },
  { id: "u-3", name: "Priya Nair", label: "Priya Nair · Inventory user" },
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  actionMocks.createTeamAction.mockReset();
  actionMocks.updateTeamAction.mockReset();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderEdit() {
  await act(async () => {
    root.render(
      createElement(TeamEditForm, { team, managers }),
    );
  });
}

async function renderCreate() {
  await act(async () => {
    root.render(createElement(TeamCreateForm, { managers }));
  });
}

function input(id: string): HTMLInputElement {
  const element = container.querySelector(`#${id}`) as HTMLInputElement | null;
  if (!element) throw new Error(`missing input ${id}`);
  return element;
}

function select(id: string): HTMLSelectElement {
  const element = container.querySelector(`#${id}`) as HTMLSelectElement | null;
  if (!element) throw new Error(`missing select ${id}`);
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

describe("TeamCreateForm", () => {
  it("renders Name required, active-only role-labelled managers defaulting to No manager, hint and Cancel", async () => {
    await renderCreate();
    const name = input("new-team-name");
    expect(name.value).toBe("");
    expect(name.required).toBe(true);
    expect(name.getAttribute("placeholder")).toBe("Team name");
    expect(container.querySelector(".req")).not.toBeNull();
    const manager = select("new-team-manager");
    expect(manager.value).toBe("");
    expect(
      Array.from(manager.options).map((option) => option.textContent),
    ).toEqual([
      "No manager",
      "Sneha Kulkarni · Reporting manager",
      "Arjun Deshmukh · Reporting manager",
      "Priya Nair · Inventory user",
    ]);
    expect(container.textContent).toContain(TEAM_FIELD_HINTS.createManager);
    expect(container.textContent).toContain("Create team");
    expect(container.textContent).toContain("Cancel");
  });

  it("submits typed values and resets them on Cancel", async () => {
    actionMocks.createTeamAction.mockResolvedValueOnce(initialTeamFormState());
    await renderCreate();
    await setInputValue(input("new-team-name"), "Nagpur Service Team");
    await setSelectValue(select("new-team-manager"), "u-2");
    await submitForm();
    expect(actionMocks.createTeamAction).toHaveBeenCalledTimes(1);
    const [, data] = actionMocks.createTeamAction.mock.calls[0] as [
      unknown,
      FormData,
    ];
    expect(data.get("name")).toBe("Nagpur Service Team");
    expect(data.get("manager_user_id")).toBe("u-2");
    await click(button("Cancel"));
    expect(input("new-team-name").value).toBe("");
    expect(select("new-team-manager").value).toBe("");
  });

  it("shows blank-name outcome with guidance, keeps manager, clears on edit and has no Retry", async () => {
    actionMocks.createTeamAction.mockResolvedValueOnce(
      normalizeTeamError(
        {
          code: "VALIDATION_FAILED",
          message: "Enter the team name.",
          fields: [{ field: "name", message: "Enter the team name." }],
        },
        { name: "", manager_user_id: "u-2" },
        "create",
      ),
    );
    await renderCreate();
    await setSelectValue(select("new-team-manager"), "u-2");
    await submitForm();
    const alert = container.querySelector('.decision-form > .banner-error') as HTMLElement;
    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.textContent).toContain("Enter a team name.");
    expect(alert.textContent).toContain(
      "The team was not saved — type the name and choose Create team again.",
    );
    expect(select("new-team-manager").value).toBe("u-2");
    expect(input("new-team-name").value).toBe("");
    expect(container.querySelector(".field-error")?.textContent).toBe(
      "Enter a team name.",
    );
    expect(
      Array.from(container.querySelectorAll("button")).some((candidate) =>
        /retry/i.test(candidate.textContent ?? ""),
      ),
    ).toBe(false);
    await setInputValue(input("new-team-name"), "Nagpur Service Team");
    expect(container.querySelector(".banner-error")).toBeNull();
    expect(select("new-team-manager").value).toBe("u-2");
  });
});

describe("TeamEditForm", () => {
  it("renders Team name, active-only manager options with role labels, hint and Cancel", async () => {
    await renderEdit();
    const name = input("team-name-team-1");
    expect(name.value).toBe("Pune Service Team");
    expect(name.required).toBe(true);
    expect(container.querySelector(".req")).not.toBeNull();
    expect(container.textContent).toContain("Team name");
    const manager = select("team-manager-team-1");
    expect(manager.value).toBe("u-2");
    expect(
      Array.from(manager.options).map((option) => option.textContent),
    ).toEqual([
      "No manager",
      "Sneha Kulkarni · Reporting manager",
      "Arjun Deshmukh · Reporting manager",
      "Priya Nair · Inventory user",
    ]);
    expect(container.textContent).toContain(TEAM_FIELD_HINTS.editManager);
    expect(manager.getAttribute("aria-describedby")).toContain(
      "team-manager-hint-team-1",
    );
    expect(container.textContent).toContain("Save changes");
    expect(container.textContent).toContain("Cancel");
    expect(
      container.querySelector('input[name="teamId"]')?.getAttribute("value"),
    ).toBe("team-1");
  });

  it("submits teamId/name/manager and resets edited values on Cancel", async () => {
    actionMocks.updateTeamAction.mockResolvedValueOnce(initialTeamFormState());
    await renderEdit();
    await setInputValue(input("team-name-team-1"), "Pune Team Renamed");
    await setSelectValue(select("team-manager-team-1"), "u-3");
    await submitForm();
    expect(actionMocks.updateTeamAction).toHaveBeenCalledTimes(1);
    const [, data] = actionMocks.updateTeamAction.mock.calls[0] as [
      unknown,
      FormData,
    ];
    expect(data.get("teamId")).toBe("team-1");
    expect(data.get("name")).toBe("Pune Team Renamed");
    expect(data.get("manager_user_id")).toBe("u-3");
    await click(button("Cancel"));
    expect(input("team-name-team-1").value).toBe("Pune Service Team");
    expect(select("team-manager-team-1").value).toBe("u-2");
  });

  it("shows manager error banner/guidance, keeps edited values and clears on edit", async () => {
    actionMocks.updateTeamAction.mockResolvedValueOnce(
      normalizeTeamError(
        {
          code: "VALIDATION_FAILED",
          message: "The manager is not available.",
          fields: [
            {
              field: "manager_user_id",
              message: TEAM_MESSAGES.managerRequired,
            },
          ],
        },
        { name: "Pune Service Team Updated", manager_user_id: "u-3" },
        "edit",
      ),
    );
    await renderEdit();
    await setInputValue(input("team-name-team-1"), "Pune Service Team Updated");
    await setSelectValue(select("team-manager-team-1"), "u-3");
    await submitForm();
    const alert = container.querySelector('.decision-form > .banner-error') as HTMLElement;
    expect(alert.getAttribute("role")).toBe("alert");
    expect(alert.textContent).toContain(TEAM_MESSAGES.managerRequired);
    expect(alert.textContent).toContain("suspended or no longer available");
    expect(container.querySelector(".field-error")?.textContent).toBe(
      TEAM_MESSAGES.managerRequired,
    );
    expect(input("team-name-team-1").value).toBe("Pune Service Team Updated");
    expect(select("team-manager-team-1").value).toBe("u-3");
    expect(
      Array.from(container.querySelectorAll("button")).some((candidate) =>
        /retry/i.test(candidate.textContent ?? ""),
      ),
    ).toBe(false);
    await setInputValue(input("team-name-team-1"), "Pune Service Team Fixed");
    expect(container.querySelector(".banner-error")).toBeNull();
    expect(select("team-manager-team-1").value).toBe("u-3");
  });

  it("uses the passed active-only options and defaults an inactive manager to No manager", async () => {
    const activeManagers = activeManagerOptions([
      {
        id: "u-2",
        phone: "+91",
        name: "Arjun Deshmukh",
        email: null,
        employee_code: null,
        status: "suspended",
        roles: ["reporting_manager"],
        team: null,
        is_break_glass: false,
      },
    ]);
    await act(async () => {
      root.render(
        createElement(TeamEditForm, {
          team: { ...team, manager_user_id: "u-2" },
          managers: activeManagers,
        }),
      );
    });
    expect(activeManagers).toEqual([]);
    expect(select("team-manager-team-1").value).toBe("");
    expect(
      Array.from(select("team-manager-team-1").options).map(
        (option) => option.textContent,
      ),
    ).toEqual(["No manager"]);
  });
});

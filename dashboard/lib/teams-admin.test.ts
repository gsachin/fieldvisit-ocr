import { describe, expect, it } from "vitest";

import type { TeamAdmin, UserAdmin } from "@/domain/types";
import {
  activeManagerId,
  activeManagerOptions,
  initialTeamFormState,
  managerOptionLabel,
  normalizeTeamError,
  TEAM_FIELD_HINTS,
  TEAM_MESSAGES,
  teamCardSummary,
  teamFormValuesFromFormData,
  teamFormValuesFromTeam,
  teamMemberCountLabel,
  type TeamFormValues,
} from "./teams-admin";

const users: UserAdmin[] = [
  {
    id: "u-1",
    phone: "+919800000001",
    name: "Sneha Kulkarni",
    email: null,
    employee_code: null,
    status: "active",
    roles: ["reporting_manager"],
    team: null,
    is_break_glass: false,
  },
  {
    id: "u-2",
    phone: "+919800000002",
    name: "Arjun Deshmukh",
    email: null,
    employee_code: null,
    status: "active",
    roles: ["reporting_manager"],
    team: null,
    is_break_glass: false,
  },
  {
    id: "u-3",
    phone: "+919800000003",
    name: "Priya Nair",
    email: null,
    employee_code: null,
    status: "active",
    roles: ["inventory_user"],
    team: null,
    is_break_glass: false,
  },
  {
    id: "u-4",
    phone: "+919800000004",
    name: "Suspended User",
    email: null,
    employee_code: null,
    status: "suspended",
    roles: ["reporting_manager"],
    team: null,
    is_break_glass: false,
  },
  {
    id: "u-5",
    phone: "+919800000005",
    name: "No Role User",
    email: null,
    employee_code: null,
    status: "active",
    roles: [],
    team: null,
    is_break_glass: false,
  },
];

const team: TeamAdmin = {
  id: "team-1",
  name: "Pune Service Team",
  manager_user_id: "u-2",
  manager_name: "Arjun Deshmukh",
  member_count: 4,
};

const editValues: TeamFormValues = {
  name: "Pune Service Team",
  manager_user_id: "u-2",
};

describe("teams-admin copy and options", () => {
  it("offers only active users sorted by name with role suffix", () => {
    const options = activeManagerOptions(users);
    expect(options).toEqual([
      { id: "u-2", name: "Arjun Deshmukh", label: "Arjun Deshmukh · Reporting manager" },
      { id: "u-5", name: "No Role User", label: "No Role User" },
      { id: "u-3", name: "Priya Nair", label: "Priya Nair · Inventory user" },
      { id: "u-1", name: "Sneha Kulkarni", label: "Sneha Kulkarni · Reporting manager" },
    ]);
    expect(options.some((option) => option.id === "u-4")).toBe(false);
    expect(managerOptionLabel(users[2])).toBe("Priya Nair · Inventory user");
    expect(managerOptionLabel(users[4])).toBe("No Role User");
  });

  it("keeps exact manager hint copy and safe current-manager defaults", () => {
    expect(TEAM_FIELD_HINTS.editManager).toBe(
      "Only active users appear in this list. Leave as No manager if the team has no manager yet.",
    );
    expect(TEAM_FIELD_HINTS.createManager).toContain(
      "The list contains active users only — a suspended user cannot be chosen.",
    );
    expect(TEAM_FIELD_HINTS.createManager).toContain("They see tickets for this team");
    const options = activeManagerOptions(users);
    expect(activeManagerId(team, options)).toBe("u-2");
    expect(
      activeManagerId({ ...team, manager_user_id: "u-4" }, options),
    ).toBe("");
    expect(
      activeManagerId({ ...team, manager_user_id: null }, options),
    ).toBe("");
    expect(teamFormValuesFromTeam(team, options)).toEqual({
      name: "Pune Service Team",
      manager_user_id: "u-2",
    });
    expect(
      teamFormValuesFromTeam({ ...team, manager_user_id: "u-4" }, options),
    ).toEqual({
      name: "Pune Service Team",
      manager_user_id: "",
    });
  });

  it("formats list-card manager/member summaries with fallbacks", () => {
    expect(teamMemberCountLabel(0)).toBe("0 members");
    expect(teamMemberCountLabel(1)).toBe("1 member");
    expect(teamMemberCountLabel(4)).toBe("4 members");
    expect(teamCardSummary(team)).toBe(
      "Manager: Arjun Deshmukh · 4 members",
    );
    expect(teamCardSummary({ ...team, manager_user_id: null, manager_name: null, member_count: 0 })).toBe(
      "No manager · 0 members",
    );
    expect(
      teamCardSummary({
        ...team,
        manager_user_id: "u-999",
        manager_name: "External Manager",
        member_count: 1,
      }),
    ).toBe("Manager: External Manager · 1 member");
    expect(
      teamCardSummary({
        ...team,
        manager_user_id: "u-998",
        manager_name: null,
        member_count: 2,
      }),
    ).toBe("Manager: unavailable · 2 members");
  });

  it("reads form values and exposes initial state", () => {
    const data = new FormData();
    data.set("name", "Mumbai Service Team");
    data.set("manager_user_id", "u-1");
    expect(teamFormValuesFromFormData(data)).toEqual({
      name: "Mumbai Service Team",
      manager_user_id: "u-1",
    });
    expect(initialTeamFormState()).toEqual({
      error: null,
      errorCode: null,
      bannerNote: null,
      fieldErrors: {},
      values: { name: "", manager_user_id: "" },
    });
  });
});

describe("teams-admin exact outcomes and errors", () => {
  it("maps blank name to the mockup outcome and guidance", () => {
    expect(TEAM_MESSAGES.nameRequired).toBe("Enter a team name.");
    const create = normalizeTeamError(
      {
        code: "VALIDATION_FAILED",
        message: "Enter the team name.",
        fields: [{ field: "name", message: "Enter the team name." }],
      },
      { name: "", manager_user_id: "" },
      "create",
    );
    expect(create.error).toBe(TEAM_MESSAGES.nameRequired);
    expect(create.bannerNote).toBe(
      "The team was not saved — type the name and choose Create team again.",
    );
    expect(create.fieldErrors.name).toBe(TEAM_MESSAGES.nameRequired);

    const edit = normalizeTeamError(
      { code: "VALIDATION_FAILED", message: TEAM_MESSAGES.nameRequired },
      { name: "", manager_user_id: "u-2" },
      "edit",
    );
    expect(edit.bannerNote).toBe(
      "The team was not saved — type the name and choose Save changes again.",
    );
  });

  it("maps inactive manager field copy to banner plus guidance", () => {
    const state = normalizeTeamError(
      {
        code: "VALIDATION_FAILED",
        message: "The manager is not available.",
        fields: [
          {
            field: "manager_user_id",
            message: "Choose an active user as the team manager.",
          },
        ],
      },
      editValues,
      "edit",
    );
    expect(state.error).toBe("Choose an active user as the team manager.");
    expect(state.bannerNote).toBe(
      "The selected manager is suspended or no longer available. Pick an active user or No manager, then save again.",
    );
    expect(state.fieldErrors.manager_user_id).toBe(
      "Choose an active user as the team manager.",
    );
    expect(state.values).toBe(editValues);
  });

  it("maps role-denied and fallback errors plainly", () => {
    const forbidden = normalizeTeamError(
      { code: "FORBIDDEN", message: "Your role does not allow this action." },
      editValues,
      "edit",
    );
    expect(forbidden.error).toBe("Your role does not allow this action.");
    expect(forbidden.error).not.toContain("403");
    expect(forbidden.error).not.toContain("FORBIDDEN");
    const fallback = normalizeTeamError({}, editValues, "create");
    expect(fallback.error).toBe(TEAM_MESSAGES.createFallback);
    expect(fallback.values).toBe(editValues);
  });
});

describe("teamMembersHref", () => {
  it("links team cards to the Users page team filter with encoded id", async () => {
    const { teamMembersHref } = await import("./teams-admin");
    expect(teamMembersHref("team-1")).toBe("/admin/users?team=team-1");
    expect(teamMembersHref("team a/b")).toBe("/admin/users?team=team%20a%2Fb");
  });
});

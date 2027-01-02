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
  initialTeamFormState,
  TEAM_MESSAGES,
} from "@/lib/teams-admin";
import { createTeamAction, updateTeamAction } from "./actions";

function formData(entries: Array<[string, string]>) {
  const data = new FormData();
  for (const [key, value] of entries) data.append(key, value);
  return data;
}

describe("admin teams create action", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.requireRole.mockResolvedValue({
      userId: "actor-1",
      name: "System Admin",
      phone: "+919700000001",
      roles: ["system_admin"],
    });
  });

  it("creates a team and redirects to created banner + edit anchor", async () => {
    mocks.apiPost.mockResolvedValue({
      id: "team-new",
      name: "Nagpur Service Team",
      manager_user_id: null,
      manager_name: null,
      member_count: 0,
    });
    await createTeamAction(
      initialTeamFormState(),
      formData([
        ["name", "Nagpur Service Team"],
        ["manager_user_id", ""],
      ]),
    );
    expect(mocks.requireRole).toHaveBeenCalledWith(["system_admin"]);
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/teams",
      { name: "Nagpur Service Team", manager_user_id: null },
      "+919700000001",
      expect.any(String),
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/teams");
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/admin/teams?created=1&edit=team-new#team-team-new",
    );
  });

  it("returns blank-name create error state with guidance and keeps manager", async () => {
    const state = await createTeamAction(
      initialTeamFormState(),
      formData([
        ["name", ""],
        ["manager_user_id", "u-2"],
      ]),
    );
    expect(state.error).toBe(TEAM_MESSAGES.nameRequired);
    expect(state.bannerNote).toBe(
      "The team was not saved — type the name and choose Create team again.",
    );
    expect(state.values).toEqual({ name: "", manager_user_id: "u-2" });
    expect(mocks.apiPost).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("returns inactive-manager create error state with guidance", async () => {
    mocks.apiPost.mockRejectedValue(
      new ApiError(
        "The manager is not available.",
        422,
        "VALIDATION_FAILED",
        [
          {
            field: "manager_user_id",
            message: TEAM_MESSAGES.managerRequired,
          },
        ],
      ),
    );
    const state = await createTeamAction(
      initialTeamFormState(),
      formData([
        ["name", "Nagpur Service Team"],
        ["manager_user_id", "u-4"],
      ]),
    );
    expect(state.error).toBe(TEAM_MESSAGES.managerRequired);
    expect(state.bannerNote).toBe(TEAM_MESSAGES.managerGuidance);
    expect(state.values).toEqual({
      name: "Nagpur Service Team",
      manager_user_id: "u-4",
    });
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});

describe("admin teams update action", () => {
  beforeEach(() => {
    Object.values(mocks).forEach((mock) => mock.mockReset());
    mocks.requireRole.mockResolvedValue({
      userId: "actor-1",
      name: "System Admin",
      phone: "+919700000001",
      roles: ["system_admin"],
    });
  });

  it("updates a team and redirects to updated banner + edit anchor", async () => {
    mocks.apiPatch.mockResolvedValue({
      id: "team-1",
      name: "Pune Service Team Updated",
      manager_user_id: "u-2",
      manager_name: "Arjun Deshmukh",
      member_count: 4,
    });
    await updateTeamAction(
      initialTeamFormState(),
      formData([
        ["teamId", "team-1"],
        ["name", "Pune Service Team Updated"],
        ["manager_user_id", "u-2"],
      ]),
    );
    expect(mocks.requireRole).toHaveBeenCalledWith(["system_admin"]);
    expect(mocks.apiPatch).toHaveBeenCalledWith(
      "/v1/teams/team-1",
      {
        name: "Pune Service Team Updated",
        manager_user_id: "u-2",
      },
      "+919700000001",
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/teams");
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/admin/teams?updated=1&edit=team-1#team-team-1",
    );
  });

  it("returns blank-name error state with guidance and preserves values", async () => {
    const state = await updateTeamAction(
      initialTeamFormState(),
      formData([
        ["teamId", "team-1"],
        ["name", ""],
        ["manager_user_id", "u-2"],
      ]),
    );
    expect(state.error).toBe(TEAM_MESSAGES.nameRequired);
    expect(state.bannerNote).toBe(
      "The team was not saved — type the name and choose Save changes again.",
    );
    expect(state.fieldErrors.name).toBe(TEAM_MESSAGES.nameRequired);
    expect(state.values).toEqual({ name: "", manager_user_id: "u-2" });
    expect(mocks.apiPatch).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("returns inactive-manager error state with field copy/guidance and values", async () => {
    mocks.apiPatch.mockRejectedValue(
      new ApiError(
        "The manager is not available.",
        422,
        "VALIDATION_FAILED",
        [
          {
            field: "manager_user_id",
            message: "Choose an active user as the team manager.",
          },
        ],
      ),
    );
    const state = await updateTeamAction(
      initialTeamFormState(),
      formData([
        ["teamId", "team-1"],
        ["name", "Pune Service Team Updated"],
        ["manager_user_id", "u-4"],
      ]),
    );
    expect(state.error).toBe(TEAM_MESSAGES.managerRequired);
    expect(state.bannerNote).toBe(TEAM_MESSAGES.managerGuidance);
    expect(state.fieldErrors.manager_user_id).toBe(
      TEAM_MESSAGES.managerRequired,
    );
    expect(state.values).toEqual({
      name: "Pune Service Team Updated",
      manager_user_id: "u-4",
    });
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});

// @vitest-environment jsdom
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiGet: vi.fn() }));

vi.mock("@/infrastructure/api", () => ({
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  SYSTEM_ADMIN_ROLES: ["system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "System Admin",
    phone: "+919700000001",
    roles: ["system_admin"],
  }),
}));

vi.mock("@/app/(app)/admin/teams/actions", () => ({
  createTeamAction: vi.fn(),
  updateTeamAction: vi.fn(),
}));

import type { TeamAdmin, UserAdmin } from "@/domain/types";
import TeamsPage from "../app/(app)/admin/teams/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const team: TeamAdmin = {
  id: "team-1",
  name: "Pune Service Team",
  manager_user_id: "u-2",
  manager_name: "Arjun Deshmukh",
  member_count: 4,
};

const otherTeam: TeamAdmin = {
  id: "team-2",
  name: "Nagpur Service Team",
  manager_user_id: null,
  manager_name: null,
  member_count: 0,
};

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
    id: "u-4",
    phone: "+919800000004",
    name: "Suspended User",
    email: null,
    employee_code: null,
    status: "suspended",
    roles: ["inventory_user"],
    team: null,
    is_break_glass: false,
  },
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderPage(searchParams: Record<string, string> = {}) {
  const element = (await TeamsPage({
    searchParams: Promise.resolve(searchParams),
  })) as ReactElement;
  await act(async () => root.render(element));
}

function mockLoad(
  teams: TeamAdmin[] = [team, otherTeam],
  allUsers: UserAdmin[] = users,
) {
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path === "/v1/teams") return teams;
    if (path === "/v1/users?limit=200") return allUsers;
    throw new Error(`unexpected apiGet ${path}`);
  });
}

describe("TeamsPage Flow 17", () => {
  it("shows the Teams header, team count and strong updated banner", async () => {
    mockLoad();
    await renderPage({ updated: "1", edit: team.id });
    expect(container.querySelector("h1")?.textContent).toBe("Teams");
    expect(container.textContent).toContain(
      "Service teams and who manages them. Team scope controls which tickets a manager sees.",
    );
    expect(
      container.querySelector(".page-meta")?.querySelector("span")?.textContent,
    ).toBe("2");
    expect(container.querySelector(".page-meta")?.textContent).toContain(
      "teams",
    );
    const banner = container.querySelector(".banner-ok") as HTMLElement;
    expect(banner.getAttribute("role")).toBe("status");
    expect(banner.querySelector("strong")?.textContent).toBe("Team updated.");
  });

  it("shows the New team panel with Creates an empty team aside, active-only managers and Cancel", async () => {
    mockLoad();
    await renderPage();
    const panel = container.querySelector("#new-team") as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.querySelector(".panel-title")?.textContent).toBe("New team");
    expect(panel.querySelector(".panel-aside")?.textContent).toBe(
      "Creates an empty team",
    );
    const name = panel.querySelector('input[name="name"]') as HTMLInputElement;
    expect(name.required).toBe(true);
    expect(name.getAttribute("placeholder")).toBe("Team name");
    const manager = panel.querySelector(
      'select[name="manager_user_id"]',
    ) as HTMLSelectElement;
    expect(manager.value).toBe("");
    expect(Array.from(manager.options).map((option) => option.textContent)).toEqual([
      "No manager",
      "Arjun Deshmukh · Reporting manager",
      "Sneha Kulkarni · Reporting manager",
    ]);
    expect(panel.textContent).toContain(
      "The list contains active users only — a suspended user cannot be chosen. They see tickets for this team; leave as No manager if not decided yet.",
    );
    expect(panel.textContent).toContain("Create team");
    expect(panel.textContent).toContain("Cancel");
  });

  it("shows the strong Team created banner", async () => {
    mockLoad();
    await renderPage({ created: "1", edit: team.id });
    const banner = container.querySelector(".banner-ok") as HTMLElement;
    expect(banner.getAttribute("role")).toBe("status");
    expect(banner.querySelector("strong")?.textContent).toBe("Team created.");
  });

  it("renders the selected team edit card with active-only role-labelled managers and hint", async () => {
    mockLoad();
    await renderPage({ edit: team.id });
    const card = container.querySelector("#team-team-1") as HTMLElement;
    expect(card).not.toBeNull();
    expect(card.querySelector(".panel-title")?.textContent).toBe(
      "Pune Service Team",
    );
    expect(card.querySelector(".panel-aside")?.textContent).toContain(
      "4 members · edit",
    );
    const manager = card.querySelector(
      'select[name="manager_user_id"]',
    ) as HTMLSelectElement;
    expect(Array.from(manager.options).map((option) => option.textContent)).toEqual([
      "No manager",
      "Arjun Deshmukh · Reporting manager",
      "Sneha Kulkarni · Reporting manager",
    ]);
    expect(Array.from(manager.options).map((option) => option.textContent)).not.toContain(
      "Suspended User · Inventory user",
    );
    expect(card.textContent).toContain(
      "Only active users appear in this list. Leave as No manager if the team has no manager yet.",
    );
    expect(card.querySelector('input[name="name"]')).not.toBeNull();
    expect(card.textContent).toContain("Save changes");
    expect(card.textContent).toContain("Cancel");
  });

  it("does not render an edit card by default and shows Teams list cards with Edit team links", async () => {
    mockLoad();
    await renderPage();
    expect(container.querySelector("#team-team-1")).toBeNull();
    const cards = Array.from(container.querySelectorAll(".team-list-card"));
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain("Pune Service Team");
    expect(cards[0].textContent).toContain(
      "Manager: Arjun Deshmukh · 4 members",
    );
    expect(cards[0].querySelector(".team-edit-link")?.textContent).toBe(
      "Edit team",
    );
    expect(cards[0].querySelector(".team-edit-link")?.getAttribute("href")).toBe(
      "?edit=team-1#team-team-1",
    );
    expect(
      cards[0].querySelector(".team-members-link")?.textContent,
    ).toBe("Manage members");
    expect(
      cards[0].querySelector(".team-members-link")?.getAttribute("href"),
    ).toBe("/admin/users?team=team-1");
    expect(cards[1].textContent).toContain("Nagpur Service Team");
    expect(cards[1].textContent).toContain("No manager · 0 members");
    const teamsPanel = cards[0].closest(".panel") as HTMLElement;
    expect(teamsPanel.querySelector(".panel-aside")?.textContent).toBe(
      "2 teams",
    );
    const membersNote = Array.from(container.querySelectorAll(".panel")).find(
      (panel) =>
        panel.querySelector(".panel-title")?.textContent ===
        "Members are not added here",
    ) as HTMLElement;
    expect(membersNote).toBeDefined();
    expect(membersNote.textContent).toContain(
      "Team membership is set on each person: open Users, edit the account and choose the Team. The member count on each team card updates from those assignments — creating a team does not add members.",
    );
    expect(container.textContent).not.toContain("Outcomes & errors");
  });

  it("shows singular member count and fallback manager labels for cards", async () => {
    mockLoad(
      [
        {
          ...team,
          id: "team-3",
          name: "Mumbai Service Team",
          manager_user_id: "u-999",
          manager_name: "External Manager",
          member_count: 1,
        },
        {
          ...team,
          id: "team-4",
          name: "Pool Team",
          manager_user_id: "u-998",
          manager_name: null,
          member_count: 2,
        },
      ],
      users,
    );
    await renderPage({ edit: "team-3" });
    const cards = Array.from(container.querySelectorAll(".team-list-card"));
    expect(cards[0].textContent).toContain(
      "Manager: External Manager · 1 member",
    );
    expect(cards[0].textContent).not.toContain("1 members");
    expect(cards[1].textContent).toContain(
      "Manager: unavailable · 2 members",
    );
    expect(cards[0].className).toContain("team-list-card-selected");
    expect(container.querySelector("#team-team-3")).not.toBeNull();
  });

  it("shows a safe not-found warning for invalid or unknown edit ids", async () => {
    mockLoad();
    await renderPage({ edit: "missing team!" });
    expect(container.querySelector("#team-team-1")).toBeNull();
    const warn = container.querySelector(".banner-warn") as HTMLElement;
    expect(warn.textContent).toContain(
      "That team could not be found. Choose Edit team from the list.",
    );
  });
});

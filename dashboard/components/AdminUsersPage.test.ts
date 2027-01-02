// @vitest-environment jsdom
/** IU-007: admin users page shows approval coverage and assignment link. */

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

vi.mock("@/app/(app)/admin/users/actions", () => ({
  createUserAction: vi.fn(),
  updateUserAction: vi.fn(),
}));

import UsersPage from "../app/(app)/admin/users/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const admin = {
  id: "11111111-1111-4111-8111-111111111111",
  phone: "+919700000001",
  name: "Meera Joshi",
  email: null,
  employee_code: null,
  status: "active",
  roles: ["master_data_admin", "system_admin"],
  team: null,
  is_break_glass: false,
};

const coverageMissing = {
  minimum_required: 2,
  normal_approver_count: 1,
  override_approver_count: 1,
  normal_covered: false,
  override_covered: false,
  needs_attention: true,
  active_approvers: [
    {
      id: admin.id,
      name: admin.name,
      roles: ["master_data_admin", "system_admin"],
    },
  ],
};

const coverageReady = {
  ...coverageMissing,
  normal_approver_count: 2,
  override_approver_count: 2,
  normal_covered: true,
  override_covered: true,
  needs_attention: false,
  active_approvers: [
    ...coverageMissing.active_approvers,
    {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Nisha Rao",
      roles: ["inventory_user"],
    },
  ],
};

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
  const element = (await UsersPage({
    searchParams: Promise.resolve(searchParams),
  })) as ReactElement;
  await act(async () => root.render(element));
}

describe("UsersPage IU-007 approval coverage", () => {
  it("shows the Users header, coverage panel and active approvers sentence", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/users?limit=200") return [admin];
      if (path === "/v1/teams") return [];
      if (path === "/v1/admin/approval-coverage") return coverageReady;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.querySelector("h1")?.textContent).toBe("Users");
    expect(container.textContent).toContain(
      "Console and field accounts, assigned roles and active status. Role changes apply to the next request.",
    );
    expect(container.querySelector(".page-meta")?.textContent).toContain("accounts");
    const panel = container.querySelector("#approval-coverage") as HTMLElement;
    expect(panel.querySelector(".panel-title")?.textContent).toBe(
      "Approval coverage",
    );
    expect(panel.textContent).toContain(
      "Active inventory approvers eligible to decide movements:",
    );
    expect(panel.textContent).toContain("Nisha Rao");
    expect(panel.textContent).toContain("Inventory user");
    expect(panel.textContent).toContain("Meera Joshi");
    expect(panel.textContent).toContain(
      "Master data admin, System admin",
    );
    expect(panel.querySelectorAll("li")).toHaveLength(0);
    const createPanel = container.querySelector("#new-staff-account") as HTMLElement;
    expect(createPanel).not.toBeNull();
    expect(createPanel.textContent).toContain("Creates an active account");
    expect(createPanel.querySelector('select[name="team_id"]')).not.toBeNull();
    expect(createPanel.querySelectorAll('input[name="roles"]')).toHaveLength(6);
    const accountsTable = container.querySelector(".accounts-table");
    expect(accountsTable).not.toBeNull();
    expect(accountsTable?.textContent).toContain("Meera Joshi");
    expect(accountsTable?.textContent).toContain("+919700000001");
    expect(accountsTable?.textContent).toContain("Master data admin");
    expect(accountsTable?.textContent).toContain("System admin");
    expect(accountsTable?.textContent).toContain("—");
    expect(accountsTable?.textContent).toContain("Active");
    const editLink = accountsTable?.querySelector("a.accounts-edit-link");
    expect(editLink?.getAttribute("href")).toBe(
      `?edit=${admin.id}#user-${admin.id}`,
    );
    expect(container.querySelector(`#user-${admin.id}`)).toBeNull();
    expect(container.querySelector(".split-2")).not.toBeNull();
    const before = Array.from(container.querySelectorAll(".panel")).find(
      (panel) => panel.querySelector(".panel-title")?.textContent === "Before you create",
    );
    expect(before?.textContent).toContain("Role changes apply from the next request");
    expect(before?.textContent).toContain("Keep coverage covered");
    expect(before?.textContent).not.toContain("Accounts user is not in this list");
    expect(container.textContent).not.toContain("Exact messages you may see");
  });

  it("shows each account's team, role labels and Edit link in the Accounts table", async () => {
    const teamUser = {
      ...admin,
      id: "33333333-3333-4333-8333-333333333333",
      name: "Priya Nair",
      phone: "+919811122334",
      roles: ["inventory_user"],
      team: { id: "team-1", name: "Inventory Operations" },
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/users?limit=200") return [admin, teamUser];
      if (path === "/v1/teams") {
        return [
          {
            id: "team-1",
            name: "Inventory Operations",
            manager_user_id: null,
            manager_name: null,
            member_count: 1,
          },
        ];
      }
      if (path === "/v1/admin/approval-coverage") return coverageReady;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    const rows = container.querySelectorAll(".accounts-table tbody tr");
    expect(rows).toHaveLength(2);
    expect(rows[1].textContent).toContain("Priya Nair");
    expect(rows[1].textContent).toContain("Inventory user");
    expect(rows[1].textContent).toContain("Inventory Operations");
    expect(
      rows[1].querySelector("a.accounts-edit-link")?.getAttribute("href"),
    ).toBe(`?edit=${teamUser.id}#user-${teamUser.id}`);
    const accountsPanel = rows[0].closest(".panel") as HTMLElement;
    expect(accountsPanel.querySelector(".panel-aside")?.textContent).toContain(
      "2 accounts · excerpt · each row opens its edit card",
    );
  });

  it("shows the empty accounts state and plural label", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/users?limit=200") return [];
      if (path === "/v1/teams") return [];
      if (path === "/v1/admin/approval-coverage") return coverageReady;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    const accountsPanel = Array.from(container.querySelectorAll(".panel")).find(
      (panel) => panel.querySelector(".panel-title")?.textContent === "Accounts",
    ) as HTMLElement;
    expect(accountsPanel.querySelector(".panel-aside")?.textContent).toContain(
      "0 accounts",
    );
    expect(accountsPanel.textContent).toContain("No accounts yet.");
  });

  it("shows strong created and updated success banners with role=status", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/users?limit=200") return [admin];
      if (path === "/v1/teams") return [];
      if (path === "/v1/admin/approval-coverage") return coverageReady;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ created: "1", edit: admin.id });
    const created = container.querySelector(".banner-ok") as HTMLElement;
    expect(created.getAttribute("role")).toBe("status");
    expect(created.querySelector("strong")?.textContent).toBe("User created.");
    await act(async () => root.unmount());
    root = createRoot(container);
    await renderPage({ updated: "1", edit: admin.id });
    const updated = container.querySelector(".banner-ok") as HTMLElement;
    expect(updated.getAttribute("role")).toBe("status");
    expect(updated.querySelector("strong")?.textContent).toBe("User updated.");
  });

  it("renders only the selected account edit card when edit is set", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/users?limit=200") return [admin];
      if (path === "/v1/teams") return [];
      if (path === "/v1/admin/approval-coverage") return coverageReady;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ edit: admin.id, updated: "1" });
    const card = container.querySelector(`#user-${admin.id}`) as HTMLElement;
    expect(card).not.toBeNull();
    expect(card.querySelector(".panel-title")?.textContent).toBe("Meera Joshi");
    expect(card.querySelector(".pill")?.textContent).toContain("Active");
    expect(card.querySelector('input[name="name"]')).not.toBeNull();
    expect(card.querySelector('select[name="status"]')).not.toBeNull();
    expect(card.querySelector('select[name="team_id"]')).not.toBeNull();
    expect(card.querySelectorAll('input[name="roles"]')).toHaveLength(6);
    expect(card.textContent).toContain("Save changes");
    expect(card.textContent).toContain("Cancel");
    expect(card.textContent).not.toContain("Delete");
    expect(container.querySelector("#new-staff-account")).toBeNull();
    expect(container.querySelector(".banner-ok")?.textContent).toContain(
      "User updated.",
    );
    expect(container.querySelector(".accounts-table")).toBeNull();
  });

  it("shows the rules, saved-pattern and deactivate-vs-delete guidance for an edit", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/users?limit=200") return [admin];
      if (path === "/v1/teams") return [];
      if (path === "/v1/admin/approval-coverage") return coverageReady;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ edit: admin.id });
    const text = container.textContent ?? "";
    expect(text).toContain("What saving does");
    expect(text).toContain("The user's next request");
    expect(text).toContain("Audit trail — actor, before → after");
    expect(text).toContain("You cannot change your own roles or status");
    expect(text).toContain(
      "Blocked if fewer than two active approvers would remain",
    );
    expect(text).toContain("After an edit");
    expect(text).toContain("Saved message");
    expect(text).toContain(
      "The page reloads with the same banner pattern and the account card shows the new values. Status “suspended” is how an account is deactivated.",
    );
    expect(text).toContain("Deactivate vs delete");
    expect(text).toContain(
      "There is no delete on this page. Suspending the account keeps its history, tickets and audit references intact while blocking new sign-ins.",
    );
    expect(
      Array.from(container.querySelectorAll("button")).some((button) =>
        /retry|delete/i.test(button.textContent ?? ""),
      ),
    ).toBe(false);
  });

  it("shows a safe not-found banner when edit id is unknown or invalid", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/users?limit=200") return [admin];
      if (path === "/v1/teams") return [];
      if (path === "/v1/admin/approval-coverage") return coverageReady;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ edit: "missing account!" });
    expect(container.querySelector(`#user-${admin.id}`)).toBeNull();
    expect(container.querySelector("#new-staff-account")).not.toBeNull();
    const warn = container.querySelector(".banner-warn") as HTMLElement;
    expect(warn.textContent).toContain(
      "That account could not be found. Choose Edit from the accounts list.",
    );
  });

  it("shows Add user CTA, search/role/status filters and filters the accounts table", async () => {
    const teamUser = {
      ...admin,
      id: "33333333-3333-4333-8333-333333333333",
      name: "Priya Nair",
      phone: "+919811122334",
      roles: ["inventory_user"],
      team: { id: "team-1", name: "Inventory Operations" },
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/users?limit=200") return [admin, teamUser];
      if (path === "/v1/teams") {
        return [
          {
            id: "team-1",
            name: "Inventory Operations",
            manager_user_id: null,
            manager_name: null,
            member_count: 1,
          },
        ];
      }
      if (path === "/v1/admin/approval-coverage") return coverageReady;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    expect(container.querySelector('a.add-user-cta')?.getAttribute("href")).toBe(
      "#new-staff-account",
    );
    const form = container.querySelector("form.admin-users-filters") as HTMLFormElement;
    expect(form).not.toBeNull();
    expect(form.querySelector("#users-search")).not.toBeNull();
    expect(form.querySelector("#users-role")).not.toBeNull();
    expect(form.querySelector("#users-status")).not.toBeNull();
    expect(
      Array.from(form.querySelectorAll('select[name="role"] option')).map(
        (option) => option.textContent,
      ),
    ).toEqual([
      "All roles",
      "Field visitor",
      "Reporting manager",
      "Master data admin",
      "Inventory user",
      "Website admin",
      "System admin",
      "Accounts user",
    ]);
    expect(
      Array.from(form.querySelectorAll('select[name="status"] option')).map(
        (option) => option.textContent,
      ),
    ).toEqual(["All statuses", "Active", "Suspended", "Pending verification"]);

    await renderPage({ q: "priya", role: "inventory_user", status: "active" });
    const headerCells = Array.from(
      container.querySelectorAll(".accounts-table thead th"),
    ).map((cell) => cell.textContent);
    expect(headerCells).toEqual(["Name / phone", "Role", "Status", "Team", "Actions"]);
    const rows = Array.from(container.querySelectorAll(".accounts-table tbody tr"));
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain("Priya Nair");
    expect(rows[0].textContent).toContain("Inventory user");
    expect(rows[0].textContent).toContain("Inventory Operations");
    expect(rows[0].textContent).toContain("Active");
    expect(
      rows[0].querySelector('a.row-action-link[href="?edit=33333333-3333-4333-8333-333333333333#user-33333333-3333-4333-8333-333333333333"]')
        ?.textContent,
    ).toBe("Edit");
    expect(
      rows[0].querySelector('a.row-action-link[href*="deactivate=1"]')?.textContent,
    ).toBe("Deactivate");
    expect(container.querySelector(".page-meta")?.textContent).toContain(
      "1 of 2",
    );

    await renderPage({ team: "team-1" });
    expect(container.textContent).toContain("Showing members of");
    expect(container.textContent).toContain("Inventory Operations");
    expect(container.querySelectorAll(".accounts-table tbody tr")).toHaveLength(1);
    expect(container.querySelector('input[name="team"]')?.getAttribute("value")).toBe(
      "team-1",
    );

    await renderPage({ q: "missing-user" });
    expect(container.textContent).toContain("No accounts match these filters.");
    expect(container.querySelector(".accounts-table")).toBeNull();
    expect(container.querySelector('.empty a[href="/admin/users"]')?.textContent).toBe(
      "Clear filters",
    );
  });

  it("opens the edit card with suspended status preset from the Deactivate action", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/users?limit=200") return [admin];
      if (path === "/v1/teams") return [];
      if (path === "/v1/admin/approval-coverage") return coverageReady;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ edit: admin.id, deactivate: "1" });
    const status = container.querySelector(
      `#status-${admin.id}`,
    ) as HTMLSelectElement;
    expect(status.value).toBe("suspended");
    expect(container.textContent).toContain(
      "Set to suspended to deactivate the account.",
    );
    await act(async () => {
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
    });
    expect(document.activeElement).toBe(status);
  });

  it("shows canonical role display note with all seven labels and D5/A10 policy text", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/users?limit=200") return [admin];
      if (path === "/v1/teams") return [];
      if (path === "/v1/admin/approval-coverage") return coverageReady;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    const panel = container.querySelector("#role-display") as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain("canonical display names");
    expect(panel.textContent).toContain("Reporting manager");
    expect(panel.textContent).toContain("Master data admin");
    expect(panel.textContent).toContain("Inventory user");
    expect(panel.textContent).toContain("Accounts user");
    expect(panel.textContent).toContain("Website admin");
    expect(panel.textContent).toContain("System admin");
    expect(panel.textContent).toContain("Field visitor");
    expect(panel.textContent).toContain("D5/A10");
    expect(panel.textContent).toContain("not offered in this form");
    expect(panel.querySelectorAll(".role-tag")).toHaveLength(7);
  });

  it("shows coverage counts, warning and assign link when below minimum", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/users?limit=200") return [admin];
      if (path === "/v1/teams") return [];
      if (path === "/v1/admin/approval-coverage") return coverageMissing;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    const panel = container.querySelector("#approval-coverage") as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain("Needs attention");
    expect(panel.textContent).toContain("1 active approver");
    expect(panel.textContent).toContain(
      "Approval coverage needs attention",
    );
    expect(panel.textContent).toContain("Meera Joshi");
    expect(
      panel.querySelector('a[href="#new-staff-account"]')?.textContent?.trim(),
    ).toBe("Add another approver");
    expect(container.querySelector("#new-staff-account")).not.toBeNull();
  });

  it("shows covered status and active approvers when minimum is met", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/users?limit=200") return [admin];
      if (path === "/v1/teams") return [];
      if (path === "/v1/admin/approval-coverage") return coverageReady;
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage();
    const panel = container.querySelector("#approval-coverage") as HTMLElement;
    expect(panel.textContent).toContain("Covered");
    expect(panel.textContent).not.toContain("Needs attention");
    expect(panel.querySelector(".banner-warn")).toBeNull();
    expect(panel.textContent).toContain("Approval coverage is ready");
    expect(panel.textContent).toContain("Nisha Rao");
  });
});

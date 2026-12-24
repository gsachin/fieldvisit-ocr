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

async function renderPage() {
  const element = (await UsersPage({
    searchParams: Promise.resolve({}),
  })) as ReactElement;
  await act(async () => root.render(element));
}

describe("UsersPage IU-007 approval coverage", () => {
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

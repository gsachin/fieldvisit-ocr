// @vitest-environment jsdom
/** G14 MIL-291: archived notifications view and restore action availability. */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiGet: vi.fn() }));

vi.mock("@/infrastructure/api", () => ({
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  AUTHENTICATED_ROLES: [
    "field_visitor",
    "reporting_manager",
    "master_data_admin",
    "inventory_user",
    "website_admin",
    "system_admin",
  ],
  SYSTEM_ADMIN_ROLES: ["system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => ({
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: ["inventory_user"],
  }),
}));

vi.mock("@/app/(app)/notifications/actions", () => ({
  dismissNotificationAction: vi.fn(),
  markAllNotificationsReadAction: vi.fn(),
  markNotificationReadAction: vi.fn(),
  restoreNotificationAction: vi.fn(),
  retryNotificationOutboxAction: vi.fn(),
}));

import NotificationsPage from "../app/(app)/notifications/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const archivedItem = {
  id: "11111111-1111-4111-8111-111111111111",
  template_key: "material_pending_approval",
  event: "material_pending_approval",
  created_at: "2026-12-01T10:00:00Z",
  read_at: null,
  dismissed_at: "2026-12-02T10:00:00Z",
  unread: true,
  title: "Material approval needed",
  summary: "A material proposal needs a decision.",
  payload: {},
  entity_links: [],
  transaction_id: null,
  ticket_id: null,
  material_id: null,
  current_status: null,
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

async function renderPage(params: Record<string, string> = {}) {
  const element = (await NotificationsPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => root.render(element));
}

describe("NotificationsPage archived/restore (MDA-291)", () => {
  it("shows archived notifications with Dismissed status and Restore action", async () => {
    mocks.apiGet.mockResolvedValueOnce({
      items: [archivedItem],
      next_cursor: null,
      unread_count: 0,
    });
    await renderPage({ status: "archived", notice: "restored" });

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/notifications?status=archived&limit=50",
      "+919700000001",
    );
    expect(container.textContent).toContain(
      "Notification restored to your inbox.",
    );
    const activeTab = container.querySelector(
      '.panel-tabs a[aria-current="page"]',
    );
    expect(activeTab?.textContent).toBe("Archived");
    expect(container.textContent).toContain("Dismissed");
    expect(container.textContent).toContain("Dismissed 2 Dec 2026");
    expect(container.textContent).toContain("Restore");
    expect(container.textContent).not.toContain("Dismissing");
    expect(
      Array.from(container.querySelectorAll("button")).some(
        (button) => button.textContent?.trim() === "Dismiss",
      ),
    ).toBe(false);
  });

  it("shows the archived empty state with restore guidance", async () => {
    mocks.apiGet.mockResolvedValueOnce({
      items: [],
      next_cursor: null,
      unread_count: 0,
    });
    await renderPage({ status: "archived" });
    expect(container.textContent).toContain("No archived notifications");
    expect(container.textContent).toContain("restore one to return it");
  });
});

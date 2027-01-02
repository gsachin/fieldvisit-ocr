// @vitest-environment jsdom
/** G14 MIL-291/290: archived notifications and delivery health metrics. */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  session: {
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: ["inventory_user"] as string[],
  },
}));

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
  requireRole: async () => mocks.session,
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
  mocks.session = {
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: ["inventory_user"],
  };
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

  it("orders All/Unread/Archived tabs, shows Unread count and hides delivery monitor tab for non-admin", async () => {
    mocks.apiGet.mockResolvedValueOnce({
      items: [archivedItem],
      next_cursor: null,
      unread_count: 1,
    });
    await renderPage({ status: "all" });
    const tabs = Array.from(
      container.querySelectorAll(".panel-tabs a, .panel-tabs button"),
    ).map((tab) => tab.textContent?.trim());
    expect(tabs).toEqual(["All", "Unread (1)", "Archived"]);
    expect(container.querySelector(".panel-tabs .panel-tab-link")).toBeNull();
    expect(
      mocks.apiGet.mock.calls.some(([path]) =>
        String(path).startsWith("/v1/notifications/outbox"),
      ),
    ).toBe(false);
    const banner = container.querySelector(".banner-info") as HTMLElement;
    expect(banner.textContent).toContain("Unread items are highlighted with an icon + label");
    expect(banner.textContent).toContain("Delivery monitor tab is visible to System admin only");
    expect(container.querySelector("#delivery-monitor")).toBeNull();
  });

  it("shows source tag, explicit unread icon/label and Open action on inbox items", async () => {
    mocks.apiGet.mockResolvedValueOnce({
      items: [
        {
          ...archivedItem,
          dismissed_at: null,
          unread: true,
          title: "Material approval needed",
          summary: "A material proposal needs a decision.",
          entity_links: [
            {
              entity: "transaction",
              entity_id: "11111111-1111-4111-8111-111111111111",
              href: "/inventory/11111111-1111-4111-8111-111111111111",
              label: "View movement",
            },
          ],
        },
      ],
      next_cursor: null,
      unread_count: 1,
    });
    await renderPage({ status: "unread" });
    const item = container.querySelector(".notification-item") as HTMLElement;
    expect(item.classList.contains("notification-item-unread")).toBe(true);
    expect(item.querySelector(".notification-source")?.textContent).toBe(
      "Inventory",
    );
    const pill = item.querySelector(".pill") as HTMLElement;
    expect(pill.textContent).toContain("Unread");
    expect(pill.textContent).toContain("◷");
    expect(
      Array.from(item.querySelectorAll(".notification-actions a")).some(
        (link) =>
          link.textContent?.trim() === "Open" &&
          link.getAttribute("href") ===
            "/inventory/11111111-1111-4111-8111-111111111111",
      ),
    ).toBe(true);
    expect(
      Array.from(item.querySelectorAll("button")).some(
        (button) => button.textContent?.trim() === "Mark read",
      ),
    ).toBe(true);
    expect(
      Array.from(item.querySelectorAll("button")).some(
        (button) => button.textContent?.trim() === "Dismiss",
      ),
    ).toBe(true);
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

const failedOutboxItem = {
  id: "22222222-2222-4222-8222-222222222222",
  template_key: "material_pending_approval",
  event: "material_pending_approval",
  status: "failed",
  attempts: 2,
  next_attempt_at: null,
  channel: "push",
  provider: "fcm",
  last_error_code: "PROVIDER_ERROR",
  created_at: "2026-12-24T09:00:00Z",
  sent_at: null,
  recipient_user_id: "33333333-3333-4333-8333-333333333333",
  recipient_name: "Asha",
  recipient_phone_masked: "***501",
};

function mockNotifications(
  outbox: Record<string, unknown>,
  inbox: Record<string, unknown> = {
    items: [],
    next_cursor: null,
    unread_count: 0,
  },
) {
  mocks.apiGet.mockImplementation((path: unknown) => {
    if (String(path).startsWith("/v1/notifications/outbox")) {
      return Promise.resolve(outbox);
    }
    return Promise.resolve(inbox);
  });
}

describe("NotificationsPage delivery health metrics (MDA-290)", () => {
  it("shows outbox-wide backlog, oldest pending SLO breach, failed/sent counts and scope note", async () => {
    mocks.session = {
      userId: "user-2",
      name: "System Admin",
      phone: "+919700000001",
      roles: ["system_admin"],
    };
    mockNotifications({
      items: [failedOutboxItem],
      next_cursor: null,
      summary: {
        generated_at: "2026-12-24T10:00:00Z",
        total: 5,
        pending: 2,
        sent: 1,
        failed: 2,
        oldest_pending_at: "2026-12-24T09:57:55Z",
        oldest_pending_age_seconds: 125,
        freshness_slo_seconds: 60,
        freshness_slo_breached: true,
      },
    });

    await renderPage({
      outbox_status: "failed",
      outbox_template: "material_pending_approval",
      outbox_from: "2026-12-20",
      outbox_to: "2026-12-24",
    });

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/notifications/outbox?status=failed&template=material_pending_approval&date_from=2026-12-20&date_to=2026-12-24&limit=50",
      "+919700000001",
    );
    const adminTabs = Array.from(
      container.querySelectorAll(".panel-tabs a, .panel-tabs button"),
    ).map((tab) => tab.textContent?.trim());
    expect(adminTabs).toEqual([
      "All",
      "Unread (0)",
      "Archived",
      "Delivery monitor",
    ]);
    const deliveryTab = container.querySelector(
      ".panel-tabs .panel-tab-link",
    ) as HTMLAnchorElement;
    expect(deliveryTab.getAttribute("href")).toContain("#delivery-monitor");
    expect(container.querySelector("#delivery-monitor")).not.toBeNull();
    const metrics = container.querySelector(
      'section[aria-label="Delivery health metrics"]',
    );
    expect(metrics).not.toBeNull();
    expect(metrics?.textContent).toContain("Outbox-wide delivery health");
    expect(metrics?.textContent).toContain("All statuses, unfiltered");
    expect(metrics?.textContent).toContain("Pending backlog");
    expect(metrics?.textContent).toContain("2 rows awaiting delivery");
    expect(metrics?.textContent).toContain("Oldest pending");
    expect(metrics?.textContent).toContain("2m 5s");
    expect(metrics?.textContent).toContain("Breached 60s freshness SLO");
    expect(metrics?.textContent).toContain("Failed");
    expect(metrics?.textContent).toContain("Retry failed rows from the table");
    expect(metrics?.textContent).toContain("Sent");
    expect(metrics?.textContent).toContain("5 outbox rows total");
    expect(metrics?.textContent).toContain(
      "Approval queue ageing and broader integration health are not included.",
    );
    expect(
      metrics?.querySelector(".outbox-health-card-warn")?.textContent,
    ).toContain("2m 5s");
    expect(
      metrics
        ?.querySelector(".outbox-health time")
        ?.getAttribute("datetime"),
    ).toBe("2026-12-24T10:00:00Z");
    const refresh = Array.from(container.querySelectorAll("a")).find(
      (link) => link.textContent?.trim() === "Refresh delivery health",
    );
    expect(refresh?.getAttribute("href")).toBe(
      "/notifications?outbox_status=failed&outbox_template=material_pending_approval&outbox_from=2026-12-20&outbox_to=2026-12-24#delivery-monitor",
    );
    // Delivery table/filter/retry behavior remains available below the metrics.
    expect(container.textContent).toContain("PROVIDER_ERROR");
    expect(container.textContent).toContain("Retry");
  });

  it("shows no-pending and within-SLO states without a warning tone", async () => {
    mocks.session = {
      userId: "user-2",
      name: "System Admin",
      phone: "+919700000001",
      roles: ["system_admin"],
    };
    mockNotifications({
      items: [],
      next_cursor: null,
      summary: {
        generated_at: "2026-12-24T10:00:00Z",
        total: 1,
        pending: 1,
        sent: 0,
        failed: 0,
        oldest_pending_at: "2026-12-24T09:59:30Z",
        oldest_pending_age_seconds: 30,
        freshness_slo_seconds: 60,
        freshness_slo_breached: false,
      },
    });
    await renderPage({});

    const metrics = container.querySelector(
      'section[aria-label="Delivery health metrics"]',
    );
    expect(metrics?.textContent).toContain("Oldest pending");
    expect(metrics?.textContent).toContain("30s");
    expect(metrics?.textContent).toContain("Within 60s freshness SLO");
    expect(metrics?.querySelector(".outbox-health-card-warn")).toBeNull();
    expect(metrics?.textContent).toContain("No failed deliveries");
  });

  it("renders masked recipients, filter controls, retry confirmation and paging links for system_admin", async () => {
    mocks.session = {
      userId: "user-2",
      name: "System Admin",
      phone: "+919700000001",
      roles: ["system_admin"],
    };
    const currentCursor = Buffer.from(
      `2026-12-24T10:00:00+00:00|${"00000000-0000-0000-0000-000000000001"}`,
    ).toString("base64url");
    const nextCursor = Buffer.from(
      `2026-12-24T09:00:00+00:00|${"00000000-0000-0000-0000-000000000002"}`,
    ).toString("base64url");
    mockNotifications({
      items: [failedOutboxItem],
      next_cursor: nextCursor,
    });
    await renderPage({
      status: "unread",
      outbox_status: "failed",
      outbox_template: "material_pending_approval",
      outbox_from: "2026-12-20",
      outbox_to: "2026-12-24",
      outbox_cursor: currentCursor,
    });

    const panel = container.querySelector("#delivery-monitor") as HTMLElement;
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain("Asha · ***501");
    expect(panel.textContent).not.toContain("+919700000001");
    const filterForm = panel.querySelector(
      "form.ledger-filters",
    ) as HTMLFormElement;
    expect(filterForm.getAttribute("action")).toBe("/notifications");
    expect(
      (filterForm.querySelector('select[name="outbox_status"]') as HTMLSelectElement)
        .value,
    ).toBe("failed");
    expect(
      (filterForm.querySelector('input[name="outbox_template"]') as HTMLInputElement)
        .value,
    ).toBe("material_pending_approval");
    expect(
      (filterForm.querySelector('input[name="outbox_from"]') as HTMLInputElement)
        .value,
    ).toBe("2026-12-20");
    expect(
      (filterForm.querySelector('input[name="outbox_to"]') as HTMLInputElement)
        .value,
    ).toBe("2026-12-24");

    const retryButtons = Array.from(panel.querySelectorAll("button")).filter(
      (button) => button.textContent?.trim() === "Retry",
    );
    expect(retryButtons).toHaveLength(1);
    const dialog = panel.querySelector("dialog.confirm-dialog") as HTMLElement;
    expect(dialog.textContent).toContain("Retry notification delivery");
    expect(
      (dialog.querySelector('input[name="outboxId"]') as HTMLInputElement)
        .value,
    ).toBe(failedOutboxItem.id);
    const outboxReturnTo = (
      dialog.querySelector('input[name="returnTo"]') as HTMLInputElement
    ).value;
    expect(outboxReturnTo).toContain("outbox_status=failed");
    expect(outboxReturnTo).toContain("outbox_cursor=");
    expect(outboxReturnTo.endsWith("#delivery-monitor")).toBe(true);
    expect(dialog.textContent).toContain(
      "Delivery is attempted again without creating a duplicate inbox item.",
    );

    const links = Array.from(panel.querySelectorAll("a"));
    const firstPage = links.find(
      (link) => link.textContent?.trim() === "First page",
    );
    expect(firstPage?.getAttribute("href")).toBe(
      "/notifications?outbox_status=failed&outbox_template=material_pending_approval&outbox_from=2026-12-20&outbox_to=2026-12-24#delivery-monitor",
    );
    const more = links.find(
      (link) => link.textContent?.trim() === "More delivery rows",
    );
    expect(more?.getAttribute("href")).toContain("outbox_status=failed");
    expect(more?.getAttribute("href")).toContain(
      `outbox_cursor=${nextCursor}`,
    );
    expect(more?.getAttribute("href")?.endsWith("#delivery-monitor")).toBe(
      true,
    );
  });
});

describe("NotificationsPage list failure and empty guidance (WEB-05 / G6)", () => {
  it("shows an error with Retry and never an empty state when the inbox list fails", async () => {
    mocks.apiGet.mockImplementation((path: unknown) => {
      if (String(path) === "/v1/notifications/unread-count") {
        return Promise.resolve({ unread_count: 2, count: 2 });
      }
      return Promise.reject(new Error("Notifications could not load."));
    });
    await renderPage({});

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/notifications?status=unread&limit=50",
      "+919700000001",
    );
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/notifications/unread-count",
      "+919700000001",
    );
    const alert = container.querySelector('.banner-error[role="alert"]');
    expect(alert?.textContent).toContain("Notifications could not load.");
    const retry = Array.from(container.querySelectorAll("a")).find(
      (link) => link.textContent?.trim() === "Retry",
    );
    expect(retry?.getAttribute("href")).toBe("/notifications");
    // Count endpoint succeeds while the list fails; keep badge/tab parity.
    expect(container.textContent).toContain("Unread (2)");
    expect(container.textContent).toContain("2 unread notifications");
    expect(container.textContent).not.toContain("You’re all caught up");
    expect(container.textContent).not.toContain("No notifications yet");
    expect(container.querySelector(".notification-item")).toBeNull();
  });

  it("offers View all when Unread is empty but All has notifications", async () => {
    mocks.apiGet.mockImplementation((path: unknown) => {
      if (String(path) === "/v1/notifications?status=all&limit=1") {
        return Promise.resolve({
          items: [archivedItem],
          next_cursor: null,
          unread_count: 0,
        });
      }
      return Promise.resolve({ items: [], next_cursor: null, unread_count: 0 });
    });
    await renderPage({});

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/notifications?status=all&limit=1",
      "+919700000001",
    );
    expect(container.textContent).toContain("You’re all caught up");
    const viewAll = Array.from(container.querySelectorAll("a")).find(
      (link) => link.textContent?.trim() === "View all",
    );
    expect(viewAll?.getAttribute("href")).toBe("/notifications?status=all");
  });

  it("does not offer View all when both Unread and All are empty", async () => {
    mocks.apiGet.mockResolvedValue({
      items: [],
      next_cursor: null,
      unread_count: 0,
    });
    await renderPage({});

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/notifications?status=all&limit=1",
      "+919700000001",
    );
    expect(container.textContent).toContain("You’re all caught up");
    expect(
      Array.from(container.querySelectorAll("a")).some(
        (link) => link.textContent?.trim() === "View all",
      ),
    ).toBe(false);
  });
});

// @vitest-environment jsdom
/**
 * G07 / IU-003: inventory landing page tracks each fetch separately, shows
 * explicit error/retry states and never renders a misleading empty state or
 * stock-entry actions when the underlying fetch failed.
 * G07 / IU-001: compact first-screen priority summary combines pending
 * approvals (server count/oldest age) and the below-minimum count ahead of the
 * detail panels, with honest unavailable hints.
 * G07 / IU-002: plain-language stock metric definitions (Available, Proposed,
 * Held, Reorder, status overlap and no-minimum semantics) are rendered beside
 * the stock metrics and match the backend/DEC-03 formulas.
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  roles: ["inventory_user"] as string[],
}));

vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status = 500;
    code = "UNKNOWN";
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  OPENING_STOCK_ROLES: ["inventory_user", "system_admin"],
  SYSTEM_ADMIN_ROLES: ["system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => ({
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: mocks.roles,
  }),
}));

import InventoryPage from "../app/(app)/inventory/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

type RouteKey =
  | "pending"
  | "ledger"
  | "summary"
  | "stock"
  | "stockCounts"
  | "unassigned"
  | "locations"
  | "centres";

function routeKey(path: string): RouteKey {
  if (path.startsWith("/v1/inventory/transactions?status=proposed")) return "pending";
  if (path.startsWith("/v1/inventory/transactions")) return "ledger";
  if (path.startsWith("/v1/inventory/pending-summary")) return "summary";
  if (path.startsWith("/v1/inventory/availability")) return "stock";
  if (path.startsWith("/v1/inventory/stock-summary")) return "stockCounts";
  if (path.startsWith("/v1/inventory/balances")) return "unassigned";
  if (path.startsWith("/v1/stock-locations")) return "locations";
  if (path.startsWith("/v1/centres")) return "centres";
  throw new Error(`unexpected apiGet ${path}`);
}

const stockRow = {
  material_id: "mat-1",
  material_name: "CT Filter",
  material_code: "FIL-1",
  location_id: "loc-1",
  location_code: "LOC-1",
  unit: "pcs",
  on_hand: 4,
  available: 4,
  minimum_level: 2,
  effective_minimum: 2,
  minimum_source: "location",
  incoming_pending: 0,
  incoming_in_transit: 0,
  outgoing_in_transit: 0,
  proposed: 0,
  held: 0,
  reorder_quantity: 0,
  stock_status: "in_stock",
  negative_exception: false,
  last_activity_at: "2026-12-01T10:00:00Z",
};

function baseData(): Record<RouteKey, unknown> {
  return {
    pending: { items: [], next_cursor: null },
    ledger: { items: [], next_cursor: null },
    summary: {
      pending_count: 0,
      oldest_age_minutes: null,
      override_pending_count: 0,
      no_approver_pending_count: 0,
    },
    stock: {
      items: [],
      view: null,
      next_cursor: null,
      projection_status: "in_sync",
      projection_checked_at: "2026-12-01T10:00:00Z",
    },
    stockCounts: {
      below_minimum: 0,
      out_of_stock: 0,
      low_stock: 0,
      in_stock: 0,
      no_minimum_set: 0,
      reorder_total: 0,
    },
    unassigned: { items: [] },
    locations: { items: [], next_cursor: null },
    centres: { items: [], next_cursor: null },
  };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.roles = ["inventory_user"];
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function renderInventory(options: {
  fail?: RouteKey[];
  data?: Partial<Record<RouteKey, unknown>>;
  searchParams?: Record<string, string>;
} = {}) {
  const data = { ...baseData(), ...(options.data ?? {}) };
  const fail = new Set(options.fail ?? []);
  mocks.apiGet.mockImplementation(async (path: string) => {
    const key = routeKey(path);
    if (fail.has(key)) throw new Error(`${key} failed`);
    return data[key];
  });
  const element = (await InventoryPage({
    searchParams: Promise.resolve(options.searchParams ?? {}),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

function headerCta(): HTMLAnchorElement | null {
  return container.querySelector('.page-meta a[href="/inventory/new"]');
}

describe("Inventory landing failure states (G07 / IU-003)", () => {
  it("shows normal empty states and the header entry action when every fetch succeeds", async () => {
    await renderInventory();
    expect(headerCta()).not.toBeNull();
    expect(container.textContent).toContain("No material movements waiting");
    expect(container.textContent).toContain("No stock recorded yet.");
    expect(container.textContent).toContain("No ledger movements yet");
    expect(container.querySelector(".banner-error")).toBeNull();
    expect(
      container.querySelector('.empty a[href="/inventory/materials/new"]'),
    ).not.toBeNull();
  });

  it("hides the pending empty state and shows an error/retry banner when pending rows fail", async () => {
    await renderInventory({ fail: ["pending"] });
    expect(container.textContent).toContain("pending failed");
    expect(container.textContent).toContain("Retry");
    expect(container.textContent).not.toContain("No material movements waiting");
    const panel = container.querySelector("#pending-approvals") as HTMLElement;
    expect(panel.querySelector('[role="alert"]')?.textContent).toContain(
      "pending failed",
    );
    expect(panel.querySelector('a[href="/inventory"]')?.textContent).toBe(
      "Retry",
    );
  });

  it("shows an explicit error/retry banner when the pending summary fails", async () => {
    await renderInventory({ fail: ["summary"] });
    const panel = container.querySelector("#pending-approvals") as HTMLElement;
    expect(panel.textContent).toContain("summary failed");
    expect(panel.querySelector('[role="alert"]')).not.toBeNull();
    expect(panel.textContent).toContain("Showing the loaded pending rows instead.");
    // Loaded rows are genuinely empty, so the list empty state remains valid.
    expect(panel.textContent).toContain("No material movements waiting");
  });

  it("suppresses stock empty state and stock-entry actions when availability fails", async () => {
    await renderInventory({ fail: ["stock"] });
    expect(container.textContent).toContain("stock failed");
    expect(container.textContent).toContain("Stock rows and stock-entry actions are hidden");
    expect(container.textContent).not.toContain("No stock recorded yet.");
    expect(headerCta()).toBeNull();
    expect(container.querySelector('a[href="/inventory/new"]')).toBeNull();
    expect(
      container.querySelector('a[href="/inventory/materials/new"]'),
    ).toBeNull();
    expect(container.textContent).not.toContain("Record stock");
    expect(container.textContent).toContain("Stock availability unavailable");
  });

  it("hides summary cards when the low-stock summary fails, with an error/retry banner", async () => {
    await renderInventory({ fail: ["stockCounts"] });
    expect(container.textContent).toContain("stockCounts failed");
    expect(container.textContent).toContain("The stock table still renders below.");
    expect(container.querySelector(".stock-summary")).toBeNull();
    expect(container.querySelectorAll(".stock-summary-card").length).toBe(0);
    // Availability and unassigned rows both loaded empty, so the empty state is valid.
    expect(container.textContent).toContain("No stock recorded yet.");
  });

  it("suppresses the stock empty state and header entry when unassigned balances fail", async () => {
    await renderInventory({ fail: ["unassigned"] });
    expect(container.textContent).toContain("unassigned failed");
    expect(container.textContent).not.toContain("No stock recorded yet.");
    expect(headerCta()).toBeNull();
    expect(
      container.querySelector('a[href="/inventory/materials/new"]'),
    ).toBeNull();
    expect(container.textContent).toContain("Stock data incomplete");
  });

  it("keeps loaded stock rows visible alongside an unassigned-balance failure", async () => {
    await renderInventory({
      fail: ["unassigned"],
      data: {
        stock: {
          items: [stockRow],
          view: null,
          next_cursor: null,
          projection_status: "in_sync",
          projection_checked_at: "2026-12-01T10:00:00Z",
        },
      },
    });
    expect(container.textContent).toContain("CT Filter");
    expect(container.textContent).toContain("unassigned failed");
    expect(container.textContent).not.toContain("No stock recorded yet.");
    expect(headerCta()).toBeNull();
  });

  it("suppresses the ledger empty state and shows an error/retry banner when the ledger fails", async () => {
    await renderInventory({ fail: ["ledger"] });
    const panels = Array.from(container.querySelectorAll(".panel"));
    const ledgerPanel = panels.find((panel) =>
      panel.textContent?.includes("Movement ledger"),
    ) as HTMLElement;
    expect(ledgerPanel.textContent).toContain("ledger failed");
    expect(ledgerPanel.querySelector('[role="alert"]')).not.toBeNull();
    expect(ledgerPanel.querySelector('a[href="/inventory"]')?.textContent).toBe(
      "Retry",
    );
    expect(ledgerPanel.textContent).toContain("Ledger unavailable");
    expect(ledgerPanel.textContent).not.toContain("No ledger movements yet");
    expect(ledgerPanel.textContent).not.toContain("No movements match these filters");
  });

  it("warns with retry when location filter options fail", async () => {
    await renderInventory({ fail: ["locations"] });
    expect(container.textContent).toContain("locations failed");
    expect(container.textContent).toContain(
      "Stock location filters show no options.",
    );
    expect(container.textContent).not.toContain(
      "Centre filter options could not load.",
    );
    expect(container.textContent).toContain("No ledger movements yet");
  });

  it("warns with retry when centre filter options fail", async () => {
    await renderInventory({ fail: ["centres"] });
    expect(container.textContent).toContain("centres failed");
    expect(container.textContent).toContain("Centre filters show no options.");
    expect(container.textContent).not.toContain(
      "Stock location filter options could not load.",
    );
  });
});


describe("Inventory pending count filter (MDA-240)", () => {
  const sessionId = "11111111-1111-1111-1111-111111111111";

  it("filters pending movements by count session and shows a clear link", async () => {
    await renderInventory({
      searchParams: { count: sessionId },
      data: {
        pending: {
          items: [
            {
              id: "txn-1",
              material_id: "mat-1",
              material_code: "FIL-1",
              material_name: "CT Filter",
              transaction_type: "adjustment",
              quantity: 2,
              unit: "pcs",
              status: "proposed",
              submitted_by_name: "Ravi",
              created_at: "2026-12-01T10:00:00Z",
              count_session_id: sessionId,
              count_code: "CNT-001",
            },
          ],
          next_cursor: null,
        },
      },
    });
    const pendingCall = mocks.apiGet.mock.calls
      .map((call) => String(call[0]))
      .find((path) =>
        path.startsWith("/v1/inventory/transactions?status=proposed"),
      );
    expect(pendingCall).toContain(`count_session_id=${sessionId}`);
    expect(container.textContent).toContain(
      "Showing proposed adjustments from cycle count",
    );
    expect(container.textContent).toContain("CNT-001");
    expect(container.textContent).toContain("Cycle count CNT-001");
    const clear = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Clear cycle-count filter",
    );
    expect(clear?.getAttribute("href")).toBe("/inventory");
  });

  it("ignores a malformed count filter instead of forwarding it", async () => {
    await renderInventory({ searchParams: { count: "not-a-uuid" } });
    const pendingCall = mocks.apiGet.mock.calls
      .map((call) => String(call[0]))
      .find((path) =>
        path.startsWith("/v1/inventory/transactions?status=proposed"),
      );
    expect(pendingCall).not.toContain("count_session_id");
  });
});

describe("Inventory pending queue columns (row 97)", () => {
  it("preserves the pending columns, status icon+text and row details", async () => {
    await renderInventory({
      data: {
        pending: {
          items: [
            {
              id: "txn-row-97",
              material_id: "mat-1",
              material_code: "MAT-XR-001",
              material_name: "X-Ray Tube Fuse 5A",
              transaction_type: "used",
              quantity: 2,
              unit: "pcs",
              status: "proposed",
              ticket_code: "TKT-2027-0042",
              submitted_by_name: "Rohan Mehta",
              stock_location: "CENTRAL-STORE",
              created_at: "2026-12-01T10:00:00Z",
              override_required: false,
              no_approver_available: false,
            },
          ],
          next_cursor: null,
        },
      },
    });
    const panel = container.querySelector("#pending-approvals") as HTMLElement;
    const head = panel.querySelector(".queue-head") as HTMLElement;
    expect(
      Array.from(head.children).map((cell) => cell.textContent?.trim()),
    ).toEqual([
      "",
      "Material",
      "Ticket",
      "Movement",
      "Submitted by",
      "Age",
      "Status",
      "Actions",
    ]);
    const row = panel.querySelector(".queue-row") as HTMLElement;
    expect(row.textContent).toContain("X-Ray Tube Fuse 5A");
    expect(row.textContent).toContain("MAT-XR-001 · CENTRAL-STORE");
    expect(row.textContent).toContain("TKT-2027-0042");
    expect(row.textContent).toContain("Used 2 pcs");
    expect(row.textContent).toContain("Rohan Mehta");
    const pill = row.querySelector(".pill") as HTMLElement;
    expect(pill.textContent).toContain("Proposed");
    expect(
      pill.querySelector(".pill-icon")?.getAttribute("aria-hidden"),
    ).toBe("true");
    expect(panel.querySelector('form[action="/inventory"]')).toBeNull();
  });
});

describe("Inventory ledger timezone display regression test", () => {
  it("declares UTC filter bounds and IST ledger timestamps with UTC titles", async () => {
    await renderInventory({
      data: {
        ledger: {
          items: [
            {
              id: "11111111-1111-4111-8111-111111111111",
              created_at: "2026-12-01T21:19:00Z",
              material_id: "22222222-2222-4222-8222-222222222222",
              material_name: "Filter",
              material_code: "MAT-001",
              transaction_type: "received",
              quantity: 5,
              unit: "pcs",
              status: "approved",
              stock_location: "Central Store",
              ticket_code: null,
              submitted_by_name: null,
            },
          ],
          next_cursor: null,
        },
      },
    });

    expect(container.textContent).toContain("From (UTC)");
    expect(container.textContent).toContain("To (UTC)");
    expect(container.textContent).toContain("Date bounds are inclusive in UTC");
    expect(container.textContent).toContain("When (IST)");

    const timestamp = container.querySelector(
      'time[datetime="2026-12-01T21:19:00Z"]',
    );
    expect(timestamp).not.toBeNull();
    expect(timestamp?.getAttribute("title")).toContain("UTC:");
  });
});

describe("Inventory first-screen priority summary (IU-001)", () => {
  it("combines pending approvals and below-minimum counts ahead of the detail panels", async () => {
    await renderInventory({
      data: {
        summary: {
          pending_count: 7,
          oldest_age_minutes: 195,
          override_pending_count: 2,
          no_approver_pending_count: 1,
        },
        stockCounts: {
          below_minimum: 2,
          out_of_stock: 1,
          low_stock: 3,
          in_stock: 10,
          no_minimum_set: 4,
          reorder_total: 12,
        },
      },
    });

    const summaryRegion = container.querySelector(
      ".inventory-priority-summary",
    ) as HTMLElement;
    expect(summaryRegion).not.toBeNull();
    expect(summaryRegion.getAttribute("aria-label")).toBe(
      "Inventory priority summary",
    );
    const cards = Array.from(
      summaryRegion.querySelectorAll<HTMLElement>(
        ".priority-summary-card",
      ),
    );
    expect(cards).toHaveLength(2);
    const pendingCard = cards.find((card) =>
      card.textContent?.includes("Pending approvals"),
    );
    expect(pendingCard?.tagName).toBe("DIV");
    expect(pendingCard?.getAttribute("href")).toBeNull();
    expect(pendingCard?.textContent).toContain("7");
    expect(pendingCard?.textContent).toContain("Oldest 3h 15m");
    expect(pendingCard?.textContent).toContain("2 needs override");
    const lowCard = cards.find((card) =>
      card.textContent?.includes("Below minimum"),
    );
    expect(lowCard?.getAttribute("href")).toBe("/inventory?stock_status=low");
    expect(lowCard?.textContent).toContain("3");
    expect(lowCard?.textContent).toContain("Out of stock or below threshold");
    expect(summaryRegion.textContent).not.toContain("No minimum set");

    const pendingPanel = container.querySelector("#pending-approvals");
    const stockPanel = container.querySelector("#stock-on-hand");
    expect(
      summaryRegion.compareDocumentPosition(pendingPanel as Node) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      summaryRegion.compareDocumentPosition(stockPanel as Node) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(headerCta()?.textContent?.trim()).toBe("Record stock movement");
    expect(headerCta()?.className).toContain("btn-primary");
  });

  it("keeps one primary page-header action, the truthful subtitle and secondary links", async () => {
    await renderInventory();
    expect(container.querySelector(".page-title")?.textContent).toBe(
      "Inventory",
    );
    expect(container.querySelector(".page-sub")?.textContent).toBe(
      "Material movements waiting for approval, stock on hand and the current stock ledger.",
    );
    const meta = container.querySelector(".page-meta") as HTMLElement;
    const primaryAnchors = Array.from(
      meta.querySelectorAll<HTMLAnchorElement>("a.btn-primary"),
    );
    expect(primaryAnchors).toHaveLength(1);
    expect(primaryAnchors[0].textContent?.trim()).toBe(
      "Record stock movement",
    );
    expect(primaryAnchors[0].getAttribute("href")).toBe("/inventory/new");
    expect(
      meta.querySelectorAll('a.inline-link[href="/inventory/materials"]'),
    ).toHaveLength(1);
    expect(
      meta.querySelectorAll('a.inline-link[href="/inventory/receipts"]'),
    ).toHaveLength(1);
  });

  it("marks the below-minimum summary active when the needs-replenishment filter is applied", async () => {
    await renderInventory({
      searchParams: { stock_status: "low" },
      data: {
        stockCounts: {
          below_minimum: 1,
          out_of_stock: 1,
          low_stock: 2,
          in_stock: 0,
          no_minimum_set: 0,
          reorder_total: 0,
        },
      },
    });

    const lowCard = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(
        ".inventory-priority-summary a.priority-summary-card",
      ),
    ).find((card) => card.textContent?.includes("Below minimum"));
    expect(lowCard?.getAttribute("aria-current")).toBe("true");
    expect(lowCard?.className).toContain("priority-summary-card-active");
    expect(lowCard?.getAttribute("href")).toBe("/inventory?stock_status=low");
  });

  it("shows honest unavailable hints when summary fetches fail", async () => {
    await renderInventory({ fail: ["summary", "stockCounts"] });

    const cards = Array.from(
      container.querySelectorAll<HTMLElement>(
        ".inventory-priority-summary .priority-summary-card",
      ),
    );
    const pendingCard = cards.find((card) =>
      card.textContent?.includes("Pending approvals"),
    );
    const lowCard = cards.find((card) =>
      card.textContent?.includes("Below minimum"),
    );
    expect(pendingCard?.textContent).toContain(
      "Loaded rows only — server count unavailable",
    );
    expect(pendingCard?.textContent).toContain("0");
    expect(lowCard?.textContent).toContain("—");
    expect(lowCard?.textContent).toContain("Low-stock summary unavailable");
  });
});

describe("Inventory stock metric definitions (IU-002)", () => {
  it("renders accessible plain-language definitions beside the stock summaries", async () => {
    await renderInventory();

    const help = container.querySelector("#stock-metric-help") as HTMLElement;
    expect(help).not.toBeNull();
    expect(help.getAttribute("role")).toBe("note");
    expect(help.getAttribute("aria-labelledby")).toBe(
      "stock-metric-help-title",
    );
    expect(container.querySelector("#stock-metric-help-title")?.textContent).toBe(
      "How to read stock metrics",
    );
    const stockPanel = container.querySelector(
      "#stock-on-hand",
    ) as HTMLElement;
    expect(stockPanel.querySelector("#stock-metric-help")).not.toBeNull();

    const terms = Array.from(help.querySelectorAll("dt")).map((dt) =>
      dt.textContent?.trim(),
    );
    expect(terms).toEqual([
      "On hand",
      "Available",
      "Proposed",
      "Held",
      "Reorder / Reorder total",
      "Below minimum count",
      "Out of stock",
      "Below threshold only",
      "In stock",
      "No minimum set",
    ]);
    const definitions = Object.fromEntries(
      Array.from(help.querySelectorAll("dl > div")).map((row) => [
        row.querySelector("dt")?.textContent?.trim() ?? "",
        row
          .querySelector("dd")
          ?.textContent?.replace(/\s+/g, " ")
          .trim() ?? "",
      ]),
    );
    expect(definitions.Available).toContain(
      "On hand minus pending outgoing movements (Proposed) and active holds (Held), never below zero.",
    );
    expect(definitions.Available).toContain(
      "Pending incoming is not counted until it is approved.",
    );
    expect(definitions.Proposed).toContain(
      "Pending outgoing quantity awaiting approval — already deducted from Available.",
    );
    expect(definitions.Proposed).toContain(
      "Incoming pending is shown beside Available / Min and does not increase Available.",
    );
    expect(definitions.Held).toContain(
      "Quantity reserved by active holds — reduces Available but not On hand.",
    );
    expect(definitions["Reorder / Reorder total"]).toContain(
      "minimum minus Available, never below zero",
    );
    expect(definitions["Reorder / Reorder total"]).toContain(
      "rows with no minimum set contribute zero",
    );
    expect(definitions["Below minimum count"]).toContain(
      "includes both Out of stock and Below threshold only rows",
    );
    expect(definitions["Below minimum count"]).toContain(
      "overlaps the Out of stock count",
    );
    expect(definitions["No minimum set"]).toContain(
      "No effective threshold is configured here",
    );
    expect(definitions["No minimum set"]).toContain(
      "this status is not a stockout indicator",
    );

    const summaryCards = Array.from(
      container.querySelectorAll<HTMLElement>(".stock-summary .stock-summary-card"),
    );
    const lowCard = summaryCards.find((card) =>
      card.textContent?.includes("Below minimum"),
    );
    expect(lowCard?.getAttribute("aria-label")).toContain(
      "out of stock or below minimum",
    );
    expect(lowCard?.textContent).toContain(
      "Out of stock or below threshold · show rows",
    );
    const reorderCard = summaryCards.find((card) =>
      card.textContent?.includes("Reorder total"),
    );
    expect(reorderCard?.textContent).toContain("Sum of per-location shortfall");
    const noMinCard = summaryCards.find((card) =>
      card.textContent?.includes("No minimum set"),
    );
    expect(noMinCard?.textContent).toContain(
      "No threshold configured — not a stockout indicator",
    );
  });

  it("keeps the definitions aligned with the rendered row formulas", async () => {
    await renderInventory({
      data: {
        stock: {
          items: [
            {
              ...stockRow,
              on_hand: 5,
              proposed: 2,
              held: 1,
              available: 2,
              minimum_level: 5,
              effective_minimum: 5,
              reorder_quantity: 3,
              incoming_pending: 4,
              stock_status: "below_minimum",
            },
          ],
          view: null,
          next_cursor: null,
          projection_status: "in_sync",
          projection_checked_at: null,
        },
        stockCounts: {
          below_minimum: 1,
          out_of_stock: 0,
          low_stock: 1,
          in_stock: 0,
          no_minimum_set: 0,
          reorder_total: 3,
        },
      },
    });

    const help = container.querySelector("#stock-metric-help");
    const ledger = container.querySelector(".stock-ledger");
    expect(help).not.toBeNull();
    expect(ledger).not.toBeNull();
    expect(
      help!.compareDocumentPosition(ledger!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const row = ledger?.querySelector(".ledger-row") as HTMLElement;
    const cells = Array.from(row.children).map((cell) =>
      cell.textContent?.replace(/\s+/g, " ").trim(),
    );
    expect(cells[2]).toBe("5 pcs");
    expect(cells[3]).toContain("2 / 5 pcs");
    expect(cells[3]).toContain("Incoming pending 4");
    expect(cells[4]).toBe("2");
    expect(cells[5]).toBe("1");
    expect(cells[6]).toBe("Reorder 3");
  });

});

describe("IU-007 no-approver landing guidance", () => {
  it("shows escalation guidance for inventory users and an assignment link for system admins", async () => {
    const data = {
      summary: {
        pending_count: 1,
        oldest_age_minutes: 30,
        override_pending_count: 0,
        no_approver_pending_count: 1,
      },
    };
    await renderInventory({ data });
    expect(container.textContent).toContain("Approver attention needed.");
    expect(container.textContent).toContain("Ask a system administrator");
    expect(
      container.querySelector('a[href="/admin/users#new-staff-account"]'),
    ).toBeNull();

    mocks.roles = ["system_admin"];
    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    await renderInventory({ data });
    const link = container.querySelector(
      'a[href="/admin/users#new-staff-account"]',
    );
    expect(link?.textContent?.trim()).toBe("Assign another approver");
    expect(container.textContent).toContain("notified automatically");
  });
});

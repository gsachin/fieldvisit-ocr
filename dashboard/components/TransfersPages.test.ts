// @vitest-environment jsdom
/**
 * G04 transfer list/detail pages: dedicated grids with data labels,
 * labelled mobile cells and per-unit quantity breakdowns (IU-028).
 */

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  session: {
    userId: "user-1",
    name: "Master Data",
    phone: "+919700000001",
    roles: ["master_data_admin"],
  },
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
  TRANSFER_ROLES: ["inventory_user", "system_admin"],
  requireRole: async () => mocks.session,
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("notFound called");
  },
}));

vi.mock("@/app/(app)/inventory/transfers/[id]/actions", () => ({
  receiveTransferAction: vi.fn(),
  cancelTransferAction: vi.fn(async () => ({ error: null, code: null })),
}));

import type { StockTransfer } from "@/domain/types";
import TransferDetailPage from "../app/(app)/inventory/transfers/[id]/page";
import TransfersPage from "../app/(app)/inventory/transfers/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const transfer: StockTransfer = {
  id: "11111111-1111-4111-8111-111111111111",
  transfer_group_id: "11111111-1111-4111-8111-111111111111",
  code: "TRF-001",
  status: "dispatched",
  source_location_id: "loc-src",
  source_location_code: "LOC-SRC",
  source_location_name: "Central store",
  source_location_kind: "stores",
  destination_location_id: "loc-dst",
  destination_location_code: "LOC-DST",
  destination_location_name: "Van 1",
  destination_location_kind: "van",
  reason: "Replenish van stock for the week",
  cancel_reason: null,
  created_by: "u1",
  created_by_name: "Creator",
  created_at: "2026-12-01T09:00:00Z",
  dispatched_by: "u1",
  dispatched_by_name: "Dispatcher",
  dispatched_at: "2026-12-01T09:05:00Z",
  received_by: null,
  received_by_name: null,
  received_at: null,
  cancelled_by: null,
  cancelled_by_name: null,
  cancelled_at: null,
  lines: [
    {
      id: "line-1",
      line_no: 1,
      material_id: "mat-a",
      material_code: "FIL-01",
      material_name: "CT Filter",
      quantity: 2,
      unit: "pcs",
      condition: "new",
      part_serials: [],
      in_transit_quantity: 2,
      out_transaction_id: "txn-out-1",
      in_transaction_id: null,
    },
    {
      id: "line-2",
      line_no: 2,
      material_id: "mat-b",
      material_code: "BOX-02",
      material_name: "Kit box",
      quantity: 1,
      unit: "box",
      condition: "new",
      part_serials: ["SER-1"],
      in_transit_quantity: 0,
      out_transaction_id: null,
      in_transaction_id: null,
    },
  ],
};

const SOURCE_ID = "22222222-2222-4222-8222-222222222222";
const DESTINATION_ID = "33333333-3333-4333-8333-333333333333";
const MATERIAL_ID = "44444444-4444-4444-8444-444444444444";
const NEXT_CURSOR = Buffer.from(
  "2026-12-01T09:00:00Z|11111111-1111-4111-8111-111111111111",
  "utf8",
).toString("base64url");

const filterLocations = [
  {
    id: SOURCE_ID,
    code: "STORE-A",
    name: "Store A",
    kind: "stores",
    active: true,
    user_id: null,
    warehouse_location_id: null,
  },
  {
    id: DESTINATION_ID,
    code: "VAN-1",
    name: "Van 1",
    kind: "van",
    active: false,
    user_id: null,
    warehouse_location_id: SOURCE_ID,
  },
];
const filterMaterials = [
  {
    id: MATERIAL_ID,
    code: "FIL-01",
    name: "CT Filter",
    unit: "pcs",
    active: true,
  },
  {
    id: "55555555-5555-4555-8555-555555555555",
    code: "BOX-02",
    name: "Kit box",
    unit: "box",
    active: false,
  },
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.session.roles = ["master_data_admin"];
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/inventory/transfers?")) {
      return { items: [transfer], next_cursor: null };
    }
    if (path === "/v1/inventory/transfers/11111111-1111-4111-8111-111111111111") return transfer;
    if (path.startsWith("/v1/stock-locations")) {
      return { items: filterLocations };
    }
    if (path.startsWith("/v1/materials")) {
      return { items: filterMaterials, next_cursor: null, total_count: 2 };
    }
    if (path.startsWith("/v1/audit/entities/stock_transfer/")) {
      return { items: [], next_cursor: null };
    }
    throw new Error(`unexpected apiGet ${path}`);
  });
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function renderElement(element: ReactElement) {
  await act(async () => {
    root.render(element);
  });
}

describe("G04 transfer pages", () => {
  it("renders the list grid with data labels and per-unit totals", async () => {
    const element = (await TransfersPage({
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(element);

    const ledger = container.querySelector(".transfers-ledger");
    expect(ledger).not.toBeNull();
    expect(ledger?.querySelectorAll(".ledger-head > span")).toHaveLength(7);
    for (const row of Array.from(ledger?.querySelectorAll(".ledger-row") ?? [])) {
      expect(row.querySelectorAll(":scope > span")).toHaveLength(7);
    }
    const labels = Array.from(
      ledger?.querySelectorAll(".ledger-row > span") ?? [],
    ).map((span) => span.getAttribute("data-label"));
    expect(labels).toEqual([
      "Transfer",
      "Status",
      "Route",
      "Lines",
      "In transit",
      "Dispatched",
      "Received / cancelled",
    ]);
    const linesCell = ledger?.querySelector(
      '.ledger-row > span[data-label="Lines"]',
    );
    expect(linesCell?.textContent).toContain("2 lines");
    expect(linesCell?.textContent).toContain("1 box · 2 pcs");
    const transitCell = ledger?.querySelector(
      '.ledger-row > span[data-label="In transit"]',
    );
    expect(transitCell?.textContent?.trim()).toBe("2 pcs");
    expect(container.textContent).toContain(
      "View stock transfers between active stores",
    );
    expect(container.textContent).not.toContain(
      "Move stock between active stores",
    );
    expect(
      container.querySelector('a[href="/inventory/transfers/new"]'),
    ).toBeNull();
  });

  it("tailors action copy and controls for inventory users who can transfer", async () => {
    mocks.session.roles = ["inventory_user"];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/inventory/transfers?")) {
        return { items: [transfer], next_cursor: null };
      }
      if (path.startsWith("/v1/stock-locations")) {
        return { items: filterLocations };
      }
      if (path.startsWith("/v1/materials")) {
        return { items: filterMaterials, next_cursor: null, total_count: 2 };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const listElement = (await TransfersPage({
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(listElement);
    expect(container.textContent).toContain(
      "Move stock between active stores",
    );
    expect(
      container.querySelector('a[href="/inventory/transfers/new"]'),
    ).not.toBeNull();

    const received = {
      ...transfer,
      status: "received",
      received_at: "2026-12-01T10:00:00Z",
      received_by_name: "Receiver",
      lines: transfer.lines.map((line) => ({
        ...line,
        in_transit_quantity: 0,
        in_transaction_id: "txn-in-1",
      })),
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/inventory/transfers/11111111-1111-4111-8111-111111111111") {
        return received;
      }
      if (path.startsWith("/v1/audit/entities/stock_transfer/")) {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const detailElement = (await TransferDetailPage({
      params: Promise.resolve({ id: "11111111-1111-4111-8111-111111111111" }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(detailElement);
    expect(container.textContent).toContain(
      "Corrections after receipt use an adjustment or a transfer back.",
    );
  });

  it("renders the detail lines grid with data labels and mixed-unit totals", async () => {
    const element = (await TransferDetailPage({
      params: Promise.resolve({ id: "11111111-1111-4111-8111-111111111111" }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(element);

    expect(container.textContent).toContain("2 lines · 1 box · 2 pcs");
    expect(container.textContent).toContain("2 pcs in transit");
    expect(container.textContent).not.toContain(" units");
    expect(container.textContent).toContain("1 box · 2 pcs total");

    const ledger = container.querySelector(".transfer-lines-ledger");
    expect(ledger).not.toBeNull();
    expect(ledger?.querySelectorAll(".ledger-head > span")).toHaveLength(6);
    const firstRow = ledger?.querySelector(".ledger-row");
    expect(firstRow?.children).toHaveLength(6);
    const labels = Array.from(firstRow?.children ?? []).map((span) =>
      span.getAttribute("data-label"),
    );
    expect(labels).toEqual([
      "Material",
      "Qty",
      "Condition",
      "Serials",
      "In transit",
      "Ledger",
    ]);
  });

  it("labels the cancelled compensating ledger row as Return to source and shows allowed action links on detail errors", async () => {
    const cancelled = {
      ...transfer,
      status: "cancelled",
      cancelled_by: "u1",
      cancelled_by_name: "Dispatcher",
      cancelled_at: "2026-12-01T09:30:00Z",
      cancel_reason: "Van did not depart.",
      lines: transfer.lines.map((line) => ({
        ...line,
        in_transit_quantity: 0,
        out_transaction_id: "txn-out-1",
        in_transaction_id: "txn-return-1",
      })),
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/inventory/transfers/11111111-1111-4111-8111-111111111111") return cancelled;
      if (path.startsWith("/v1/audit/entities/stock_transfer/")) {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await TransferDetailPage({
      params: Promise.resolve({ id: "11111111-1111-4111-8111-111111111111" }),
      searchParams: Promise.resolve({
        error_code: "LOCATION_INACTIVE",
        error: "Ignored arbitrary error text",
        cancelled: "1",
        action: ["activate_location", "view_transfer"],
      }),
    })) as ReactElement;
    await renderElement(element);

    const ledger = container.querySelector(".transfer-lines-ledger");
    const ledgerLinks = Array.from(
      ledger?.querySelectorAll('a[href^="/inventory/"]') ?? [],
    ).map((link) => ({
      text: link.textContent?.trim(),
      href: link.getAttribute("href"),
    }));
    expect(ledgerLinks[0]).toEqual({ text: "Out", href: "/inventory/txn-out-1" });
    expect(
      ledgerLinks.some(
        (link, index) => index > 0 && link.text === "Return to source",
      ),
    ).toBe(true);
    expect(ledgerLinks.some((link) => link.text === "In")).toBe(false);
    expect(
      ledgerLinks.find((link) => link.text === "Return to source")?.href,
    ).toBe("/inventory/txn-return-1");

    expect(container.textContent).toContain(
      "A selected stock location is inactive. Choose an active location.",
    );
    expect(container.textContent).not.toContain("Ignored arbitrary error text");
    expect(container.textContent).toContain("Transfer cancelled.");
    const fixes = container.querySelector('[aria-label="Suggested fixes"]');
    expect(
      fixes?.querySelector('a[href="/inventory/locations"]')?.textContent,
    ).toContain("Manage / activate stock locations");
    expect(
      fixes?.querySelector('a[href="/inventory/transfers/11111111-1111-4111-8111-111111111111"]')?.textContent,
    ).toContain("View transfer");

    const timeline = container.querySelector(
      '.transfer-timeline[aria-label="Transfer status timeline"]',
    );
    expect(timeline?.textContent).toContain("Created");
    expect(timeline?.textContent).toContain("Dispatched");
    expect(timeline?.textContent).toContain("Cancelled");
    expect(timeline?.textContent).toContain("Reason: Van did not depart.");
    expect(container.textContent).toContain(
      "This transfer is cancelled. Stock and serials were returned to the source location.",
    );
    expect(container.textContent).not.toContain("Corrections after receipt");
    const statusPill = Array.from(
      container.querySelectorAll(".header-pills .pill"),
    ).find((pill) => pill.textContent?.includes("Cancelled"));
    expect(statusPill?.className).toContain("pill-cancelled");
    expect(statusPill?.textContent).toContain("↩");
  });

  it("renders filter-aware cancelled heading/lifecycle, cancel reason, list count announcements and empty-state actions", async () => {
    const cancelledRow = {
      ...transfer,
      status: "cancelled" as const,
      cancelled_by: "u1",
      cancelled_by_name: "Dispatcher",
      cancelled_at: "2026-12-01T09:30:00Z",
      cancel_reason: "Van did not depart.",
      lines: transfer.lines.map((line) => ({
        ...line,
        in_transit_quantity: 0,
      })),
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/inventory/transfers?")) {
        return { items: [cancelledRow], next_cursor: null };
      }
      if (path.startsWith("/v1/stock-locations")) {
        return { items: filterLocations };
      }
      if (path.startsWith("/v1/materials")) {
        return { items: filterMaterials, next_cursor: null, total_count: 2 };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const cancelledElement = (await TransfersPage({
      searchParams: Promise.resolve({ status: "cancelled" }),
    })) as ReactElement;
    await renderElement(cancelledElement);

    expect(container.querySelector("h1")?.textContent).toBe(
      "Cancelled stock transfers",
    );
    expect(container.textContent).toContain(
      "Cancelled transfers returned stock and serials to the source location.",
    );
    const lifecycle = container.querySelector(
      'nav[aria-label="Transfer lifecycle"]',
    );
    const activeStep = lifecycle?.querySelector(
      '.transfer-lifecycle a[aria-current="step"]',
    );
    expect(activeStep?.textContent).toBe("Cancelled");
    expect(activeStep?.getAttribute("href")).toBe(
      "/inventory/transfers?status=cancelled",
    );
    expect(container.textContent).toContain("Reason: Van did not depart.");
    expect(
      container.querySelector(".panel-aside[aria-live='polite']")?.textContent,
    ).toContain("1 shown · cancelled · most recently cancelled first");

    mocks.session.roles = ["inventory_user"];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/inventory/transfers?")) {
        return { items: [], next_cursor: null };
      }
      if (path.startsWith("/v1/stock-locations")) {
        return { items: filterLocations };
      }
      if (path.startsWith("/v1/materials")) {
        return { items: filterMaterials, next_cursor: null, total_count: 2 };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const emptyElement = (await TransfersPage({
      searchParams: Promise.resolve({
        status: "cancelled",
        material_id: MATERIAL_ID,
      }),
    })) as ReactElement;
    await renderElement(emptyElement);

    const empty = container.querySelector('.empty[role="status"]');
    expect(empty).not.toBeNull();
    expect(empty?.textContent).toContain("No transfers match these filters");
    expect(empty?.textContent).toContain("may exclude every transfer");
    expect(
      empty?.querySelector('a[href="/inventory/transfers"]')?.textContent,
    ).toBe("Clear filters");
    expect(
      empty?.querySelector('a[href="/inventory/transfers/new"]')?.textContent,
    ).toBe("New transfer");
  });

  it("renders the received timeline, approved pill tone and embedded history with paging", async () => {
    const received = {
      ...transfer,
      status: "received",
      received_by: "u2",
      received_by_name: "Receiver",
      received_at: "2026-12-01T10:00:00Z",
      lines: transfer.lines.map((line) => ({
        ...line,
        in_transit_quantity: 0,
        in_transaction_id: "txn-in-1",
      })),
    };
    const auditEvent = {
      id: "evt-1",
      created_at: "2026-12-01T10:00:00Z",
      entity: "stock_transfer",
      entity_id: "11111111-1111-4111-8111-111111111111",
      action: "stock_transfer.received",
      actor_user_id: "u2",
      actor_name: "Receiver",
      actor_phone_masked: null,
      actor_roles: ["inventory_user"],
      before: null,
      after: { status: "received" },
      request_id: null,
      summary: "Stock transfer received",
      price_visible: true,
      cost_visible: false,
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/inventory/transfers/11111111-1111-4111-8111-111111111111") return received;
      if (path.startsWith("/v1/audit/entities/stock_transfer/11111111-1111-4111-8111-111111111111")) {
        return { items: [auditEvent], next_cursor: "cursor-next" };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await TransferDetailPage({
      params: Promise.resolve({ id: "11111111-1111-4111-8111-111111111111" }),
      searchParams: Promise.resolve({
        received: "1",
        dispatched: "1",
      }),
    })) as ReactElement;
    await renderElement(element);

    expect(container.textContent).toContain("Transfer received.");
    expect(container.textContent).not.toContain("Transfer dispatched.");
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/audit/entities/stock_transfer/11111111-1111-4111-8111-111111111111?limit=50",
      "+919700000001",
    );
    const timeline = container.querySelector(".transfer-timeline");
    expect(timeline?.textContent).toContain("Created");
    expect(timeline?.textContent).toContain("Dispatched");
    expect(timeline?.textContent).toContain("Received");
    expect(timeline?.textContent).toContain("Receiver");
    const statusPill = Array.from(
      container.querySelectorAll(".header-pills .pill"),
    ).find((pill) => pill.textContent?.includes("Received"));
    expect(statusPill?.className).toContain("pill-approved");
    const historyPanel = container.querySelector("#transfer-history");
    expect(historyPanel?.textContent).toContain("Stock transfer received");
    expect(historyPanel?.querySelector(".audit-event")).not.toBeNull();
    const older = Array.from(historyPanel?.querySelectorAll("a") ?? []).find(
      (link) => link.textContent?.trim() === "Older events",
    );
    expect(older?.getAttribute("href")).toBe(
      "/inventory/transfers/11111111-1111-4111-8111-111111111111?history_cursor=cursor-next",
    );
    expect(container.textContent).toContain("This transfer has been received.");
  });

  it("shows a friendly invalid-link state for non-UUID transfer paths without calling the API", async () => {
    mocks.apiGet.mockClear();
    const element = (await TransferDetailPage({
      params: Promise.resolve({ id: "not-a-uuid" }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(element);

    expect(mocks.apiGet).not.toHaveBeenCalled();
    expect(container.textContent).toContain("This transfer link is invalid.");
    expect(container.textContent).not.toContain("One or more fields are invalid.");
    expect(container.querySelector('a[href="/inventory/transfers"]')).not.toBeNull();
  });

  it("renders allowlisted list error_code messages and ignores arbitrary error text", async () => {
    mocks.apiGet.mockResolvedValueOnce({ items: [], next_cursor: null });
    const element = (await TransfersPage({
      searchParams: Promise.resolve({
        error_code: "TRANSFER_NOT_SPECIFIED",
        error: "Arbitrary raw error",
      }),
    })) as ReactElement;
    await renderElement(element);

    expect(container.textContent).toContain("The transfer was not specified.");
    expect(container.textContent).not.toContain("Arbitrary raw error");

    mocks.apiGet.mockResolvedValueOnce({ items: [], next_cursor: null });
    const unknown = (await TransfersPage({
      searchParams: Promise.resolve({ error_code: "FREE_TEXT_NOT_ALLOWED" }),
    })) as ReactElement;
    await renderElement(unknown);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("forwards status, source, destination and material filters and preserves them on Next page", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/inventory/transfers?")) {
        return { items: [transfer], next_cursor: NEXT_CURSOR };
      }
      if (path.startsWith("/v1/stock-locations")) {
        return { items: filterLocations };
      }
      if (path.startsWith("/v1/materials")) {
        return { items: filterMaterials, next_cursor: null, total_count: 2 };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await TransfersPage({
      searchParams: Promise.resolve({
        status: "dispatched",
        source_location_id: SOURCE_ID,
        destination_location_id: DESTINATION_ID,
        material_id: MATERIAL_ID,
      }),
    })) as ReactElement;
    await renderElement(element);

    const expectedQuery = new URLSearchParams({
      limit: "50",
      status: "dispatched",
      source_location_id: SOURCE_ID,
      destination_location_id: DESTINATION_ID,
      material_id: MATERIAL_ID,
    }).toString();
    expect(mocks.apiGet).toHaveBeenCalledWith(
      `/v1/inventory/transfers?${expectedQuery}`,
      "+919700000001",
    );

    const selects = Array.from(container.querySelectorAll("select"));
    expect(selects.map((select) => select.id)).toEqual([
      "transfer-status-filter",
      "transfer-source-filter",
      "transfer-destination-filter",
      "transfer-material-filter",
    ]);
    expect(selects.map((select) => select.value)).toEqual([
      "dispatched",
      SOURCE_ID,
      DESTINATION_ID,
      MATERIAL_ID,
    ]);
    expect(container.textContent).toContain("STORE-A · Store A");
    expect(container.textContent).toContain("VAN-1 · Van 1 (inactive)");
    expect(container.textContent).toContain("FIL-01 · CT Filter");
    expect(container.textContent).toContain("BOX-02 · Kit box (inactive)");
    expect(
      container.querySelector(".panel-aside[aria-live='polite']")?.textContent,
    ).toContain("1 shown · dispatched · newest first");

    const clearAll = Array.from(container.querySelectorAll("a")).find(
      (link) => link.textContent?.trim() === "Clear all",
    );
    expect(clearAll?.getAttribute("href")).toBe("/inventory/transfers");

    const next = Array.from(container.querySelectorAll("a")).find(
      (link) => link.textContent?.trim() === "Next page",
    );
    const nextUrl = new URL(
      next?.getAttribute("href") ?? "",
      "http://localhost",
    );
    expect(nextUrl.pathname).toBe("/inventory/transfers");
    expect(nextUrl.searchParams.get("status")).toBe("dispatched");
    expect(nextUrl.searchParams.get("source_location_id")).toBe(SOURCE_ID);
    expect(nextUrl.searchParams.get("destination_location_id")).toBe(
      DESTINATION_ID,
    );
    expect(nextUrl.searchParams.get("material_id")).toBe(MATERIAL_ID);
    expect(nextUrl.searchParams.get("cursor")).toBe(NEXT_CURSOR);
  });

  it("shows validation errors for unknown status, malformed IDs and bad cursors without forwarding them", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/inventory/transfers?")) {
        return { items: [], next_cursor: null };
      }
      if (path.startsWith("/v1/stock-locations")) {
        return { items: filterLocations };
      }
      if (path.startsWith("/v1/materials")) {
        return { items: filterMaterials, next_cursor: null, total_count: 2 };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await TransfersPage({
      searchParams: Promise.resolve({
        status: "bogus",
        source_location_id: "not-a-uuid",
        destination_location_id: "also-bad",
        material_id: "bad-material",
        cursor: "not-a-valid-cursor",
      }),
    })) as ReactElement;
    await renderElement(element);

    const alerts = Array.from(container.querySelectorAll('[role="alert"]')).map(
      (node) => node.textContent ?? "",
    );
    expect(alerts.join(" ")).toContain("Unknown status");
    expect(alerts.join(" ")).toContain("Source location filter is invalid");
    expect(alerts.join(" ")).toContain(
      "Destination location filter is invalid",
    );
    expect(alerts.join(" ")).toContain("Material filter is invalid");
    expect(alerts.join(" ")).toContain("Page link is invalid");
    const transferCalls = mocks.apiGet.mock.calls
      .map((call) => String(call[0]))
      .filter((path) => path.startsWith("/v1/inventory/transfers?"));
    expect(transferCalls).toEqual(["/v1/inventory/transfers?limit=50"]);

    const recovery = Array.from(container.querySelectorAll("a")).find(
      (link) => link.textContent?.trim() === "Start from the first page",
    );
    expect(recovery?.getAttribute("href")).toBe("/inventory/transfers");
    expect(container.textContent).toContain("No stock transfers yet");
  });

  it("keeps valid filters when only the cursor is invalid and renders the filtered empty state", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/inventory/transfers?")) {
        return { items: [], next_cursor: null };
      }
      if (path.startsWith("/v1/stock-locations")) {
        return { items: filterLocations };
      }
      if (path.startsWith("/v1/materials")) {
        return { items: filterMaterials, next_cursor: null, total_count: 2 };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await TransfersPage({
      searchParams: Promise.resolve({
        status: "received",
        cursor: "invalid-cursor-value",
      }),
    })) as ReactElement;
    await renderElement(element);

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/inventory/transfers?limit=50&status=received",
      "+919700000001",
    );
    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain("Page link is invalid");
    const recovery = Array.from(container.querySelectorAll("a")).find(
      (link) => link.textContent?.trim() === "Start from the first page",
    );
    expect(recovery?.getAttribute("href")).toBe(
      "/inventory/transfers?status=received",
    );
    expect(container.textContent).toContain("No transfers match these filters");
    expect(container.textContent).toContain("Clear all");
  });

  it("renders trusted list load error copy and the truncated material-options hint", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/inventory/transfers?")) {
        throw Object.assign(new Error("RAW_BACKEND_DETAIL_SHOULD_NOT_RENDER"), {
          code: "VALIDATION_FAILED",
        });
      }
      if (path.startsWith("/v1/stock-locations")) {
        return { items: filterLocations };
      }
      if (path.startsWith("/v1/materials")) {
        return { items: filterMaterials, next_cursor: "more", total_count: 250 };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await TransfersPage({
      searchParams: Promise.resolve({
        material_id: MATERIAL_ID,
      }),
    })) as ReactElement;
    await renderElement(element);

    expect(container.textContent).toContain(
      "Check the selected filters or page link and try again.",
    );
    expect(container.textContent).not.toContain(
      "RAW_BACKEND_DETAIL_SHOULD_NOT_RENDER",
    );
    expect(container.textContent).toContain("first 2 of 250");
    const materialSelect = container.querySelector(
      "#transfer-material-filter",
    );
    expect(materialSelect?.getAttribute("aria-describedby")).toBe(
      "transfer-material-filter-hint",
    );
  });

  it("renders per-serial out and in/return ledger links instead of only the first transaction", async () => {
    const serialisedLines = [
      {
        id: "line-serialised",
        line_no: 1,
        material_id: "mat-serial",
        material_code: "SER-MAT",
        material_name: "Serialised kit",
        quantity: 2,
        unit: "pcs",
        condition: "new",
        part_serials: ["SN-A", "SN-B"],
        in_transit_quantity: 0,
        out_transaction_id: "tx-out-a",
        in_transaction_id: "tx-in-a",
        out_transactions: [
          { transaction_id: "tx-out-a", part_serial: "SN-A" },
          { transaction_id: "tx-out-b", part_serial: "SN-B" },
        ],
        in_transactions: [
          { transaction_id: "tx-in-a", part_serial: "SN-A" },
          { transaction_id: "tx-in-b", part_serial: "SN-B" },
        ],
      },
    ];
    const received = {
      ...transfer,
      status: "received",
      received_by: "u2",
      received_by_name: "Receiver",
      received_at: "2026-12-01T10:00:00Z",
      lines: serialisedLines,
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/inventory/transfers/11111111-1111-4111-8111-111111111111") {
        return received;
      }
      if (path.startsWith("/v1/audit/entities/stock_transfer/")) {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await TransferDetailPage({
      params: Promise.resolve({ id: "11111111-1111-4111-8111-111111111111" }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(element);
    const receivedLedger = container.querySelector(".transfer-lines-ledger");
    const receivedLinks = Array.from(
      receivedLedger?.querySelectorAll('a[href^="/inventory/"]') ?? [],
    ).map((link) => ({
      text: link.textContent?.trim(),
      href: link.getAttribute("href"),
    }));
    expect(receivedLinks).toEqual(
      expect.arrayContaining([
        { text: "Out", href: "/inventory/tx-out-a" },
        { text: "Out", href: "/inventory/tx-out-b" },
        { text: "In", href: "/inventory/tx-in-a" },
        { text: "In", href: "/inventory/tx-in-b" },
      ]),
    );
    expect(receivedLedger?.textContent).toContain("SN-A");
    expect(receivedLedger?.textContent).toContain("SN-B");

    const cancelled = {
      ...transfer,
      status: "cancelled",
      cancelled_by: "u2",
      cancelled_by_name: "Canceller",
      cancelled_at: "2026-12-01T10:30:00Z",
      cancel_reason: "Wrong van",
      lines: [
        {
          ...serialisedLines[0],
          in_transaction_id: "tx-ret-a",
          in_transactions: [
            { transaction_id: "tx-ret-a", part_serial: "SN-A" },
            { transaction_id: "tx-ret-b", part_serial: "SN-B" },
          ],
        },
      ],
    };
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/inventory/transfers/11111111-1111-4111-8111-111111111111") {
        return cancelled;
      }
      if (path.startsWith("/v1/audit/entities/stock_transfer/")) {
        return { items: [], next_cursor: null };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    const cancelledElement = (await TransferDetailPage({
      params: Promise.resolve({ id: "11111111-1111-4111-8111-111111111111" }),
      searchParams: Promise.resolve({}),
    })) as ReactElement;
    await renderElement(cancelledElement);
    const cancelledLedger = container.querySelector(".transfer-lines-ledger");
    const cancelledLinks = Array.from(
      cancelledLedger?.querySelectorAll('a[href^="/inventory/"]') ?? [],
    ).map((link) => ({
      text: link.textContent?.trim(),
      href: link.getAttribute("href"),
    }));
    expect(cancelledLinks).toEqual(
      expect.arrayContaining([
        { text: "Out", href: "/inventory/tx-out-a" },
        { text: "Out", href: "/inventory/tx-out-b" },
        { text: "Return to source", href: "/inventory/tx-ret-a" },
        { text: "Return to source", href: "/inventory/tx-ret-b" },
      ]),
    );
  });
});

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
  requireRole: async () => ({
    userId: "user-1",
    name: "Master Data",
    phone: "+919700000001",
    roles: ["master_data_admin"],
  }),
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
  id: "tr-1",
  transfer_group_id: "tr-1",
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

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/inventory/transfers?")) {
      return { items: [transfer], next_cursor: null };
    }
    if (path === "/v1/inventory/transfers/tr-1") return transfer;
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
  });

  it("renders the detail lines grid with data labels and mixed-unit totals", async () => {
    const element = (await TransferDetailPage({
      params: Promise.resolve({ id: "tr-1" }),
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
      if (path === "/v1/inventory/transfers/tr-1") return cancelled;
      throw new Error(`unexpected apiGet ${path}`);
    });
    const element = (await TransferDetailPage({
      params: Promise.resolve({ id: "tr-1" }),
      searchParams: Promise.resolve({
        error: "The destination location is inactive.",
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
      "The destination location is inactive.",
    );
    const fixes = container.querySelector('[aria-label="Suggested fixes"]');
    expect(
      fixes?.querySelector('a[href="/inventory/locations"]')?.textContent,
    ).toContain("Manage / activate stock locations");
    expect(
      fixes?.querySelector('a[href="/inventory/transfers/tr-1"]')?.textContent,
    ).toContain("View transfer");
  });
});

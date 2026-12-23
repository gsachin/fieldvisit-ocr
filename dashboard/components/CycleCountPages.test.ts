// @vitest-environment jsdom
/**
 * MDA-233 / MDA-204 / IU-100: the cycle count list must not show a misleading
 * "0 match" sub-label for blind draft/in-progress sessions.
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
  requireRole: async () => ({
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: ["inventory_user"],
  }),
}));

import CycleCountsPage from "../app/(app)/inventory/cycle-counts/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function sessionRow(
  id: string,
  overrides: Record<string, unknown> = {},
) {
  return {
    id,
    code: `CNT-${id}`,
    status: "in_progress",
    location_id: "loc-1",
    location_code: "LOC-1",
    location_name: "Central store",
    scope: { type: "all", category: null, material_ids: [] },
    blind_count: true,
    note: null,
    line_count: 10,
    counted_line_count: 3,
    match_count: 0,
    variance_count: 0,
    adjustment_count: 0,
    pending_adjustment_count: 0,
    approved_adjustment_count: 0,
    rejected_adjustment_count: 0,
    created_at: "2026-12-01T10:00:00Z",
    submitted_at: null,
    previous_count_id: null,
    lines: [],
    ...overrides,
  };
}

const items = [
  sessionRow("blind-progress", { blind_count: true, status: "in_progress" }),
  sessionRow("blind-draft", {
    blind_count: true,
    status: "draft",
    counted_line_count: 0,
  }),
  sessionRow("blind-submitted", {
    blind_count: true,
    status: "submitted",
    match_count: 3,
    variance_count: 1,
    submitted_at: "2026-12-01T11:00:00Z",
  }),
  sessionRow("blind-off", {
    blind_count: false,
    status: "in_progress",
    match_count: 4,
    variance_count: 2,
  }),
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.apiGet.mockImplementation(async (path: string) => {
    if (path.startsWith("/v1/inventory/counts")) {
      return { items, next_cursor: null };
    }
    if (path.startsWith("/v1/stock-locations")) {
      return { items: [] };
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

async function renderPage() {
  const element = (await CycleCountsPage({
    searchParams: Promise.resolve({}),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

describe("cycle counts list blind match sub-label (MDA-233)", () => {
  it("hides match counts for blind draft/in-progress rows and shows them once revealed", async () => {
    await renderPage();
    const rows = Array.from(container.querySelectorAll("tbody tr"));
    expect(rows).toHaveLength(4);
    const varianceCells = rows.map(
      (row) => row.querySelectorAll("td")[3]?.textContent ?? "",
    );
    expect(varianceCells[0]).toContain("Hidden (blind)");
    expect(varianceCells[0]).toContain("Matches hidden until submit");
    expect(varianceCells[0]).not.toContain("0 match");
    expect(varianceCells[1]).toContain("Matches hidden until submit");
    expect(varianceCells[1]).not.toContain("0 match");
    expect(varianceCells[2]).toContain("1");
    expect(varianceCells[2]).toContain("3 match");
    expect(varianceCells[3]).toContain("2");
    expect(varianceCells[3]).toContain("4 match");
  });
});

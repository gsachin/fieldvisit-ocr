/**
 * MDA-222: cycle-count server actions preserve structured stale details and
 * expose the refresh preview endpoint.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockApiError extends Error {
    status = 409;
    code: string;
    fields: { field: string; message: string }[];
    extra: Record<string, unknown>;
    constructor(
      message: string,
      code: string,
      fields: { field: string; message: string }[] = [],
      extra: Record<string, unknown> = {},
    ) {
      super(message);
      this.code = code;
      this.fields = fields;
      this.extra = extra;
    }
  }
  return {
    MockApiError,
    apiGet: vi.fn(),
    apiPatch: vi.fn(),
    apiPost: vi.fn(),
  };
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/infrastructure/auth", () => ({
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: ["inventory_user"],
  }),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.MockApiError,
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
  apiPatch: (...args: unknown[]) => mocks.apiPatch(...args),
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));

import {
  createCountAction,
  previewRefreshCountAction,
  saveCountLineAction,
} from "@/app/(app)/inventory/cycle-counts/actions";
import { INITIAL_CYCLE_COUNT_CREATE_STATE } from "@/lib/cycle-counts";

const stalePayload = {
  snapshot_at: "2026-12-01T10:00:00Z",
  stale_lines: [
    {
      line_id: "line-1",
      material_id: "mat-1",
      material_code: "FIL-A",
      material_name: "Filter A",
      condition: "new",
      unit: "pcs",
      snapshot_expected: 5,
      current_expected: 7,
      counted: true,
      counted_quantity: 4,
    },
  ],
  movements: [],
  cleared_counted_line_count: 1,
  cleared_counted_line_ids: ["line-1"],
};

beforeEach(() => {
  mocks.apiGet.mockReset();
  mocks.apiPatch.mockReset();
  mocks.apiPost.mockReset();
});

describe("cycle-count actions stale details (MDA-222)", () => {
  it("maps COUNT_STOCK_CHANGED structured stale extension into the action result", async () => {
    mocks.apiPatch.mockRejectedValueOnce(
      new mocks.MockApiError(
        "Stock changed at this location since the count snapshot. Refresh the affected lines and re-count them before submitting.",
        "COUNT_STOCK_CHANGED",
        [{ field: "stale_lines", message: "raw detail" }],
        { stale: stalePayload },
      ),
    );
    const result = await saveCountLineAction("count-1", "line-1", 4);
    expect(result.stale).toBe(true);
    expect(result.code).toBe("COUNT_STOCK_CHANGED");
    expect(result.staleDetails?.cleared_counted_line_count).toBe(1);
    expect(result.staleDetails?.stale_lines[0].material_code).toBe("FIL-A");
    expect(result.staleDetails?.stale_lines[0].counted).toBe(true);
  });

  it("loads and parses the refresh-preview endpoint", async () => {
    mocks.apiGet.mockResolvedValueOnce(stalePayload);
    const result = await previewRefreshCountAction("count-1");
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/inventory/counts/count-1/refresh-preview",
      "+919700000001",
    );
    expect(result.error).toBeNull();
    expect(result.preview?.cleared_counted_line_ids).toEqual(["line-1"]);
    expect(result.preview?.movements).toEqual([]);
  });
});


describe("cycle-count create action recount lock (MDA-207)", () => {
  it("sends only previous_count_id, note and start for a linked recount", async () => {
    mocks.apiPost.mockResolvedValueOnce({ id: "count-new", code: "CNT-NEW" });
    const form = new FormData();
    form.set("previous_count_id", "prev-1");
    form.set("location_id", "loc-tampered");
    form.set("scope_type", "materials");
    form.set("material_ids", "mat-tampered");
    form.set("blind_count", "off");
    form.set("note", "Second pass");
    await createCountAction(INITIAL_CYCLE_COUNT_CREATE_STATE, form);
    expect(mocks.apiPost).toHaveBeenCalledTimes(1);
    const [path, payload] = mocks.apiPost.mock.calls[0];
    expect(path).toBe("/v1/inventory/counts");
    expect(payload).toEqual({
      previous_count_id: "prev-1",
      note: "Second pass",
      start: true,
    });
  });

  it("keeps full setup fields for a fresh count", async () => {
    mocks.apiPost.mockResolvedValueOnce({ id: "count-new", code: "CNT-NEW" });
    const form = new FormData();
    form.set("location_id", "loc-1");
    form.set("scope_type", "all");
    form.set("note", "");
    await createCountAction(INITIAL_CYCLE_COUNT_CREATE_STATE, form);
    const [, payload] = mocks.apiPost.mock.calls[0];
    expect(payload).toEqual({
      location_id: "loc-1",
      scope: { type: "all", category: null, material_ids: [] },
      blind_count: false,
      note: null,
      start: true,
    });
  });
});

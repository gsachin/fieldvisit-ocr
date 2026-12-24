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
    authState: { roles: ["inventory_user"] as string[] },
  };
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/infrastructure/auth", () => ({
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  SYSTEM_ADMIN_ROLES: ["system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: mocks.authState.roles,
  }),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.MockApiError,
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
  apiPatch: (...args: unknown[]) => mocks.apiPatch(...args),
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));

import {
  adminCloseCountAction,
  createCountAction,
  previewCountSetupAction,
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
  mocks.authState.roles = ["inventory_user"];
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
    form.set("idempotencyKey", "form-key-recount");
    await createCountAction(INITIAL_CYCLE_COUNT_CREATE_STATE, form);
    expect(mocks.apiPost).toHaveBeenCalledTimes(1);
    const [path, payload, , key] = mocks.apiPost.mock.calls[0];
    expect(path).toBe("/v1/inventory/counts");
    expect(payload).toEqual({
      previous_count_id: "prev-1",
      note: "Second pass",
      start: true,
    });
    expect(key).toBe("form-key-recount");
  });

  it("keeps full setup fields for a fresh count", async () => {
    mocks.apiPost.mockResolvedValueOnce({ id: "count-new", code: "CNT-NEW" });
    const form = new FormData();
    form.set("location_id", "loc-1");
    form.set("scope_type", "all");
    form.set("blind_count", "on");
    form.set("note", "");
    form.set("idempotencyKey", "form-key-fresh");
    await createCountAction(INITIAL_CYCLE_COUNT_CREATE_STATE, form);
    const [, payload, , key] = mocks.apiPost.mock.calls[0];
    expect(payload).toEqual({
      location_id: "loc-1",
      scope: { type: "all", category: null, material_ids: [] },
      blind_count: true,
      note: null,
      start: true,
    });
    expect(key).toBe("form-key-fresh");
  });

  it("blocks a non-admin fresh count with blind count off (MDA-250)", async () => {
    const form = new FormData();
    form.set("location_id", "loc-1");
    form.set("scope_type", "all");
    const result = await createCountAction(
      INITIAL_CYCLE_COUNT_CREATE_STATE,
      form,
    );
    expect(result.code).toBe("BLIND_COUNT_FORBIDDEN");
    expect(result.error).toContain("Only a system administrator");
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("allows a system admin to start a non-blind fresh count", async () => {
    mocks.authState.roles = ["system_admin"];
    mocks.apiPost.mockResolvedValueOnce({ id: "count-new", code: "CNT-NEW" });
    const form = new FormData();
    form.set("location_id", "loc-1");
    form.set("scope_type", "all");
    form.set("idempotencyKey", "form-key-admin-open");
    await createCountAction(INITIAL_CYCLE_COUNT_CREATE_STATE, form);
    const [, payload] = mocks.apiPost.mock.calls[0];
    expect(payload).toMatchObject({ blind_count: false });
  });

  it("generates an idempotency key when the form has none and rejects oversized keys", async () => {
    mocks.apiPost.mockResolvedValueOnce({ id: "count-new", code: "CNT-NEW" });
    const form = new FormData();
    form.set("location_id", "loc-1");
    form.set("scope_type", "all");
    form.set("blind_count", "on");
    await createCountAction(INITIAL_CYCLE_COUNT_CREATE_STATE, form);
    const [, , , generated] = mocks.apiPost.mock.calls[0];
    expect(typeof generated).toBe("string");
    expect(String(generated).length).toBeGreaterThan(0);
    expect(String(generated).length).toBeLessThanOrEqual(128);

    mocks.apiPost.mockClear();
    const tooLong = new FormData();
    tooLong.set("location_id", "loc-1");
    tooLong.set("scope_type", "all");
    tooLong.set("blind_count", "on");
    tooLong.set("idempotencyKey", "k".repeat(129));
    const rejected = await createCountAction(
      INITIAL_CYCLE_COUNT_CREATE_STATE,
      tooLong,
    );
    expect(mocks.apiPost).not.toHaveBeenCalled();
    expect(rejected.error).toContain("form key was too long");
  });
});


describe("cycle-count setup preview action (MDA-206/MDA-226/IU-106)", () => {
  it("posts the location/scope setup and returns the line count", async () => {
    mocks.apiPost.mockResolvedValueOnce({
      location_id: "loc-1",
      location_code: "LOC-1",
      location_name: "Central store",
      scope: { type: "materials", category: null, material_ids: ["mat-1"] },
      material_count: 1,
      line_count: 2,
    });
    const result = await previewCountSetupAction({
      locationId: "loc-1",
      scope: { type: "materials", material_ids: ["mat-1"] },
    });
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/inventory/counts/preview",
      {
        location_id: "loc-1",
        scope: {
          type: "materials",
          category: null,
          material_ids: ["mat-1"],
        },
      },
      "+919700000001",
    );
    expect(result.error).toBeNull();
    expect(result.preview?.line_count).toBe(2);
  });

  it("posts only previous_count_id for a locked recount preview", async () => {
    mocks.apiPost.mockResolvedValueOnce({
      location_id: "loc-1",
      location_code: "LOC-1",
      location_name: "Central store",
      scope: { type: "all", category: null, material_ids: [] },
      material_count: 2,
      line_count: 4,
    });
    await previewCountSetupAction({ previousCountId: "prev-1" });
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/inventory/counts/preview",
      { previous_count_id: "prev-1" },
      "+919700000001",
    );
  });

  it("validates missing location locally without calling the API", async () => {
    mocks.apiPost.mockClear();
    const result = await previewCountSetupAction({});
    expect(mocks.apiPost).not.toHaveBeenCalled();
    expect(result.error).toContain("Choose a stock location");
  });

  it("maps setup preview API errors to count error details", async () => {
    mocks.apiPost.mockRejectedValueOnce(
      new mocks.MockApiError(
        "Only active materials can be counted.",
        "VALIDATION_FAILED",
        [{ field: "material_ids", message: "Choose active materials." }],
      ),
    );
    const result = await previewCountSetupAction({
      locationId: "loc-1",
      scope: { type: "materials", material_ids: ["inactive-id"] },
    });
    expect(result.preview).toBeNull();
    expect(result.code).toBe("VALIDATION_FAILED");
    expect(result.error).toContain("Choose active materials.");
  });
});

describe("cycle-count admin recovery action (MDA-250)", () => {
  it("requires a 10–500 character administrative close reason locally", async () => {
    const result = await adminCloseCountAction("count-1", "too short");
    expect(result.error).toContain("at least 10 characters");
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("posts the audit note with an idempotency key and revalidates", async () => {
    const { revalidatePath } = await import("next/cache");
    mocks.authState.roles = ["system_admin"];
    mocks.apiPost.mockResolvedValueOnce({
      id: "count-1",
      status: "closed_with_rejections",
      admin_close_reason: "No second approver available for this count",
    });
    const result = await adminCloseCountAction(
      "count-1",
      "  No second approver available for this count  ",
    );
    expect(result.error).toBeNull();
    const [path, payload, phone, key] = mocks.apiPost.mock.calls[0];
    expect(path).toBe("/v1/inventory/counts/count-1/admin-close");
    expect(payload).toEqual({
      reason: "No second approver available for this count",
    });
    expect(phone).toBe("+919700000001");
    expect(typeof key).toBe("string");
    expect(String(key).length).toBeGreaterThan(10);
    expect(revalidatePath).toHaveBeenCalledWith("/inventory/cycle-counts/count-1");
  });

  it("maps COUNT_NOT_SUBMITTED to a clear reload message", async () => {
    mocks.authState.roles = ["system_admin"];
    mocks.apiPost.mockRejectedValueOnce(
      new mocks.MockApiError("Not submitted", "COUNT_NOT_SUBMITTED"),
    );
    const result = await adminCloseCountAction(
      "count-1",
      "No second approver available for this count",
    );
    expect(result.code).toBe("COUNT_NOT_SUBMITTED");
    expect(result.error).toContain("Only a submitted count");
  });
});

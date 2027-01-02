import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  requireRole: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => mocks.revalidatePath(...args),
}));
vi.mock("@/infrastructure/auth", () => ({
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  requireRole: (...args: unknown[]) => mocks.requireRole(...args),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status: number;
    code: string;
    fields: { field: string; message: string }[];

    constructor(
      message: string,
      status = 500,
      code = "UNKNOWN",
      fields: { field: string; message: string }[] = [],
    ) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
      this.fields = fields;
    }
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));

import {
  bulkDecisionAction,
  getApprovalStockContextAction,
  queueDecisionAction,
} from "@/app/(app)/inventory/actions";
import { INITIAL_QUEUE_ACTION_STATE } from "@/lib/inventory-queue";

const TX_ID = "11111111-1111-4111-8111-111111111111";

function tx(overrides: Record<string, unknown> = {}) {
  return {
    id: TX_ID,
    material_id: "mat-1",
    material_code: "MAT-XR-001",
    material_name: "X-Ray Tube Fuse 5A",
    transaction_type: "used",
    condition: "used",
    quantity: 2,
    unit: "pcs",
    status: "proposed",
    submitted_by: "other-user",
    submitted_by_name: "Rohan Mehta",
    ticket_code: "TKT-2027-0042",
    ticket_id: null,
    stock_location: "CENTRAL-STORE",
    location_id: "loc-1",
    reason: null,
    evidence_attachment_id: null,
    approved_by: null,
    approved_by_name: null,
    approved_at: null,
    created_at: "2027-01-02T00:00:00Z",
    override_required: false,
    no_approver_available: false,
    ...overrides,
  };
}

function availability(overrides: Record<string, unknown> = {}) {
  return {
    material_id: "mat-1",
    material_code: "MAT-XR-001",
    material_name: "X-Ray Tube Fuse 5A",
    part_number: null,
    category: null,
    unit: "pcs",
    location_id: "loc-1",
    location_code: "CENTRAL-STORE",
    location_name: "Central Warehouse",
    location_kind: "warehouse",
    location_active: true,
    on_hand: 12,
    proposed: 0,
    held: 0,
    available: 12,
    new_quantity: 12,
    used_collected_quantity: 0,
    last_activity_at: null,
    effective_minimum: 5,
    stock_status: "in_stock",
    minimum_source: "location",
    minimum_level: 5,
    ...overrides,
  };
}

beforeEach(() => {
  mocks.apiGet.mockReset();
  mocks.apiPost.mockReset();
  mocks.requireRole.mockReset();
  mocks.requireRole.mockResolvedValue({
    userId: "me",
    phone: "+919700000001",
    name: "Inventory User",
    roles: ["inventory_user"],
  });
  mocks.revalidatePath.mockReset();
});

describe("queueDecisionAction", () => {
  it("returns a reject-reason error without calling the API", async () => {
    const form = new FormData();
    form.set("transactionId", TX_ID);
    form.set("decision", "reject");
    form.set("reject_reason", "short");
    const state = await queueDecisionAction(INITIAL_QUEUE_ACTION_STATE, form);
    expect(state.status).toBe("error");
    expect(state.field).toBe("reject_reason");
    expect(state.errorCode).toBe("REJECT_REASON_REQUIRED");
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("posts the decision with actor, expected projection and unique key", async () => {
    mocks.apiPost.mockResolvedValue({
      ...tx(),
      status: "approved",
    });
    const form = new FormData();
    form.set("transactionId", TX_ID);
    form.set("decision", "approve");
    form.set("approval_note", "Slip checked");
    form.set("expected_projected", "10");
    const state = await queueDecisionAction(INITIAL_QUEUE_ACTION_STATE, form);
    expect(state.status).toBe("done");
    expect(state.result?.ok).toBe(true);
    expect(state.result?.materialName).toBe("X-Ray Tube Fuse 5A");
    expect(mocks.apiPost).toHaveBeenCalledTimes(1);
    const [path, body, phone, key] = mocks.apiPost.mock.calls[0];
    expect(path).toBe(`/v1/inventory/transactions/${TX_ID}/decision`);
    expect(body).toMatchObject({
      decision: "approve",
      comment: "Slip checked",
      reviewer_phone: "+919700000001",
      allow_negative: false,
      expected_projected: 10,
    });
    expect(phone).toBe("+919700000001");
    expect(typeof key).toBe("string");
    expect((key as string).length).toBeGreaterThan(10);
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/inventory");
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/inventory/${TX_ID}`);
  });

  it("maps a server self-approval conflict to a preserved error state", async () => {
    const { ApiError } = await import("@/infrastructure/api");
    mocks.apiPost.mockRejectedValue(
      new ApiError("self", 409, "SELF_APPROVAL_FORBIDDEN"),
    );
    const form = new FormData();
    form.set("transactionId", TX_ID);
    form.set("decision", "approve");
    const state = await queueDecisionAction(INITIAL_QUEUE_ACTION_STATE, form);
    expect(state.status).toBe("error");
    expect(state.errorCode).toBe("SELF_APPROVAL_FORBIDDEN");
    expect(state.message).toContain("different inventory approver");
  });
});

describe("getApprovalStockContextAction", () => {
  it("computes fresh stock impact from transaction and availability", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/inventory/transactions/")) return tx();
      if (path.startsWith("/v1/inventory/availability")) {
        return { items: [availability()], view: null, next_cursor: null };
      }
      throw new Error(`unexpected ${path}`);
    });
    const result = await getApprovalStockContextAction(TX_ID);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.context).toMatchObject({
        materialLabel: "X-Ray Tube Fuse 5A",
        materialCode: "MAT-XR-001",
        locationCode: "CENTRAL-STORE",
        locationName: "Central Warehouse",
        unit: "pcs",
        onHand: 12,
        signedQuantity: -2,
        projected: 10,
        minimum: 5,
      });
      expect(result.context.fetchedAt).toBeTruthy();
    }
  });

  it("returns a plain-language error when availability has no row", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/inventory/transactions/")) return tx();
      return { items: [], view: null, next_cursor: null };
    });
    const result = await getApprovalStockContextAction(TX_ID);
    expect(result).toEqual({
      ok: false,
      message:
        "Current stock figures are unavailable for this movement's location. Open the movement to review.",
    });
  });
});

describe("bulkDecisionAction validation and orchestration", () => {
  const TX2 = "22222222-2222-4222-8222-222222222222";

  it("rejects an invalid shared reject reason before any API call", async () => {
    const form = new FormData();
    form.set("decision", "reject");
    form.set("transaction_ids", JSON.stringify([TX_ID]));
    form.set("reject_reason", "short");
    const state = await bulkDecisionAction(INITIAL_QUEUE_ACTION_STATE, form);
    expect(state.status).toBe("error");
    expect(state.field).toBe("reject_reason");
    expect(mocks.apiGet).not.toHaveBeenCalled();
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("loops the single endpoint with unique keys, shared note and per-item partial failure", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.endsWith(TX_ID)) return tx();
      if (path.endsWith(TX2)) {
        return tx({
          id: TX2,
          material_name: "Cooling Fan Assembly",
          submitted_by: "other-user",
        });
      }
      throw new Error(`unexpected ${path}`);
    });
    const { ApiError } = await import("@/infrastructure/api");
    mocks.apiPost
      .mockResolvedValueOnce({ ...tx(), status: "approved" })
      .mockRejectedValueOnce(
        new ApiError(
          "This movement would take MAT-X to -2 pcs at STORE. Record opening stock, reduce the quantity, or approve with an audited override.",
          409,
          "NEGATIVE_STOCK_BLOCKED",
        ),
      );
    const form = new FormData();
    form.set("decision", "approve");
    form.set("transaction_ids", JSON.stringify([TX_ID, TX2]));
    form.set("approval_note", "Shared note");
    const state = await bulkDecisionAction(INITIAL_QUEUE_ACTION_STATE, form);
    expect(state.status).toBe("done");
    expect(state.results).toHaveLength(2);
    expect(state.results?.[0].ok).toBe(true);
    expect(state.results?.[1]).toMatchObject({
      transactionId: TX2,
      ok: false,
      errorCode: "NEGATIVE_STOCK_BLOCKED",
    });
    expect(state.results?.[1].message).toContain("Record opening stock");
    expect(mocks.apiPost).toHaveBeenCalledTimes(2);
    expect(mocks.apiPost.mock.calls[0][3]).not.toBe(
      mocks.apiPost.mock.calls[1][3],
    );
    expect(mocks.apiPost.mock.calls[0][1]).toMatchObject({
      decision: "approve",
      comment: "Shared note",
    });
    expect(mocks.apiPost.mock.calls[1][1]).toMatchObject({
      decision: "approve",
      comment: "Shared note",
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/inventory");
  });

  it("does not bulk approve override-needed or self-submitted rows", async () => {
    mocks.apiGet
      .mockResolvedValueOnce(tx({ override_required: true }))
      .mockResolvedValueOnce(tx({ id: TX2, submitted_by: "me" }));
    const form = new FormData();
    form.set("decision", "approve");
    form.set("transaction_ids", JSON.stringify([TX_ID, TX2]));
    const state = await bulkDecisionAction(INITIAL_QUEUE_ACTION_STATE, form);
    expect(state.results?.map((result) => result.errorCode)).toEqual([
      "NEGATIVE_STOCK_BLOCKED",
      "SELF_APPROVAL_FORBIDDEN",
    ]);
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("sends the same shared reject reason to every selected movement", async () => {
    mocks.apiGet.mockImplementation(async () => tx());
    mocks.apiPost.mockResolvedValue({ ...tx(), status: "rejected" });
    const form = new FormData();
    form.set("decision", "reject");
    form.set("transaction_ids", JSON.stringify([TX_ID, TX2]));
    form.set("reject_reason", "Wrong material selected — same reason");
    const state = await bulkDecisionAction(INITIAL_QUEUE_ACTION_STATE, form);
    expect(state.status).toBe("done");
    expect(state.results?.every((result) => result.ok)).toBe(true);
    expect(mocks.apiPost).toHaveBeenCalledTimes(2);
    for (const call of mocks.apiPost.mock.calls) {
      expect(call[1]).toMatchObject({
        decision: "reject",
        comment: "Wrong material selected — same reason",
      });
    }
  });
});

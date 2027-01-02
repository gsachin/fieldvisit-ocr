import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiPost: vi.fn(),
  requireRole: vi.fn(),
  redirect: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: (...args: unknown[]) => mocks.revalidatePath(...args),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    mocks.redirect(url);
    throw new Error("NEXT_REDIRECT");
  },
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
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));

import { decideMaterialAction } from "@/app/(app)/inventory/[id]/actions";
import { INITIAL_DECISION_ACTION_STATE } from "@/lib/material-decision";

const TX_ID = "11111111-1111-4111-8111-111111111111";

function form(extra: Record<string, string> = {}): FormData {
  const data = new FormData();
  data.set("transactionId", TX_ID);
  data.set("decision", "approve");
  for (const [key, value] of Object.entries(extra)) data.set(key, value);
  return data;
}

beforeEach(() => {
  mocks.apiPost.mockReset();
  mocks.requireRole.mockReset();
  mocks.requireRole.mockResolvedValue({
    userId: "me",
    phone: "+919700000001",
    name: "Inventory User",
    roles: ["inventory_user"],
  });
  mocks.redirect.mockReset();
  mocks.revalidatePath.mockReset();
});

describe("decideMaterialAction Flow 01 outcomes", () => {
  it("returns a validation state without redirecting for a short reject reason", async () => {
    const state = await decideMaterialAction(
      INITIAL_DECISION_ACTION_STATE,
      form({ decision: "reject", reject_reason: "short" }),
    );
    expect(state.status).toBe("error");
    expect(state.field).toBe("reject_reason");
    expect(state.errorCode).toBe("REJECT_REASON_REQUIRED");
    expect(mocks.apiPost).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("redirects approved decisions to the detail outcome with fresh server data", async () => {
    mocks.apiPost.mockResolvedValue({ id: TX_ID, status: "approved" });
    await expect(
      decideMaterialAction(
        INITIAL_DECISION_ACTION_STATE,
        form({ decision: "approve", approval_note: "Checked" }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith(
      `/inventory/${TX_ID}?decided=approve`,
    );
    expect(mocks.apiPost.mock.calls[0][1]).toMatchObject({
      decision: "approve",
      comment: "Checked",
      reviewer_phone: "+919700000001",
      allow_negative: false,
    });
  });

  it("keeps the override query marker and validates override reason", async () => {
    const invalid = await decideMaterialAction(
      INITIAL_DECISION_ACTION_STATE,
      form({
        decision: "approve",
        allow_negative: "on",
        override_reason: "short",
      }),
    );
    expect(invalid.status).toBe("error");
    expect(invalid.field).toBe("override_reason");
    expect(mocks.apiPost).not.toHaveBeenCalled();

    mocks.apiPost.mockResolvedValue({ id: TX_ID, status: "approved" });
    await expect(
      decideMaterialAction(
        INITIAL_DECISION_ACTION_STATE,
        form({
          decision: "approve",
          allow_negative: "on",
          override_reason: "Emergency service manager approval",
          expected_projected: "-1",
        }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith(
      `/inventory/${TX_ID}?decided=approve&override=1`,
    );
    expect(mocks.apiPost.mock.calls[0][1]).toMatchObject({
      allow_negative: true,
      override_reason: "Emergency service manager approval",
      expected_projected: -1,
    });
  });

  it("returns mapped backend errors as state instead of redirecting", async () => {
    const { ApiError } = await import("@/infrastructure/api");
    mocks.apiPost.mockRejectedValue(
      new ApiError(
        "Stock changed since the preview was shown. Review the updated figures and approve again.",
        409,
        "STOCK_CHANGED",
      ),
    );
    const state = await decideMaterialAction(
      INITIAL_DECISION_ACTION_STATE,
      form({ decision: "approve" }),
    );
    expect(state.status).toBe("error");
    expect(state.errorCode).toBe("STOCK_CHANGED");
    expect(state.field).toBe("form");
    expect(state.message).toContain("Stock changed");
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});

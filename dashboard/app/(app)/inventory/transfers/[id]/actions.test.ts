/** G04/IU-042: receive and cancel actions propagate backend allowed_actions. */

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockApiError extends Error {
    status: number;
    code: string;
    fields: { field: string; message: string }[];
    allowedActions: string[];
    constructor(
      message: string,
      code = "VALIDATION_FAILED",
      fields: { field: string; message: string }[] = [],
      allowedActions: string[] = [],
      status = 422,
    ) {
      super(message);
      this.code = code;
      this.fields = fields;
      this.allowedActions = allowedActions;
      this.status = status;
    }
  }
  return {
    MockApiError,
    apiPost: vi.fn(),
    redirect: vi.fn(),
    revalidatePath: vi.fn(),
  };
});

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/infrastructure/auth", () => ({
  TRANSFER_ROLES: ["inventory_user", "system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: ["inventory_user"],
  }),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.MockApiError,
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));

import {
  cancelTransferAction,
  receiveTransferAction,
} from "./actions";
import { INITIAL_TRANSFER_CANCEL_STATE } from "@/lib/transfers";

function formData(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

beforeEach(() => {
  mocks.apiPost.mockReset();
  mocks.redirect.mockReset();
  mocks.revalidatePath.mockReset();
});

describe("transfer detail actions G04 P1", () => {
  it("redirects receive errors with encoded allowed action params", async () => {
    mocks.redirect.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
    mocks.apiPost.mockRejectedValueOnce(
      new mocks.MockApiError(
        "The destination location is inactive.",
        "LOCATION_INACTIVE",
        [],
        ["activate_location", "cancel_transfer"],
        422,
      ),
    );
    await expect(
      receiveTransferAction(formData({ transferId: "tr-1" })),
    ).rejects.toThrow("NEXT_REDIRECT:");
    const target = String(mocks.redirect.mock.calls[0][0]);
    const url = new URL(target, "http://local");
    expect(url.pathname).toBe("/inventory/transfers/tr-1");
    expect(url.searchParams.get("error_code")).toBe("LOCATION_INACTIVE");
    expect(url.searchParams.get("error")).toBeNull();
    expect(url.searchParams.getAll("action")).toEqual([
      "activate_location",
      "cancel_transfer",
    ]);
  });

  it("redirects missing ids and non-API receive failures with allowlisted error codes", async () => {
    mocks.redirect.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
    await expect(receiveTransferAction(formData({}))).rejects.toThrow(
      "NEXT_REDIRECT:/inventory/transfers?error_code=TRANSFER_NOT_SPECIFIED",
    );
    mocks.apiPost.mockRejectedValueOnce(new Error("socket secret detail"));
    await expect(
      receiveTransferAction(formData({ transferId: "tr-1" })),
    ).rejects.toThrow(
      "NEXT_REDIRECT:/inventory/transfers/tr-1?error_code=TRANSFER_RECEIVE_FAILED",
    );
  });

  it("redirects to received=1 after successful receipt", async () => {
    mocks.apiPost.mockResolvedValueOnce({ id: "tr-1", status: "received" });
    mocks.redirect.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
    await expect(
      receiveTransferAction(formData({ transferId: "tr-1" })),
    ).rejects.toThrow("NEXT_REDIRECT:/inventory/transfers/tr-1?received=1");
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/inventory/transfers/tr-1/receive",
      {},
      "+919700000001",
      expect.any(String),
    );
  });

  it("returns cancel validation errors and propagates allowed_actions on API errors", async () => {
    const blank = await cancelTransferAction(
      INITIAL_TRANSFER_CANCEL_STATE,
      formData({ transferId: "tr-1", reason: "  " }),
    );
    expect(blank.error).toContain("Explain why");
    expect(blank.allowedActions).toEqual([]);
    expect(mocks.apiPost).not.toHaveBeenCalled();

    mocks.apiPost.mockRejectedValueOnce(
      new mocks.MockApiError(
        "A received transfer cannot be cancelled.",
        "TRANSFER_ALREADY_RECEIVED",
        [],
        ["view_transfer", "create_adjustment"],
        409,
      ),
    );
    const result = await cancelTransferAction(
      INITIAL_TRANSFER_CANCEL_STATE,
      formData({ transferId: "tr-1", reason: "Vehicle did not depart." }),
    );
    expect(result.code).toBe("TRANSFER_ALREADY_RECEIVED");
    expect(result.allowedActions).toEqual(["view_transfer", "create_adjustment"]);
    expect(result.error).toContain("received");
  });
});

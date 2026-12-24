/**
 * G04 / MDA-191, IU-042: transfer dispatch maps backend fields/allowed_actions
 * to inline state; server-backed material search and availability lookup
 * validate input and map API/forbidden errors.
 */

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
    apiGet: vi.fn(),
    apiPost: vi.fn(),
    redirect: vi.fn(),
    revalidatePath: vi.fn(),
    requireRole: vi.fn(),
  };
});

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/infrastructure/auth", () => ({
  TRANSFER_ROLES: ["inventory_user", "system_admin"],
  requireRole: (...args: unknown[]) => mocks.requireRole(...args),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.MockApiError,
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));

import {
  dispatchTransferAction,
  loadTransferMaterialAvailabilityAction,
  searchTransferMaterialsAction,
} from "./actions";
import { INITIAL_TRANSFER_ACTION_STATE } from "@/lib/transfers";

const MATERIAL_ID = "11111111-1111-4111-8111-111111111111";

function formData(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

const validForm = () =>
  formData({
    sourceId: "loc-src",
    destinationId: "loc-dst",
    reason: "Replenish van stock for the week",
    linesJson: JSON.stringify([
      {
        materialId: MATERIAL_ID,
        quantity: "2",
        condition: "new",
        serials: "",
        materialSerialised: false,
      },
    ]),
    idempotencyKey: "g04-key",
  });

beforeEach(() => {
  mocks.apiGet.mockReset();
  mocks.apiPost.mockReset();
  mocks.redirect.mockReset();
  mocks.revalidatePath.mockReset();
  mocks.requireRole.mockReset();
  mocks.requireRole.mockResolvedValue({
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: ["inventory_user"],
  });
});

describe("dispatchTransferAction G04 P1", () => {
  it("maps backend fields and allowed_actions into inline state", async () => {
    mocks.apiPost.mockRejectedValueOnce(
      new mocks.MockApiError(
        "Only 1 pcs of FIL-01 is available at LOC-SRC.",
        "TRANSFER_SOURCE_INSUFFICIENT",
        [
          {
            field: "lines[0].quantity",
            message: "Reduce this line to 1 pcs.",
          },
          { field: "reason", message: "Add more detail." },
        ],
        ["reduce_quantity", "record_opening_stock"],
        409,
      ),
    );
    const result = await dispatchTransferAction(
      INITIAL_TRANSFER_ACTION_STATE,
      validForm(),
    );
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/inventory/transfers",
      expect.objectContaining({
        source_location_id: "loc-src",
        destination_location_id: "loc-dst",
        reason: "Replenish van stock for the week",
        lines: [
          {
            material_id: MATERIAL_ID,
            quantity: 2,
            condition: "new",
            part_serials: [],
          },
        ],
      }),
      "+919700000001",
      "g04-key",
    );
    expect(result.code).toBe("TRANSFER_SOURCE_INSUFFICIENT");
    expect(result.error).toContain("Only 1 pcs");
    expect(result.errors).toEqual({
      "lines.0.quantity": "Reduce this line to 1 pcs.",
      reason: "Add more detail.",
    });
    expect(result.allowedActions).toEqual([
      "reduce_quantity",
      "record_opening_stock",
    ]);
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("returns local validation field errors for invalid drafts and non-JSON lines", async () => {
    const invalid = await dispatchTransferAction(
      INITIAL_TRANSFER_ACTION_STATE,
      formData({ sourceId: "loc-src", destinationId: "loc-dst", reason: "x" }),
    );
    expect(invalid.errors.reason).toContain("at least 10 characters");
    expect(invalid.errors.lines).toBe("Add at least one material line.");
    expect(mocks.apiPost).not.toHaveBeenCalled();

    const badJson = await dispatchTransferAction(
      INITIAL_TRANSFER_ACTION_STATE,
      formData({
        sourceId: "loc-src",
        destinationId: "loc-dst",
        reason: "Replenish van stock for the week",
        linesJson: "{bad",
      }),
    );
    expect(badJson.error).toContain("lines were not valid");
    expect(badJson.code).toBe("VALIDATION_FAILED");
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("dispatches, revalidates and redirects to the transfer detail", async () => {
    mocks.redirect.mockImplementation((url: string) => {
      throw new Error(`NEXT_REDIRECT:${url}`);
    });
    mocks.apiPost.mockResolvedValueOnce({
      id: "tr-1",
      code: "TRF-001",
      lines: [{ material_id: MATERIAL_ID }],
    });
    await expect(
      dispatchTransferAction(INITIAL_TRANSFER_ACTION_STATE, validForm()),
    ).rejects.toThrow("NEXT_REDIRECT:/inventory/transfers/tr-1?dispatched=1");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/inventory/transfers");
    expect(mocks.revalidatePath).toHaveBeenCalledWith(
      `/inventory/materials/${MATERIAL_ID}`,
    );
  });

  it("returns a generic safe error for non-API failures", async () => {
    mocks.apiPost.mockRejectedValueOnce(new Error("socket secret detail"));
    const result = await dispatchTransferAction(
      INITIAL_TRANSFER_ACTION_STATE,
      validForm(),
    );
    expect(result.error).toBe("The stock transfer could not be dispatched.");
    expect(result.error).not.toContain("secret");
  });
});

describe("transfer material lookup actions (MDA-191)", () => {
  it("searches materials server-side and returns active matches", async () => {
    mocks.apiGet.mockResolvedValueOnce({
      items: [
        {
          id: MATERIAL_ID,
          code: "PART-Z-200",
          name: "Remote Sensor",
          unit: "pcs",
        },
      ],
      next_cursor: null,
    });
    const result = await searchTransferMaterialsAction(" PN-999 ");
    expect(mocks.requireRole).toHaveBeenCalledWith([
      "inventory_user",
      "system_admin",
    ]);
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/materials?q=PN-999&limit=50",
      "+919700000001",
    );
    expect(result).toEqual({
      items: [
        expect.objectContaining({ code: "PART-Z-200", name: "Remote Sensor" }),
      ],
      error: null,
      code: null,
    });
  });

  it("validates blank/overlong searches and maps API/network errors", async () => {
    const blank = await searchTransferMaterialsAction("   ");
    expect(blank.error).toContain("Enter a barcode");
    expect(blank.code).toBe("VALIDATION_FAILED");
    expect(mocks.apiGet).not.toHaveBeenCalled();

    const long = await searchTransferMaterialsAction("x".repeat(201));
    expect(long.error).toContain("200 characters");
    expect(long.code).toBe("VALIDATION_FAILED");

    mocks.apiGet.mockRejectedValueOnce(
      new mocks.MockApiError(
        "Forbidden",
        "FORBIDDEN",
        [],
        [],
        403,
      ),
    );
    const forbidden = await searchTransferMaterialsAction("FIL-01");
    expect(forbidden.code).toBe("FORBIDDEN");
    expect(forbidden.error).toBeTruthy();
    expect(forbidden.items).toEqual([]);

    mocks.apiGet.mockRejectedValueOnce(new Error("network secret"));
    const network = await searchTransferMaterialsAction("FIL-01");
    expect(network.error).toContain("Material search failed");
    expect(network.error).not.toContain("secret");
  });

  it("loads availability for an explicitly selected material and rejects invalid IDs", async () => {
    const invalid = await loadTransferMaterialAvailabilityAction("not-a-uuid");
    expect(invalid.code).toBe("VALIDATION_FAILED");
    expect(invalid.error).toContain("valid material");
    expect(mocks.apiGet).not.toHaveBeenCalled();

    mocks.apiGet.mockResolvedValueOnce({
      items: [{ material_id: MATERIAL_ID, location_code: "LOC-SRC" }],
    });
    const result = await loadTransferMaterialAvailabilityAction(MATERIAL_ID);
    expect(mocks.apiGet).toHaveBeenCalledWith(
      `/v1/inventory/availability?material_id=${MATERIAL_ID}&limit=500&include_inactive=false`,
      "+919700000001",
    );
    expect(result.error).toBeNull();
    expect(result.items).toHaveLength(1);

    mocks.apiGet.mockRejectedValueOnce(
      new mocks.MockApiError("Forbidden", "FORBIDDEN", [], [], 403),
    );
    const forbidden = await loadTransferMaterialAvailabilityAction(MATERIAL_ID);
    expect(forbidden.code).toBe("FORBIDDEN");
    expect(forbidden.items).toEqual([]);
  });
});

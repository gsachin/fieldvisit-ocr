/**
 * MDA-162/MDA-186: "Save & add another" keeps the recorded-list filters so
 * returning to the receipts list restores the user's view.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class ApiError extends Error {
    status = 500;
    code = "UNKNOWN";
    fields: { field: string; message: string }[] = [];
    constructor(message: string, status = 500, code = "UNKNOWN") {
      super(message);
      this.status = status;
      this.code = code;
    }
  }
  return { apiPost: vi.fn(), ApiError };
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/infrastructure/auth", () => ({
  COST_ROLES: ["master_data_admin", "system_admin"],
  RECEIPT_ROLES: ["inventory_user", "system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => ({
    userId: "user-1",
    name: "Inventory User",
    phone: "+919700000001",
    roles: ["inventory_user"],
  }),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.ApiError,
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));

import { redirect } from "next/navigation";

import { createSupplierReceiptAction } from "@/app/(app)/inventory/receipts/actions";
import { INITIAL_SUPPLIER_RECEIPT_STATE } from "@/lib/supplier-receipts";

const LOC_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

function formData(extra: Record<string, string> = {}): FormData {
  const form = new FormData();
  form.set("materialId", "mat-1");
  form.set("locationId", LOC_ID);
  form.set("quantity", "5");
  form.set("supplierName", "MedSupply");
  form.set("grnReference", "GRN-7");
  form.set("location_id", LOC_ID);
  form.set("intent", "add_another");
  for (const [key, value] of Object.entries(extra)) form.set(key, value);
  return form;
}

beforeEach(() => {
  mocks.apiPost.mockReset();
  vi.mocked(redirect).mockReset();
  mocks.apiPost.mockResolvedValue({ id: "row-1" });
});

async function captureRedirect(form: FormData): Promise<string> {
  let target = "";
  vi.mocked(redirect).mockImplementation((url: string) => {
    target = url;
    throw new Error("NEXT_REDIRECT");
  });
  await expect(
    createSupplierReceiptAction(INITIAL_SUPPLIER_RECEIPT_STATE, form),
  ).rejects.toThrow("NEXT_REDIRECT");
  return target;
}

describe("createSupplierReceiptAction recorded-list filters", () => {
  it("carries allow-listed filter_* fields into the add-another redirect", async () => {
    const target = await captureRedirect(
      formData({
        grnLineNo: "2",
        filter_supplier: "MedSupply",
        filter_material_id: "mat-1",
        filter_q: "GRN-9",
        filter_location_id: LOC_ID,
        filter_from: "2026-12-20",
        filter_to: "2026-12-21",
        not_a_filter: "drop-me",
      }),
    );

    expect(target.startsWith("/inventory/receipts?")).toBe(true);
    const params = new URL(target, "http://x").searchParams;
    expect(params.get("saved")).toBe("1");
    expect(params.get("saved_id")).toBe("row-1");
    expect(params.get("supplier")).toBe("MedSupply");
    expect(params.get("grn")).toBe("GRN-7");
    expect(params.get("grn_line_no")).toBe("2");
    expect(params.get("filter_supplier")).toBe("MedSupply");
    expect(params.get("filter_material_id")).toBe("mat-1");
    expect(params.get("filter_q")).toBe("GRN-9");
    expect(params.get("filter_location_id")).toBe(LOC_ID);
    expect(params.get("filter_from")).toBe("2026-12-20");
    expect(params.get("filter_to")).toBe("2026-12-21");
    expect(params.has("not_a_filter")).toBe(false);
  });

  it("keeps the plain save redirect to the receipt detail page", async () => {
    const target = await captureRedirect(
      formData({ intent: "save", filter_q: "GRN-9" }),
    );

    expect(target).toBe("/inventory/row-1?received=1");
  });

  it("maps backend field errors into action fieldErrors", async () => {
    const error = new mocks.ApiError(
      "One or more fields are invalid.",
      422,
      "VALIDATION_FAILED",
    );
    error.code = "VALIDATION_FAILED";
    error.fields = [
      { field: "grn_reference", message: "Value error, Enter a GRN reference." },
      { field: "quantity", message: "Enter a quantity greater than 0." },
    ];
    mocks.apiPost.mockRejectedValueOnce(error);
    const result = await createSupplierReceiptAction(
      INITIAL_SUPPLIER_RECEIPT_STATE,
      formData({ intent: "save" }),
    );
    expect(result.code).toBe("VALIDATION_FAILED");
    expect(result.fieldErrors).toEqual({
      grn_reference: "Enter a GRN reference.",
      quantity: "Enter a quantity greater than 0.",
    });
  });
});

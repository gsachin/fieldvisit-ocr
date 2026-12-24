/**
 * G07 / MDA-144: material create/update actions return field/duplicate error
 * state with submitted values preserved instead of redirecting to banners.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class ApiError extends Error {
    status: number;
    code: string;
    fields: { field: string; message: string }[];
    allowedActions: string[];

    constructor(
      message: string,
      status = 500,
      code = "UNKNOWN",
      fields: { field: string; message: string }[] = [],
      allowedActions: string[] = [],
    ) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
      this.fields = fields;
      this.allowedActions = allowedActions;
    }
  }
  return {
    apiGet: vi.fn(),
    apiPost: vi.fn(),
    apiPatch: vi.fn(),
    apiPut: vi.fn(),
    apiPutForm: vi.fn(),
    apiDelete: vi.fn(),
    requireRole: vi.fn(),
    ApiError,
    roles: ["inventory_user"] as string[],
  };
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/infrastructure/auth", () => ({
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  MASTER_DATA_ROLES: ["master_data_admin", "system_admin"],
  COST_ROLES: ["master_data_admin", "system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: (...args: unknown[]) => mocks.requireRole(...args),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.ApiError,
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
  apiPatch: (...args: unknown[]) => mocks.apiPatch(...args),
  apiPut: (...args: unknown[]) => mocks.apiPut(...args),
  apiPutForm: (...args: unknown[]) => mocks.apiPutForm(...args),
  apiDelete: (...args: unknown[]) => mocks.apiDelete(...args),
}));

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  INITIAL_MATERIAL_FORM_STATE,
  type MaterialFormState,
} from "@/lib/material-form";
import { createMaterialAction, updateMaterialAction } from "./actions";

const MATERIAL_ID = "11111111-1111-4111-8111-111111111111";
const STORE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

async function captureRedirect(run: () => Promise<unknown>): Promise<string> {
  let target = "";
  vi.mocked(redirect).mockImplementation((url: string) => {
    target = url;
    throw new Error("NEXT_REDIRECT");
  });
  await expect(run()).rejects.toThrow("NEXT_REDIRECT");
  return target;
}

function materialForm(extra: Record<string, string> = {}): FormData {
  const form = new FormData();
  form.set("code", "MDA144-NEW");
  form.set("name", "Typed Part");
  form.set("unit", "pcs");
  form.set("description", "Typed description");
  form.set("category", "Parts");
  form.set("part_number", "PN-NEW");
  form.set("barcode", "BC-NEW");
  for (const [key, value] of Object.entries(extra)) form.set(key, value);
  return form;
}

beforeEach(() => {
  mocks.roles = ["inventory_user"];
  mocks.requireRole.mockReset();
  mocks.requireRole.mockImplementation(async () => ({
    phone: "+919876543210",
    roles: mocks.roles,
  }));
  for (const fn of [
    mocks.apiGet,
    mocks.apiPost,
    mocks.apiPatch,
    mocks.apiPut,
    mocks.apiPutForm,
    mocks.apiDelete,
  ]) {
    fn.mockReset();
  }
  vi.mocked(revalidatePath).mockClear();
  vi.mocked(redirect).mockReset();
});

describe("createMaterialAction", () => {
  it("returns inline field errors with preserved values and no redirect", async () => {
    const result: MaterialFormState = await createMaterialAction(
      INITIAL_MATERIAL_FORM_STATE,
      materialForm({
        code: "",
        name: "",
        unit: "",
        minimum_level: "-1",
        description: "Keep this description",
        category: "Keep category",
      }),
    );
    expect(result.fieldErrors).toEqual({
      code: "Enter a material code.",
      name: "Enter a material name.",
      unit: "Enter a unit.",
      minimum_level: "The minimum level must be zero or a positive number.",
    });
    expect(result.values.name).toBe("");
    expect(result.values.description).toBe("Keep this description");
    expect(result.values.category).toBe("Keep category");
    expect(result.error).toBeNull();
    expect(mocks.apiPost).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("maps backend duplicate fields and points at the existing material", async () => {
    mocks.apiPost.mockRejectedValue(
      new mocks.ApiError(
        "Another material (A-1) already uses this barcode.",
        409,
        "BARCODE_DUPLICATE",
        [
          {
            field: "barcode",
            message: "Another material (A-1) already uses this barcode.",
          },
          { field: "existing_material_id", message: MATERIAL_ID },
          { field: "existing_material_code", message: "A-1" },
        ],
      ),
    );
    const result = await createMaterialAction(
      INITIAL_MATERIAL_FORM_STATE,
      materialForm({ barcode: "BC-DUP" }),
    );
    expect(result.error).toBeNull();
    expect(result.fieldErrors.barcode).toBe(
      "Another material (A-1) already uses this barcode.",
    );
    expect(result.conflict).toEqual({
      field: "barcode",
      materialId: MATERIAL_ID,
      materialCode: "A-1",
    });
    expect(result.values).toMatchObject({
      code: "MDA144-NEW",
      name: "Typed Part",
      barcode: "BC-DUP",
      description: "Typed description",
    });
    expect(result.code).toBe("BARCODE_DUPLICATE");
    expect(redirect).not.toHaveBeenCalled();
  });

  it("maps price validation errors for commercial roles", async () => {
    mocks.roles = ["master_data_admin"];
    const result = await createMaterialAction(
      INITIAL_MATERIAL_FORM_STATE,
      materialForm({
        chargeable: "on",
        sale_price: "",
        gst_rate_percent: "18",
      }),
    );
    expect(result.fieldErrors.sale_price).toBeTruthy();
    expect(result.values.sale_price).toBe("");
    expect(result.values.gst_rate_percent).toBe("18");
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("lets master-data admins create with commercial, pricing and cost fields", async () => {
    mocks.roles = ["master_data_admin"];
    mocks.apiPost.mockResolvedValue({ id: MATERIAL_ID });
    const target = await captureRedirect(() =>
      createMaterialAction(
        INITIAL_MATERIAL_FORM_STATE,
        materialForm({
          chargeable: "on",
          sale_price: "123.45",
          cost_price: "80",
          gst_rate_percent: "18",
          hsn_sac: "8504",
        }),
      ),
    );
    const [, body] = mocks.apiPost.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(body).toMatchObject({
      chargeable: true,
      unit_price_minor: 12345,
      cost_price_minor: 8000,
      gst_rate_bp: 1800,
      hsn_sac: "8504",
    });
    expect(target).toBe(
      `/inventory/materials?created=1&created_id=${MATERIAL_ID}&chargeable=1`,
    );
  });

  it("ignores forged commercial fields submitted by inventory users", async () => {
    mocks.roles = ["inventory_user"];
    mocks.apiPost.mockResolvedValue({ id: MATERIAL_ID });
    await captureRedirect(() =>
      createMaterialAction(
        INITIAL_MATERIAL_FORM_STATE,
        materialForm({
          chargeable: "on",
          sale_price: "10",
          cost_price: "5",
          gst_rate_percent: "18",
          hsn_sac: "8504",
        }),
      ),
    );
    const [, body] = mocks.apiPost.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    for (const key of [
      "chargeable",
      "unit_price_minor",
      "cost_price_minor",
      "gst_rate_bp",
      "hsn_sac",
    ]) {
      expect(body).not.toHaveProperty(key);
    }
  });

  it("posts the material with an idempotency key and redirects on success", async () => {
    mocks.apiPost.mockResolvedValue({ id: MATERIAL_ID });
    const target = await captureRedirect(() =>
      createMaterialAction(INITIAL_MATERIAL_FORM_STATE, materialForm()),
    );
    expect(mocks.apiPost).toHaveBeenCalledTimes(1);
    const [path, body, phone, idempotencyKey] = mocks.apiPost.mock.calls[0] as [
      string,
      Record<string, unknown>,
      string,
      string,
    ];
    expect(path).toBe("/v1/materials");
    expect(body).toMatchObject({
      code: "MDA144-NEW",
      name: "Typed Part",
      unit: "pcs",
      description: "Typed description",
      category: "Parts",
      part_number: "PN-NEW",
      barcode: "BC-NEW",
      active: true,
    });
    expect(body).not.toHaveProperty("chargeable");
    expect(phone).toBe("+919876543210");
    expect(typeof idempotencyKey).toBe("string");
    expect(revalidatePath).toHaveBeenCalledWith("/inventory/materials");
    expect(target).toBe(
      `/inventory/materials?created=1&created_id=${MATERIAL_ID}`,
    );
  });
});

describe("updateMaterialAction", () => {
  function editForm(extra: Record<string, string> = {}): FormData {
    const form = materialForm({
      materialId: MATERIAL_ID,
      code: "MDA144-EXISTING",
      original_default_location_id: STORE_ID,
      default_location_id: STORE_ID,
    });
    for (const [key, value] of Object.entries(extra)) form.set(key, value);
    return form;
  }

  it("returns inline validation errors with preserved edits and no API call", async () => {
    const result = await updateMaterialAction(
      INITIAL_MATERIAL_FORM_STATE,
      editForm({ name: "", unit: "" }),
    );
    expect(result.fieldErrors).toEqual({
      name: "Enter a material name.",
      unit: "Enter a unit.",
    });
    expect(result.values).toMatchObject({
      name: "",
      unit: "",
      description: "Typed description",
      part_number: "PN-NEW",
    });
    expect(mocks.apiPatch).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("maps backend field errors and conflicts to inline state with preserved edits", async () => {
    mocks.apiGet.mockResolvedValue({ items: [] });
    mocks.apiPatch.mockRejectedValue(
      new mocks.ApiError(
        "Another material (A-1) already uses this part number.",
        409,
        "PART_NUMBER_DUPLICATE",
        [
          {
            field: "part_number",
            message: "Another material (A-1) already uses this part number.",
          },
          { field: "existing_material_id", message: MATERIAL_ID },
          { field: "existing_material_code", message: "A-1" },
        ],
      ),
    );
    const result = await updateMaterialAction(
      INITIAL_MATERIAL_FORM_STATE,
      editForm({ name: "Edited Name", part_number: "PN-DUP" }),
    );
    expect(result.fieldErrors.part_number).toBe(
      "Another material (A-1) already uses this part number.",
    );
    expect(result.conflict).toEqual({
      field: "part_number",
      materialId: MATERIAL_ID,
      materialCode: "A-1",
    });
    expect(result.values.name).toBe("Edited Name");
    expect(result.values.part_number).toBe("PN-DUP");
    expect(result.error).toBeNull();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("lets master-data admins update commercial pricing fields", async () => {
    mocks.roles = ["master_data_admin"];
    mocks.apiGet.mockResolvedValue({ items: [] });
    mocks.apiPatch.mockResolvedValue({ id: MATERIAL_ID });
    const target = await captureRedirect(() =>
      updateMaterialAction(
        INITIAL_MATERIAL_FORM_STATE,
        editForm({
          chargeable: "on",
          sale_price: "150.50",
          cost_price: "90",
          gst_rate_percent: "12",
          hsn_sac: "8504",
        }),
      ),
    );
    const [, body] = mocks.apiPatch.mock.calls[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(body).toMatchObject({
      chargeable: true,
      unit_price_minor: 15050,
      cost_price_minor: 9000,
      gst_rate_bp: 1200,
      hsn_sac: "8504",
    });
    expect(target).toBe("/inventory/materials?updated=1");
  });

  it("omits an unchanged default location and redirects on success", async () => {
    mocks.apiGet.mockResolvedValue({ items: [] });
    mocks.apiPatch.mockResolvedValue({ id: MATERIAL_ID });
    const target = await captureRedirect(() =>
      updateMaterialAction(
        INITIAL_MATERIAL_FORM_STATE,
        editForm({ name: "Edited Name" }),
      ),
    );
    expect(mocks.apiPatch).toHaveBeenCalledTimes(1);
    const [path, body, phone, idempotencyKey] = mocks.apiPatch.mock.calls[0] as [
      string,
      Record<string, unknown>,
      string,
      string,
    ];
    expect(path).toBe(`/v1/materials/${MATERIAL_ID}`);
    expect(body).not.toHaveProperty("default_location_id");
    expect(body).toMatchObject({
      name: "Edited Name",
      unit: "pcs",
      part_number: "PN-NEW",
      barcode: "BC-NEW",
    });
    expect(phone).toBe("+919876543210");
    expect(typeof idempotencyKey).toBe("string");
    expect(revalidatePath).toHaveBeenCalledWith("/inventory/materials");
    expect(revalidatePath).toHaveBeenCalledWith(
      `/inventory/materials/${MATERIAL_ID}`,
    );
    expect(target).toBe("/inventory/materials?updated=1");
  });
});

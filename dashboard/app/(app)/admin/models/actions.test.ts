import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockApiError extends Error {
    status = 422;
    code: string;
    fields: { field: string; message: string }[];
    constructor(
      message: string,
      code: string,
      fields: { field: string; message: string }[] = [],
    ) {
      super(message);
      this.code = code;
      this.fields = fields;
    }
  }
  return {
    MockApiError,
    apiPost: vi.fn(),
    apiPatch: vi.fn(),
    revalidatePath: vi.fn(),
  };
});

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/infrastructure/auth", () => ({
  MASTER_DATA_ROLES: ["master_data_admin", "system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    phone: "+919812345678",
    roles: ["master_data_admin"],
  }),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.MockApiError,
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
  apiPatch: (...args: unknown[]) => mocks.apiPatch(...args),
}));

import {
  INITIAL_MODEL_FORM_STATE,
} from "@/lib/model-admin";
import { createModelAction, updateModelAction } from "./actions";

function form(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

beforeEach(() => {
  mocks.apiPost.mockReset();
  mocks.apiPatch.mockReset();
  mocks.revalidatePath.mockReset();
});

describe("G11 model admin actions", () => {
  it("validates create input before calling the API", async () => {
    const result = await createModelAction(
      INITIAL_MODEL_FORM_STATE,
      form({ name: "Anita XRay 500" }),
    );
    expect(result.fieldErrors.product_code).toBe("Enter a product code.");
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("creates a model and returns a named inline saved state", async () => {
    mocks.apiPost.mockResolvedValueOnce({
      id: "model-1",
      product_code: "ANITA-XR-500",
      name: "Anita XRay 500",
      brand: "Anita",
      family: "XR",
      active: true,
      public_description: "Digital X-ray",
      website_published: true,
      equipment_usage_count: 0,
    });
    const result = await createModelAction(
      INITIAL_MODEL_FORM_STATE,
      form({
        product_code: " ANITA-XR-500 ",
        name: " Anita XRay 500 ",
        brand: " Anita ",
        family: " XR ",
        public_description: "Digital X-ray",
        active: "true",
        website_published: "on",
      }),
    );
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/models",
      {
        product_code: "ANITA-XR-500",
        name: "Anita XRay 500",
        brand: "Anita",
        family: "XR",
        active: true,
        public_description: "Digital X-ray",
        website_published: true,
      },
      "+919812345678",
    );
    expect(result.savedMessage).toBe("Anita XRay 500 created.");
    expect(result.model?.id).toBe("model-1");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/models");
  });

  it("maps duplicate product code and backend field errors inline", async () => {
    mocks.apiPost.mockRejectedValueOnce(
      new mocks.MockApiError(
        "A model with this product code already exists.",
        "MODEL_ALREADY_EXISTS",
      ),
    );
    const duplicate = await createModelAction(
      INITIAL_MODEL_FORM_STATE,
      form({ product_code: "DUP", name: "Duplicate" }),
    );
    expect(duplicate.fieldErrors.product_code).toContain("already exists");
    expect(duplicate.error).toBeNull();

    mocks.apiPatch.mockRejectedValueOnce(
      new mocks.MockApiError("Validation failed", "VALIDATION_FAILED", [
        { field: "name", message: "Enter the model name." },
      ]),
    );
    const invalid = await updateModelAction(
      INITIAL_MODEL_FORM_STATE,
      form({ modelId: "model-1", name: "Valid name" }),
    );
    expect(invalid.fieldErrors.name).toBe("Enter the model name.");
  });

  it("updates one model and returns <Name> updated.", async () => {
    mocks.apiPatch.mockResolvedValueOnce({
      id: "model-1",
      product_code: "ANITA-CT-64",
      name: "Anita CT 64 Prime",
      brand: "Anita Medical",
      family: "CT",
      active: false,
      public_description: "Updated",
      website_published: false,
      equipment_usage_count: 1,
    });
    const result = await updateModelAction(
      INITIAL_MODEL_FORM_STATE,
      form({
        modelId: "model-1",
        name: "Anita CT 64 Prime",
        brand: "Anita Medical",
        family: "CT",
        public_description: "Updated",
        active: "false",
      }),
    );
    expect(mocks.apiPatch).toHaveBeenCalledWith(
      "/v1/models/model-1",
      {
        name: "Anita CT 64 Prime",
        brand: "Anita Medical",
        family: "CT",
        public_description: "Updated",
        active: false,
        website_published: false,
      },
      "+919812345678",
    );
    expect(result.savedMessage).toBe("Anita CT 64 Prime updated.");
    expect(result.model?.active).toBe(false);
  });

  it("rejects inactive+published on create before calling the API", async () => {
    const result = await createModelAction(
      INITIAL_MODEL_FORM_STATE,
      form({
        product_code: "PRESTIGE-XR-505",
        name: "Prestige X-Ray 505",
        active: "false",
        website_published: "on",
      }),
    );
    expect(result.fieldErrors.website_published).toBe(
      "An inactive model cannot be published to the website. Unpublish it or keep it active.",
    );
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("rejects publishing an inactive model before calling the API", async () => {
    const result = await updateModelAction(
      INITIAL_MODEL_FORM_STATE,
      form({
        modelId: "model-1",
        name: "Anita CT 64 Prime",
        active: "false",
        website_published: "on",
      }),
    );
    expect(result.fieldErrors.website_published).toBe(
      "An inactive model cannot be published to the website. Unpublish it or keep it active.",
    );
    expect(mocks.apiPatch).not.toHaveBeenCalled();
  });

  it("returns a state error when the model id is missing", async () => {
    const result = await updateModelAction(
      INITIAL_MODEL_FORM_STATE,
      form({ name: "No id" }),
    );
    expect(result.error).toContain("not valid");
    expect(mocks.apiPatch).not.toHaveBeenCalled();
  });
});

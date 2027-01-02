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

import { INITIAL_SERVICE_TYPE_FORM_STATE } from "@/lib/service-types-admin";
import {
  createServiceTypeAction,
  updateServiceTypeAction,
} from "./actions";

function form(entries: Array<[string, string]>): FormData {
  const data = new FormData();
  for (const [key, value] of entries) data.append(key, value);
  return data;
}

beforeEach(() => {
  mocks.apiPost.mockReset();
  mocks.apiPatch.mockReset();
  mocks.revalidatePath.mockReset();
});

describe("G11 service-type admin actions", () => {
  it("validates structured checklist rows and code before calling the API", async () => {
    const result = await createServiceTypeAction(
      INITIAL_SERVICE_TYPE_FORM_STATE,
      form([
        ["code", "!!"],
        ["label", "Calibration"],
        ["checklist", "Check one"],
        ["checklist", "Check one"],
      ]),
    );
    expect(result.fieldErrors.code).toContain("2-40");
    expect(result.fieldErrors.checklist).toContain("Duplicate");
    expect(mocks.apiPost).not.toHaveBeenCalled();
  });

  it("creates a service type with cleaned checklist and idempotency key", async () => {
    mocks.apiPost.mockResolvedValueOnce({
      id: "st-1",
      code: "field_install",
      label: "Field install",
      active: true,
      requires_approval: false,
      checklist: ["Check power", "Check network"],
    });
    const result = await createServiceTypeAction(
      INITIAL_SERVICE_TYPE_FORM_STATE,
      form([
        ["code", " Field-Install "],
        ["label", "Field install"],
        ["checklist", " Check  power "],
        ["checklist", ""],
        ["checklist", "Check network"],
        ["idempotencyKey", "idem-1"],
      ]),
    );
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/service-types",
      {
        code: "field_install",
        label: "Field install",
        requires_approval: false,
        checklist: ["Check power", "Check network"],
      },
      "+919812345678",
      "idem-1",
    );
    expect(result.savedMessage).toBe("Field install created.");
    expect(result.serviceType?.id).toBe("st-1");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/service-types");
  });

  it("maps duplicate code to the code field inline", async () => {
    mocks.apiPost.mockRejectedValueOnce(
      new mocks.MockApiError(
        "A service type with this code already exists.",
        "SERVICE_TYPE_ALREADY_EXISTS",
      ),
    );
    const result = await createServiceTypeAction(
      INITIAL_SERVICE_TYPE_FORM_STATE,
      form([
        ["code", "install"],
        ["label", "Installation"],
        ["idempotencyKey", "idem-dup"],
      ]),
    );
    expect(result.fieldErrors.code).toContain("already exists");
    expect(result.error).toBeNull();
  });

  it("updates one service type and returns <Label> updated.", async () => {
    mocks.apiPatch.mockResolvedValueOnce({
      id: "st-1",
      code: "calibration",
      label: "Calibration visit",
      active: true,
      requires_approval: true,
      checklist: ["Zero the scale"],
    });
    const result = await updateServiceTypeAction(
      INITIAL_SERVICE_TYPE_FORM_STATE,
      form([
        ["serviceTypeId", "st-1"],
        ["label", "Calibration visit"],
        ["active", "true"],
        ["requires_approval", "on"],
        ["checklist", "Zero the scale"],
      ]),
    );
    expect(mocks.apiPatch).toHaveBeenCalledWith(
      "/v1/service-types/st-1",
      {
        label: "Calibration visit",
        active: true,
        requires_approval: true,
        checklist: ["Zero the scale"],
      },
      "+919812345678",
    );
    expect(result.savedMessage).toBe("Calibration visit updated.");
  });

  it("sends active=false when deactivation is confirmed", async () => {
    mocks.apiPatch.mockResolvedValueOnce({
      id: "st-1",
      code: "temp_visit",
      label: "Temporary visit",
      active: false,
      requires_approval: false,
      checklist: [],
    });
    const result = await updateServiceTypeAction(
      INITIAL_SERVICE_TYPE_FORM_STATE,
      form([
        ["serviceTypeId", "st-1"],
        ["label", "Temporary visit"],
        ["active", "false"],
        ["checklist", ""],
      ]),
    );
    expect(mocks.apiPatch).toHaveBeenCalledWith(
      "/v1/service-types/st-1",
      {
        label: "Temporary visit",
        active: false,
        requires_approval: false,
        checklist: [],
      },
      "+919812345678",
    );
    expect(result.savedMessage).toBe("Temporary visit updated.");
  });

  it("maps duplicate code exactly and role-denied errors to plain copy", async () => {
    mocks.apiPost.mockRejectedValueOnce(
      new mocks.MockApiError(
        "A service type with this code already exists.",
        "SERVICE_TYPE_ALREADY_EXISTS",
      ),
    );
    const duplicate = await createServiceTypeAction(
      INITIAL_SERVICE_TYPE_FORM_STATE,
      form([
        ["code", "install"],
        ["label", "Installation"],
        ["idempotencyKey", "idem-dup-exact"],
      ]),
    );
    expect(duplicate.fieldErrors.code).toBe(
      "Code already exists — choose another.",
    );
    expect(duplicate.error).toBeNull();

    mocks.apiPatch.mockRejectedValueOnce(
      new mocks.MockApiError("Forbidden", "FORBIDDEN"),
    );
    const forbidden = await updateServiceTypeAction(
      INITIAL_SERVICE_TYPE_FORM_STATE,
      form([
        ["serviceTypeId", "st-1"],
        ["label", "Calibration"],
        ["active", "true"],
        ["checklist", "Zero the scale"],
      ]),
    );
    expect(forbidden.error).toBe("Your role cannot manage service types.");
    expect(forbidden.error).not.toContain("403");
    expect(forbidden.error).not.toContain("FORBIDDEN");
  });

  it("maps a backend checklist error inline", async () => {
    mocks.apiPatch.mockRejectedValueOnce(
      new mocks.MockApiError("Validation failed", "VALIDATION_FAILED", [
        {
          field: "checklist",
          message: "Keep each item to 200 characters or fewer.",
        },
      ]),
    );
    const result = await updateServiceTypeAction(
      INITIAL_SERVICE_TYPE_FORM_STATE,
      form([
        ["serviceTypeId", "st-1"],
        ["label", "Calibration"],
        ["checklist", "Item"],
      ]),
    );
    expect(result.fieldErrors.checklist).toContain("200 characters");
  });
});

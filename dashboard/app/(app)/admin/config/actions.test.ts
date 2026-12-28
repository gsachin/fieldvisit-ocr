import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockApiError extends Error {
    status = 422;
    code: string;
    fields: { field: string; message: string }[];
    requestId = "req-1";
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
    apiPut: vi.fn(),
    revalidatePath: vi.fn(),
    requireRole: vi.fn(),
    requireRoleCalls: [] as string[][],
  };
});

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/infrastructure/auth", () => ({
  SYSTEM_ADMIN_ROLES: ["system_admin"],
  requireRole: (roles: string[]) => {
    mocks.requireRoleCalls.push(roles);
    return mocks.requireRole(roles);
  },
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.MockApiError,
  apiPut: (...args: unknown[]) => mocks.apiPut(...args),
}));

import { saveTaxProfileAction } from "./actions";
import { INITIAL_TAX_PROFILE_FORM_STATE } from "@/lib/tax-profile";

const MH_GSTIN = ["27", "ABCPE", "1234F", "1ZB"].join("");
const KA_GSTIN = ["29", "ABCPE", "1234F", "1Z7"].join("");

function form(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

beforeEach(() => {
  mocks.apiPut.mockReset();
  mocks.revalidatePath.mockReset();
  mocks.requireRoleCalls.length = 0;
  mocks.requireRole.mockResolvedValue({
    userId: "user-1",
    phone: "+919812345678",
    roles: ["system_admin"],
  });
});

describe("G1 / AND-05 saveTaxProfileAction", () => {
  it("re-checks the system admin role and saves the profile", async () => {
    mocks.apiPut.mockResolvedValueOnce({
      id: "row-1",
      legal_name: "Anita Medical Systems Pvt Ltd",
      gstin: MH_GSTIN,
      state_code: "27",
      address: "Pune",
      updated_by: "user-1",
      updated_at: "2026-12-27T00:00:00Z",
    });
    const result = await saveTaxProfileAction(
      INITIAL_TAX_PROFILE_FORM_STATE,
      form({
        legal_name: " Anita Medical Systems Pvt Ltd ",
        gstin: MH_GSTIN,
        state_code: "27",
        address: " Pune ",
      }),
    );
    expect(mocks.requireRoleCalls).toEqual([["system_admin"]]);
    expect(mocks.apiPut).toHaveBeenCalledWith(
      "/v1/admin/tax-profile",
      {
        legal_name: "Anita Medical Systems Pvt Ltd",
        gstin: MH_GSTIN,
        state_code: "27",
        address: "Pune",
      },
      "+919812345678",
    );
    expect(result.error).toBeNull();
    expect(result.profile?.state_code).toBe("27");
    expect(result.savedMessage).toBe("Company tax profile saved.");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/admin/config");
  });

  it("rejects GSTIN/state mismatch before calling the API", async () => {
    const result = await saveTaxProfileAction(
      INITIAL_TAX_PROFILE_FORM_STATE,
      form({
        legal_name: "Anita Medical Systems Pvt Ltd",
        gstin: KA_GSTIN,
        state_code: "27",
        address: "",
      }),
    );
    expect(result.fieldErrors.gstin).toBe(
      "GSTIN state code must match the selected GST state.",
    );
    expect(mocks.apiPut).not.toHaveBeenCalled();
  });

  it("maps backend field errors inline", async () => {
    mocks.apiPut.mockRejectedValueOnce(
      new mocks.MockApiError("Some tax profile fields are invalid.", "VALIDATION_FAILED", [
        { field: "state_code", message: "Choose a valid GST state code." },
      ]),
    );
    const result = await saveTaxProfileAction(
      INITIAL_TAX_PROFILE_FORM_STATE,
      form({
        legal_name: "Anita Medical Systems Pvt Ltd",
        gstin: MH_GSTIN,
        state_code: "27",
        address: "",
      }),
    );
    expect(result.fieldErrors.state_code).toBe("Choose a valid GST state code.");
    expect(result.error).toBeNull();
  });

  it("reports forbidden saves without leaking API internals", async () => {
    mocks.apiPut.mockRejectedValueOnce(
      new mocks.MockApiError("This action requires the system-admin role.", "FORBIDDEN"),
    );
    const result = await saveTaxProfileAction(
      INITIAL_TAX_PROFILE_FORM_STATE,
      form({
        legal_name: "Anita Medical Systems Pvt Ltd",
        gstin: MH_GSTIN,
        state_code: "27",
        address: "",
      }),
    );
    expect(result.error).toBe("Your role cannot edit the company tax profile.");
    expect(result.profile).toBeNull();
  });
});

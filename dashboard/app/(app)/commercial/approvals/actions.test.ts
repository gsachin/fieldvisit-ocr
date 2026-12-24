/**
 * G12 / RM-028, RM-045: commercial approval action validates reasons, maps
 * backend validation fields/errors with request reference and keeps success
 * redirect context.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockApiError extends Error {
    status = 422;
    code: string;
    fields: { field: string; message: string }[];
    extra: Record<string, unknown>;
    requestId: string | null;
    allowedActions: string[];
    constructor(
      message: string,
      code: string,
      fields: { field: string; message: string }[] = [],
      requestId: string | null = null,
    ) {
      super(message);
      this.code = code;
      this.fields = fields;
      this.extra = {};
      this.requestId = requestId;
      this.allowedActions = [];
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
  APPROVER_ROLES: ["reporting_manager", "master_data_admin", "system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Approver",
    phone: "+919700000001",
    roles: ["reporting_manager"],
  }),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.MockApiError,
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
}));

import { decideCommercialApprovalAction } from "@/app/(app)/commercial/approvals/actions";
import { INITIAL_APPROVAL_ACTION_STATE } from "@/lib/commercial-approvals";

function form(overrides: Record<string, string> = {}): FormData {
  const data = new FormData();
  data.set("decisionId", "decision-1");
  data.set("decision", "approved");
  data.set("reason", "");
  data.set("entityLabel", "Quotation QTN-2026-0001");
  data.set("idempotencyKey", "key-1");
  for (const [key, value] of Object.entries(overrides)) data.set(key, value);
  return data;
}

describe("G12 commercial approval action", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.redirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
  });

  it("rejects blank rejection reasons locally and keeps the reason on API errors", async () => {
    const missing = await decideCommercialApprovalAction(
      INITIAL_APPROVAL_ACTION_STATE,
      form({ decision: "rejected", reason: "  " }),
    );
    expect(missing.error).toBe("Add a reason for rejecting this step.");
    expect(missing.fieldErrors.reason).toBeTruthy();
    expect(mocks.apiPost).not.toHaveBeenCalled();

    mocks.apiPost.mockRejectedValue(
      new mocks.MockApiError(
        "Reason rejected.",
        "VALIDATION_FAILED",
        [{ field: "reason", message: "Explain why this approval step is rejected." }],
        "req-ref-7",
      ),
    );
    const invalid = await decideCommercialApprovalAction(
      INITIAL_APPROVAL_ACTION_STATE,
      form({ decision: "rejected", reason: "Discount too high" }),
    );
    expect(invalid.fieldErrors.reason).toBe(
      "Explain why this approval step is rejected.",
    );
    expect(invalid.requestId).toBe("req-ref-7");
    expect(invalid.error).toBe("Explain why this approval step is rejected.");
    expect(mocks.redirect).not.toHaveBeenCalled();
  });

  it("maps stale/out-of-sequence codes to actionable messages", async () => {
    mocks.apiPost.mockRejectedValueOnce(
      new mocks.MockApiError("out of sequence", "APPROVAL_OUT_OF_SEQUENCE", [], "ref-2"),
    );
    const outOfSequence = await decideCommercialApprovalAction(
      INITIAL_APPROVAL_ACTION_STATE,
      form(),
    );
    expect(outOfSequence.error).toContain("earlier step");
    expect(outOfSequence.code).toBe("APPROVAL_OUT_OF_SEQUENCE");
    expect(outOfSequence.requestId).toBe("ref-2");

    mocks.apiPost.mockRejectedValueOnce(
      new mocks.MockApiError("already", "APPROVAL_ALREADY_DECIDED"),
    );
    const decided = await decideCommercialApprovalAction(
      INITIAL_APPROVAL_ACTION_STATE,
      form(),
    );
    expect(decided.error).toContain("already been decided");
  });

  it("posts the decision with the stable idempotency key and redirects with document context", async () => {
    mocks.apiPost.mockResolvedValue({ id: "decision-1" });
    await expect(
      decideCommercialApprovalAction(
        INITIAL_APPROVAL_ACTION_STATE,
        form({ decision: "rejected", reason: "Discount too high." }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/approval-decisions/decision-1/decision",
      { decision: "rejected", reason: "Discount too high." },
      "+919700000001",
      "key-1",
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/commercial/approvals");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/commercial");
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/commercial/approvals?decided=rejected&doc=Quotation+QTN-2026-0001",
    );
  });
});

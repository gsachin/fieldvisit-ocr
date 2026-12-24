/**
 * G12 / RM-040, RM-041: quotation workspace server actions (lifecycle, PDF,
 * send, PO capture/approve, release/reverse) validate inputs, forward
 * idempotency keys and map backend errors safely.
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
    apiPatch: vi.fn(),
    redirect: vi.fn(),
    revalidatePath: vi.fn(),
  };
});

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/infrastructure/auth", () => ({
  TICKET_APPROVER_ROLES: ["reporting_manager", "system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Manager",
    phone: "+919700000001",
    roles: ["reporting_manager"],
  }),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.MockApiError,
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
  apiPatch: (...args: unknown[]) => mocks.apiPatch(...args),
}));

import {
  acceptQuotationAction,
  amendQuotationAction,
  approvePurchaseOrderAction,
  createReleaseAction,
  generateQuotationPdfAction,
  issueQuotationAction,
  rejectQuotationAction,
  reverseReleaseAction,
  savePurchaseOrderAction,
  sendQuotationAction,
} from "@/app/(app)/commercial/quotations/[id]/actions";
import { INITIAL_COMMERCIAL_ACTION_STATE } from "@/lib/commercial-actions";

function form(entries: Record<string, string>): FormData {
  const data = new FormData();
  data.set("quotationId", "quote-1");
  data.set("idempotencyKey", "key-1");
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

describe("G12 quotation workspace actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.redirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
  });

  it("issues, accepts and sends with idempotency keys and redirect context", async () => {
    mocks.apiPost.mockResolvedValue({});
    for (const [action, endpoint, done] of [
      [issueQuotationAction, "/v1/quotations/quote-1/issue", "issued"],
      [acceptQuotationAction, "/v1/quotations/quote-1/accept", "accepted"],
      [sendQuotationAction, "/v1/quotations/quote-1/send", "sent"],
    ] as const) {
      await expect(
        action(INITIAL_COMMERCIAL_ACTION_STATE, form({})),
      ).rejects.toThrow("NEXT_REDIRECT");
      expect(mocks.apiPost).toHaveBeenCalledWith(
        endpoint,
        endpoint.endsWith("/send") ? { channel: "link" } : {},
        "+919700000001",
        "key-1",
      );
      expect(mocks.redirect).toHaveBeenLastCalledWith(
        `/commercial/quotations/quote-1?done=${done}`,
      );
    }
  });

  it("requires a customer rejection reason and persists it", async () => {
    const missing = await rejectQuotationAction(
      INITIAL_COMMERCIAL_ACTION_STATE,
      form({ reason: "  " }),
    );
    expect(missing.error).toBe("Add the customer's rejection reason.");
    expect(mocks.apiPost).not.toHaveBeenCalled();

    mocks.apiPost.mockResolvedValue({});
    await expect(
      rejectQuotationAction(
        INITIAL_COMMERCIAL_ACTION_STATE,
        form({ reason: "Customer chose another supplier." }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/quotations/quote-1/reject",
      { reason: "Customer chose another supplier." },
      "+919700000001",
      "key-1",
    );
  });

  it("maps PDF retry errors and redirects to the new version on amend", async () => {
    mocks.apiPost.mockRejectedValue(
      new mocks.MockApiError("storage down", "PDF_FAILED", [], "ref-pdf"),
    );
    const failed = await generateQuotationPdfAction(
      INITIAL_COMMERCIAL_ACTION_STATE,
      form({ force: "false" }),
    );
    expect(failed.code).toBe("PDF_FAILED");
    expect(failed.error).toContain("PDF generation failed");
    expect(failed.requestId).toBe("ref-pdf");
    expect(mocks.redirect).not.toHaveBeenCalled();

    mocks.apiPost.mockResolvedValue({ id: "quote-2" });
    await expect(
      amendQuotationAction(INITIAL_COMMERCIAL_ACTION_STATE, form({})),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenCalledWith(
      "/commercial/quotations/quote-2?done=amended",
    );
  });

  it("captures and edits purchase orders with parsed lines and PO mismatch mapping", async () => {
    const lines = JSON.stringify([
      {
        description: "CT filter",
        hsn_sac: "8481",
        quantity: 1,
        rate_paise: 10000,
        discount_paise: 0,
        gst_rate_bp: 1800,
      },
    ]);
    mocks.apiPost.mockResolvedValue({});
    await expect(
      savePurchaseOrderAction(
        INITIAL_COMMERCIAL_ACTION_STATE,
        form({
          poNumber: "PO-100",
          gstin: "27testgstinput",
          linesJson: lines,
        }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/purchase-orders",
      expect.objectContaining({
        quotation_id: "quote-1",
        po_number: "PO-100",
        gstin: "27TESTGSTINPUT",
        lines: [
          expect.objectContaining({
            description: "CT filter",
            rate_paise: 10000,
            gst_rate_bp: 1800,
          }),
        ],
      }),
      "+919700000001",
      "key-1",
    );
    expect(mocks.redirect).toHaveBeenLastCalledWith(
      "/commercial/quotations/quote-1?done=po-captured",
    );

    mocks.apiPatch.mockResolvedValue({});
    await expect(
      savePurchaseOrderAction(
        INITIAL_COMMERCIAL_ACTION_STATE,
        form({ poId: "po-1", poNumber: "PO-101", linesJson: lines }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    const patchBody = mocks.apiPatch.mock.calls[0][1] as Record<string, unknown>;
    expect(patchBody).not.toHaveProperty("quotation_id");
    expect(patchBody).not.toHaveProperty("pan");
    expect(mocks.apiPatch.mock.calls[0][0]).toBe("/v1/purchase-orders/po-1");
    expect(mocks.redirect).toHaveBeenLastCalledWith(
      "/commercial/quotations/quote-1?done=po-updated",
    );

    mocks.apiPost.mockRejectedValueOnce(
      new mocks.MockApiError(
        "PO mismatch",
        "PO_MISMATCH",
        [{ field: "exception_reason", message: "Required for mismatch." }],
      ),
    );
    const mismatch = await approvePurchaseOrderAction(
      INITIAL_COMMERCIAL_ACTION_STATE,
      form({ poId: "po-1", exceptionReason: "" }),
    );
    expect(mismatch.error).toContain("Record an exception reason");
    expect(mismatch.fieldErrors.exception_reason).toBe("Required for mismatch.");

    mocks.apiPost.mockResolvedValueOnce({ status: "pending_approval" });
    await expect(
      approvePurchaseOrderAction(
        INITIAL_COMMERCIAL_ACTION_STATE,
        form({ poId: "po-1", exceptionReason: "Agreed difference." }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.redirect).toHaveBeenLastCalledWith(
      "/commercial/quotations/quote-1?done=po-submitted",
    );
  });

  it("validates release/reversal payloads and maps blocked errors", async () => {
    const lines = JSON.stringify([{ line_no: 1, quantity: 1 }]);
    const noException = await createReleaseAction(
      INITIAL_COMMERCIAL_ACTION_STATE,
      form({ linesJson: lines }),
    );
    expect(noException.error).toContain("approved PO");
    expect(noException.fieldErrors.exception_reason).toBeTruthy();
    expect(mocks.apiPost).not.toHaveBeenCalled();

    mocks.apiPost.mockRejectedValueOnce(
      new mocks.MockApiError("Insufficient stock", "RELEASE_BLOCKED"),
    );
    const blocked = await createReleaseAction(
      INITIAL_COMMERCIAL_ACTION_STATE,
      form({
        linesJson: lines,
        purchaseOrderId: "11111111-1111-4111-8111-111111111111",
      }),
    );
    expect(blocked.code).toBe("RELEASE_BLOCKED");
    expect(blocked.error).toContain("Insufficient stock");

    mocks.apiPost.mockResolvedValue({});
    await expect(
      createReleaseAction(
        INITIAL_COMMERCIAL_ACTION_STATE,
        form({
          linesJson: lines,
          exceptionType: "warranty",
          exceptionReason: "Covered under warranty",
        }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.apiPost).toHaveBeenLastCalledWith(
      "/v1/releases",
      {
        quotation_id: "quote-1",
        purchase_order_id: null,
        exception_type: "warranty",
        exception_reason: "Covered under warranty",
        lines: [{ line_no: 1, quantity: 1 }],
      },
      "+919700000001",
      "key-1",
    );
    expect(mocks.redirect).toHaveBeenLastCalledWith(
      "/commercial/quotations/quote-1?done=released",
    );

    await expect(
      reverseReleaseAction(
        INITIAL_COMMERCIAL_ACTION_STATE,
        form({ releaseId: "release-1", reason: "Returned by engineer" }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.apiPost).toHaveBeenLastCalledWith(
      "/v1/releases/release-1/reverse",
      { reason: "Returned by engineer" },
      "+919700000001",
      "key-1",
    );
    expect(mocks.redirect).toHaveBeenLastCalledWith(
      "/commercial/quotations/quote-1?done=reversed",
    );
  });
});

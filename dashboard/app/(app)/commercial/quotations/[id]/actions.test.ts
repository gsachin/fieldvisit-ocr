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
    requireRole: vi.fn(),
    redirect: vi.fn(),
    revalidatePath: vi.fn(),
  };
});

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/infrastructure/auth", () => ({
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  PARTS_RELEASE_ROLES: ["inventory_user", "system_admin"],
  TICKET_APPROVER_ROLES: ["reporting_manager", "system_admin"],
  requireRole: (...args: unknown[]) => mocks.requireRole(...args),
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
  createQuotationAction,
  createReleaseAction,
  generateQuotationPdfAction,
  issueQuotationAction,
  rejectQuotationAction,
  reverseReleaseAction,
  savePurchaseOrderAction,
  sendForAcceptanceAction,
  sendQuotationAction,
  updateQuotationAction,
  verifyStockAction,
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
    mocks.requireRole.mockResolvedValue({
      userId: "user-1",
      name: "Manager",
      phone: "+919700000001",
      roles: ["reporting_manager"],
    });
    mocks.redirect.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
  });

  it("submits, accepts and sends with idempotency keys and redirect context", async () => {
    mocks.apiPost.mockResolvedValue({});
    for (const [action, endpoint, done] of [
      [issueQuotationAction, "/v1/quotations/quote-1/issue", "submitted"],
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
          gstin: "27abcpe1234f1zb",
          linesJson: lines,
        }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/purchase-orders",
      expect.objectContaining({
        quotation_id: "quote-1",
        po_number: "PO-100",
        gstin: ["27", "ABCPE", "1234F", "1ZB"].join(""),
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

  it("creates and updates draft quotations with parsed lines and contingency in paise", async () => {
    const lines = JSON.stringify([
      {
        kind: "part",
        material_id: "11111111-1111-4111-8111-111111111111",
        description: "CT filter",
        hsn_sac: "8481",
        quantity: 2,
        unit: "pcs",
        rate_paise: 10000,
        discount_paise: 1000,
        gst_rate_bp: 1800,
      },
      {
        kind: "service",
        description: "Installation",
        hsn_sac: "9987",
        quantity: 1,
        unit: "job",
        rate_paise: 5000,
        discount_paise: 0,
        gst_rate_bp: 1800,
      },
    ]);
    const missingTicket = await createQuotationAction(
      INITIAL_COMMERCIAL_ACTION_STATE,
      form({ linesJson: lines }),
    );
    expect(missingTicket.error).toBe("Choose the ticket this quotation is for.");
    expect(missingTicket.fieldErrors.ticketId).toBeDefined();
    expect(mocks.apiPost).not.toHaveBeenCalled();

    const badContingency = await createQuotationAction(
      INITIAL_COMMERCIAL_ACTION_STATE,
      form({ ticketId: "ticket-1", linesJson: lines, contingency: "abc" }),
    );
    expect(badContingency.fieldErrors.contingency).toBeDefined();

    const badLines = await createQuotationAction(
      INITIAL_COMMERCIAL_ACTION_STATE,
      form({
        ticketId: "ticket-1",
        contingency: "0",
        linesJson: JSON.stringify([
          {
            kind: "part",
            description: "CT filter",
            quantity: 1,
            rate_paise: 100,
            discount_paise: 0,
            gst_rate_bp: 1800,
          },
        ]),
      }),
    );
    expect(badLines.fieldErrors.lines).toContain("material");

    mocks.apiPost.mockResolvedValue({ id: "quote-9" });
    await expect(
      createQuotationAction(
        INITIAL_COMMERCIAL_ACTION_STATE,
        form({
          ticketId: "ticket-1",
          customerGstin: "27abcpe1234f1zb",
          validUntil: "2026-12-30",
          terms: "Net 15",
          description: "Internal note for reviewers",
          contingency: "125.50",
          linesJson: lines,
        }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.requireRole).toHaveBeenCalledWith([
      "reporting_manager",
      "system_admin",
    ]);
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/quotations",
      expect.objectContaining({
        ticket_id: "ticket-1",
        contingency_paise: 12550,
        customer_gstin: ["27", "ABCPE", "1234F", "1ZB"].join(""),
        valid_until: "2026-12-30",
        terms: "Net 15",
        description: "Internal note for reviewers",
        lines: [
          expect.objectContaining({
            kind: "part",
            material_id: "11111111-1111-4111-8111-111111111111",
            rate_paise: 10000,
          }),
          expect.objectContaining({ kind: "service", service_id: null }),
        ],
      }),
      "+919700000001",
      "key-1",
    );
    expect(mocks.redirect).toHaveBeenLastCalledWith(
      "/commercial/quotations/quote-9?done=created",
    );

    mocks.apiPatch.mockResolvedValue({});
    await expect(
      updateQuotationAction(
        INITIAL_COMMERCIAL_ACTION_STATE,
        form({ contingency: "10", linesJson: lines }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.apiPatch).toHaveBeenCalledWith(
      "/v1/quotations/quote-1",
      expect.objectContaining({
        contingency_paise: 1000,
        lines: expect.any(Array),
      }),
      "+919700000001",
      "key-1",
    );
    const patchBody = mocks.apiPatch.mock.calls[0][1] as Record<string, unknown>;
    expect(patchBody).not.toHaveProperty("ticket_id");
    expect(patchBody).toHaveProperty("description", null);
    expect(mocks.redirect).toHaveBeenLastCalledWith(
      "/commercial/quotations/quote-1?done=updated",
    );
  });

  it("verifies stock with approve or return and a mandatory return reason", async () => {
    const missingReason = await verifyStockAction(
      INITIAL_COMMERCIAL_ACTION_STATE,
      form({ decision: "return", reason: "  " }),
    );
    expect(missingReason.fieldErrors.reason).toBe(
      "Add a reason for returning the quotation.",
    );
    expect(mocks.apiPost).not.toHaveBeenCalled();

    mocks.apiPost.mockResolvedValue({});
    await expect(
      verifyStockAction(
        INITIAL_COMMERCIAL_ACTION_STATE,
        form({ decision: "approve" }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.requireRole).toHaveBeenCalledWith([
      "inventory_user",
      "master_data_admin",
      "system_admin",
    ]);
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/quotations/quote-1/verify-stock",
      { decision: "approve", reason: null },
      "+919700000001",
      "key-1",
    );
    expect(mocks.redirect).toHaveBeenLastCalledWith(
      "/commercial/quotations/quote-1?done=stock-verified",
    );

    await expect(
      verifyStockAction(
        INITIAL_COMMERCIAL_ACTION_STATE,
        form({ decision: "return", reason: "Out of stock" }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.apiPost).toHaveBeenLastCalledWith(
      "/v1/quotations/quote-1/verify-stock",
      { decision: "return", reason: "Out of stock" },
      "+919700000001",
      "key-1",
    );
    expect(mocks.redirect).toHaveBeenLastCalledWith(
      "/commercial/quotations/quote-1?done=stock-returned",
    );
  });

  it("sends inventory-verified quotations for acceptance as the preparer", async () => {
    mocks.apiPost.mockResolvedValue({});
    await expect(
      sendForAcceptanceAction(INITIAL_COMMERCIAL_ACTION_STATE, form({})),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.requireRole).toHaveBeenCalledWith([
      "reporting_manager",
      "system_admin",
    ]);
    expect(mocks.apiPost).toHaveBeenCalledWith(
      "/v1/quotations/quote-1/send-for-acceptance",
      {},
      "+919700000001",
      "key-1",
    );
    expect(mocks.redirect).toHaveBeenLastCalledWith(
      "/commercial/quotations/quote-1?done=issued",
    );
  });

  it("refuses every new action before calling the API when requireRole redirects", async () => {
    mocks.requireRole.mockRejectedValue(new Error("NEXT_REDIRECT"));
    const lines = JSON.stringify([
      {
        kind: "service",
        description: "Installation",
        quantity: 1,
        rate_paise: 5000,
        discount_paise: 0,
        gst_rate_bp: 1800,
      },
    ]);
    for (const call of [
      () =>
        createQuotationAction(
          INITIAL_COMMERCIAL_ACTION_STATE,
          form({ ticketId: "ticket-1", linesJson: lines }),
        ),
      () =>
        updateQuotationAction(
          INITIAL_COMMERCIAL_ACTION_STATE,
          form({ linesJson: lines, contingency: "0" }),
        ),
      () =>
        verifyStockAction(
          INITIAL_COMMERCIAL_ACTION_STATE,
          form({ decision: "approve" }),
        ),
      () =>
        sendForAcceptanceAction(INITIAL_COMMERCIAL_ACTION_STATE, form({})),
    ]) {
      await expect(call()).rejects.toThrow("NEXT_REDIRECT");
    }
    expect(mocks.apiPost).not.toHaveBeenCalled();
    expect(mocks.apiPatch).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});

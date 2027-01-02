import { describe, expect, it } from "vitest";

import {
  bulkApproveBlockReason,
  bulkResultBanner,
  canQuickApprove,
  failureGuidance,
  formatApprovalStockImpact,
  isBulkApproveEligible,
  isRetryableDecisionError,
  isSelfSubmitted,
  pruneSelectedIds,
  rowActionState,
  selectAllEligibleIds,
  summarizeBulkDecision,
} from "./inventory-queue";

const base = {
  id: "tx-1",
  status: "proposed",
  override_required: false,
  submitted_by: "other-user",
};

describe("inventory-queue selection helpers", () => {
  it("excludes override-needed and self-submitted rows from bulk/quick approve", () => {
    expect(isBulkApproveEligible(base, "me")).toBe(true);
    expect(canQuickApprove(base, "me")).toBe(true);
    expect(
      isBulkApproveEligible({ ...base, override_required: true }, "me"),
    ).toBe(false);
    expect(isBulkApproveEligible({ ...base, submitted_by: "me" }, "me")).toBe(
      false,
    );
    expect(isSelfSubmitted(base, "me")).toBe(false);
    expect(isSelfSubmitted({ ...base, submitted_by: "me" }, "me")).toBe(true);
  });

  it("selects only eligible rows for select-all and prunes missing ids", () => {
    const items = [
      base,
      { ...base, id: "tx-2", override_required: true },
      { ...base, id: "tx-3", submitted_by: "me" },
    ];
    expect(selectAllEligibleIds(items, "me")).toEqual(["tx-1"]);
    expect(pruneSelectedIds(["tx-1", "tx-2", "gone"], items)).toEqual([
      "tx-1",
      "tx-2",
    ]);
  });

  it("explains disabled bulk approve and keeps row action state", () => {
    expect(bulkApproveBlockReason([base], "me")).toBeNull();
    expect(
      bulkApproveBlockReason(
        [
          { ...base, override_required: true },
          { ...base, submitted_by: "me" },
        ],
        "me",
      ),
    ).toBe(
      "1 needs override — open individually to approve · 1 submitted by you — open individually to withdraw",
    );
    expect(rowActionState(base, "me")).toBe("approve");
    expect(
      rowActionState({ ...base, override_required: true }, "me"),
    ).toBe("override");
    expect(rowActionState({ ...base, submitted_by: "me" }, "me")).toBe(
      "self",
    );
  });
});

describe("inventory-queue result helpers", () => {
  it("summarises bulk results and builds honest banners", () => {
    const results = [
      { transactionId: "1", decision: "approve" as const, ok: true },
      { transactionId: "2", decision: "approve" as const, ok: false },
    ];
    expect(summarizeBulkDecision(results)).toEqual({
      total: 2,
      succeeded: 1,
      failed: 1,
    });
    expect(bulkResultBanner(results, "approve")).toBe(
      "1 of 2 material movements approved; 1 failed — see item details below.",
    );
    expect(
      bulkResultBanner(
        [{ transactionId: "1", decision: "approve", ok: true }],
        "approve",
      ),
    ).toBe(
      "1 of 1 material movement approved. Stock updated and recorded in history.",
    );
    expect(
      bulkResultBanner(
        [{ transactionId: "1", decision: "reject", ok: true }],
        "reject",
      ),
    ).toBe("1 of 1 material movement rejected. Stock unchanged.");
  });

  it("maps retryability and failure actions without retrying unsafe errors", () => {
    expect(isRetryableDecisionError("UNKNOWN")).toBe(true);
    expect(isRetryableDecisionError("INVENTORY_TXN_ALREADY_DECIDED")).toBe(
      false,
    );
    expect(failureGuidance("UNKNOWN").retryable).toBe(true);
    expect(failureGuidance("STOCK_CHANGED").action).toBe("open");
    expect(failureGuidance("NEGATIVE_STOCK_BLOCKED").actionLabel).toBe(
      "Open for override",
    );
    expect(failureGuidance("INVENTORY_TXN_ALREADY_DECIDED").action).toBe(
      "refresh",
    );
    expect(failureGuidance("SELF_APPROVAL_FORBIDDEN").retryable).toBe(false);
  });

  it("formats quick approve stock impact including minimum", () => {
    expect(
      formatApprovalStockImpact({
        materialLabel: "Fan",
        materialCode: "MAT-1",
        locationCode: "LOC",
        locationName: "Store",
        unit: "pcs",
        onHand: 12,
        signedQuantity: -2,
        projected: 10,
        minimum: 5,
        minimumSource: "location",
        fetchedAt: "2027-01-02T00:00:00Z",
      }),
    ).toBe(
      "On hand 12 pcs → Projected after approval 10 pcs (minimum 5 pcs)",
    );
    expect(
      formatApprovalStockImpact({
        materialLabel: "Fan",
        materialCode: "MAT-1",
        locationCode: "LOC",
        locationName: "Store",
        unit: "pcs",
        onHand: 0,
        signedQuantity: -2,
        projected: -2,
        minimum: null,
        minimumSource: "none",
        fetchedAt: "2027-01-02T00:00:00Z",
      }),
    ).toBe(
      "On hand 0 pcs → Projected after approval -2 pcs (no minimum set)",
    );
  });
});

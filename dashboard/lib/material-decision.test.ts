import { describe, expect, it } from "vitest";

import {
  APPROVE_NOTE_MAX,
  LEGACY_DECISION_COMMENT,
  OVERRIDE_REASON_MAX,
  OVERRIDE_REASON_MIN,
  REJECT_REASON_MAX,
  REJECT_REASON_MIN,
  REJECT_REASON_PRESETS,
  SELF_APPROVAL_MESSAGE,
  decisionCommentForDisplay,
  decisionErrorMapping,
  isSelfWithdrawal,
  validateApprovalNote,
  validateOverrideReason,
  validateRejectReason,
} from "./material-decision";

describe("MW-01.2 material decision validation", () => {
  it("requires a 10-500 char reject/withdraw reason", () => {
    expect(REJECT_REASON_MIN).toBe(10);
    expect(REJECT_REASON_MAX).toBe(500);
    expect(REJECT_REASON_PRESETS.length).toBeGreaterThan(0);

    expect(validateRejectReason("")).toMatchObject({ ok: false });
    expect(validateRejectReason("   ")).toMatchObject({ ok: false });
    expect(validateRejectReason("short")).toMatchObject({ ok: false });
    expect(validateRejectReason("123456789")).toMatchObject({ ok: false });

    const minimum = validateRejectReason(" 1234567890 ");
    expect(minimum).toEqual({ ok: true, value: "1234567890", error: null });

    const max = "x".repeat(REJECT_REASON_MAX);
    expect(validateRejectReason(max)).toEqual({ ok: true, value: max, error: null });
    expect(validateRejectReason("x".repeat(REJECT_REASON_MAX + 1)).ok).toBe(false);
  });

  it("presents decision comments and legacy/withdrawal labels", () => {
    expect(decisionCommentForDisplay("  Wrong quantity  ")).toBe("Wrong quantity");
    expect(decisionCommentForDisplay(null)).toBe(LEGACY_DECISION_COMMENT);
    expect(decisionCommentForDisplay("   ")).toBe(LEGACY_DECISION_COMMENT);
    expect(
      isSelfWithdrawal({
        status: "rejected",
        submitted_by: "u-1",
        approved_by: "u-1",
      }),
    ).toBe(true);
    expect(
      isSelfWithdrawal({
        status: "rejected",
        submitted_by: "u-1",
        approved_by: "u-2",
      }),
    ).toBe(false);
    expect(
      isSelfWithdrawal({
        status: "approved",
        submitted_by: "u-1",
        approved_by: "u-1",
      }),
    ).toBe(false);
  });

  it("validates negative-stock override reasons at 10-500 chars", () => {
    expect(OVERRIDE_REASON_MIN).toBe(10);
    expect(OVERRIDE_REASON_MAX).toBe(500);
    expect(validateOverrideReason("")).toMatchObject({ ok: false });
    expect(validateOverrideReason("   ")).toMatchObject({ ok: false });
    expect(validateOverrideReason("123456789")).toMatchObject({ ok: false });
    expect(validateOverrideReason(" 1234567890 ")).toEqual({
      ok: true,
      value: "1234567890",
      error: null,
    });
    const max = "x".repeat(OVERRIDE_REASON_MAX);
    expect(validateOverrideReason(max)).toEqual({ ok: true, value: max, error: null });
    expect(validateOverrideReason("x".repeat(OVERRIDE_REASON_MAX + 1)).ok).toBe(
      false,
    );
  });

  it("keeps approve notes optional up to 2000 chars", () => {
    expect(validateApprovalNote("")).toEqual({ ok: true, value: "", error: null });
    expect(validateApprovalNote("   ")).toEqual({ ok: true, value: "", error: null });
    expect(validateApprovalNote("Checked against the slip.").ok).toBe(true);
    expect(validateApprovalNote("x".repeat(APPROVE_NOTE_MAX)).ok).toBe(true);
    expect(validateApprovalNote("x".repeat(APPROVE_NOTE_MAX + 1)).ok).toBe(false);
  });

  it("maps backend decision errors to plain messages and recovery codes", () => {
    expect(
      decisionErrorMapping({ code: "SELF_APPROVAL_FORBIDDEN" }),
    ).toEqual({
      message: SELF_APPROVAL_MESSAGE,
      errorCode: "SELF_APPROVAL_FORBIDDEN",
    });
    expect(
      decisionErrorMapping({
        code: "REJECT_REASON_REQUIRED",
        fields: [{ field: "comment", message: "Add a reason." }],
      }),
    ).toEqual({
      message: "Add a reason.",
      errorCode: "REJECT_REASON_REQUIRED",
    });
    expect(
      decisionErrorMapping({ code: "NEGATIVE_STOCK_BLOCKED" }).errorCode,
    ).toBe("NEGATIVE_STOCK_BLOCKED");
    expect(
      decisionErrorMapping({ code: "NEGATIVE_STOCK_BLOCKED" }).message,
    ).toContain("Record opening stock");
    expect(
      decisionErrorMapping({
        code: "NEGATIVE_STOCK_BLOCKED",
        message: "This movement would take MAT-1 to -2 pcs at STORE.",
      }).message,
    ).toBe("This movement would take MAT-1 to -2 pcs at STORE.");
    expect(decisionErrorMapping({ code: "STOCK_CHANGED" })).toEqual({
      message:
        "Stock changed since the preview was shown. Refresh the figures and review again.",
      errorCode: "STOCK_CHANGED",
    });
    expect(
      decisionErrorMapping({
        code: "FORBIDDEN",
        message:
          "Your role cannot approve negative-stock overrides. Ask an inventory user or system admin.",
      }).message,
    ).toBe(
      "Your role cannot approve negative-stock overrides. Ask an inventory user or system admin.",
    );
    expect(
      decisionErrorMapping({ code: "INVENTORY_TXN_ALREADY_DECIDED" }).message,
    ).toContain("already decided");
    expect(decisionErrorMapping({ code: "MATERIAL_INACTIVE" })).toEqual({
      message:
        "This material is inactive and cannot be approved for new stock movements. Reject the movement or reactivate the material.",
      errorCode: "MATERIAL_INACTIVE",
    });
    expect(decisionErrorMapping({ code: "FORBIDDEN" }).message).toBe(
      "Your role cannot decide material movements.",
    );
    expect(
      decisionErrorMapping({
        code: "VALIDATION_FAILED",
        fields: [{ field: "comment", message: "Too long." }],
      }).message,
    ).toBe("Too long.");
    expect(
      decisionErrorMapping({ code: "SESSION_INVALID" }).message,
    ).toContain("session has expired");
    expect(
      decisionErrorMapping({ code: "OTHER", message: "Backend detail." }).message,
    ).toBe("Backend detail.");
  });
});

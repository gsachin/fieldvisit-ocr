// MW-01.2 / DEC-09: pure validation and error-mapping helpers for the S6
// material movement decision form. Mirrors backend MaterialTxnDecision rules
// (approve note optional <=2000; reject/withdraw reason 10–500;
// SELF_APPROVAL_FORBIDDEN; NEGATIVE_STOCK_BLOCKED).

export const REJECT_REASON_MIN = 10;
export const REJECT_REASON_MAX = 500;
export const APPROVE_NOTE_MAX = 2000;
export const OVERRIDE_REASON_MIN = 10;
export const OVERRIDE_REASON_MAX = 500;

export const OVERRIDE_HELPER =
  "Recorded in the movement audit trail and history, and other inventory/system admins are notified. Clear the negative balance with a receipt or positive adjustment before period close.";

export interface DecisionActionState {
  status: "idle" | "error";
  message?: string | null;
  errorCode?: string | null;
  field?:
    | "approval_note"
    | "reject_reason"
    | "override_reason"
    | "form"
    | null;
}

export const INITIAL_DECISION_ACTION_STATE: DecisionActionState = {
  status: "idle",
};

export const OVERRIDE_REASON_MESSAGE =
  "Add an override reason (10–500 characters) explaining why stock may go below zero.";

export const REJECT_REASON_PRESETS = [
  "Wrong quantity counted",
  "Wrong material selected",
  "Duplicate entry",
  "Opening stock missing",
  "Other correction",
] as const;

export const LEGACY_DECISION_COMMENT = "No reason recorded (legacy)";

export function decisionCommentForDisplay(
  comment: string | null | undefined,
): string {
  const trimmed = (comment ?? "").trim();
  return trimmed || LEGACY_DECISION_COMMENT;
}

export function isSelfWithdrawal(transaction: {
  status: string;
  submitted_by?: string | null;
  approved_by?: string | null;
}): boolean {
  return (
    transaction.status === "rejected" &&
    Boolean(transaction.submitted_by) &&
    transaction.submitted_by === transaction.approved_by
  );
}

export const SELF_APPROVAL_MESSAGE =
  "You submitted this movement, so a different inventory approver must approve it. You can withdraw it with a reason.";

export const REJECT_REASON_MESSAGE =
  "Add a reason for rejecting (10–500 characters) so the submitter and audit record know why.";

export interface TextValidation {
  ok: boolean;
  value: string;
  error: string | null;
}

export function validateRejectReason(raw: string): TextValidation {
  const value = raw.trim();
  if (value.length < REJECT_REASON_MIN) {
    return {
      ok: false,
      value,
      error: `Reason for rejecting must be at least ${REJECT_REASON_MIN} characters.`,
    };
  }
  if (value.length > REJECT_REASON_MAX) {
    return {
      ok: false,
      value,
      error: `Reason for rejecting must be ${REJECT_REASON_MAX} characters or fewer.`,
    };
  }
  return { ok: true, value, error: null };
}

export function validateOverrideReason(raw: string): TextValidation {
  const value = raw.trim();
  if (value.length < OVERRIDE_REASON_MIN) {
    return {
      ok: false,
      value,
      error: `Override reason must be at least ${OVERRIDE_REASON_MIN} characters.`,
    };
  }
  if (value.length > OVERRIDE_REASON_MAX) {
    return {
      ok: false,
      value,
      error: `Override reason must be ${OVERRIDE_REASON_MAX} characters or fewer.`,
    };
  }
  return { ok: true, value, error: null };
}

export function validateApprovalNote(raw: string): TextValidation {
  const value = raw.trim();
  if (value.length > APPROVE_NOTE_MAX) {
    return {
      ok: false,
      value,
      error: `Approval note must be ${APPROVE_NOTE_MAX} characters or fewer.`,
    };
  }
  return { ok: true, value, error: null };
}

export interface DecisionErrorInput {
  code: string | null | undefined;
  message?: string | null;
  fields?: { field: string; message: string }[];
}

export interface DecisionErrorMapping {
  message: string;
  errorCode: string;
}

export function decisionErrorMapping({
  code,
  message,
  fields,
}: DecisionErrorInput): DecisionErrorMapping {
  const normalized = code ?? "UNKNOWN";
  switch (normalized) {
    case "SELF_APPROVAL_FORBIDDEN":
      return { message: SELF_APPROVAL_MESSAGE, errorCode: normalized };
    case "REJECT_REASON_REQUIRED":
      return {
        message: fields?.[0]?.message ?? REJECT_REASON_MESSAGE,
        errorCode: normalized,
      };
    case "NEGATIVE_STOCK_BLOCKED":
      return {
        message:
          message ??
          "Approving would take stock below zero. Record opening stock, add stock by adjustment, or reject with a reason.",
        errorCode: normalized,
      };
    case "STOCK_CHANGED":
      return {
        message:
          message ??
          "Stock changed since the preview was shown. Refresh the figures and review again.",
        errorCode: normalized,
      };
    case "INVENTORY_TXN_ALREADY_DECIDED":
      return {
        message:
          "This movement was already decided. Refresh to see the latest state.",
        errorCode: normalized,
      };
    case "MATERIAL_INACTIVE":
      return {
        message:
          "This material is inactive and cannot be approved for new stock movements. Reject the movement or reactivate the material.",
        errorCode: normalized,
      };
    case "VALIDATION_FAILED": {
      const detail = fields?.[0]?.message ?? message ?? "Check the decision fields.";
      return {
        message: detail.replace(/^Value error,\s*/i, ""),
        errorCode: normalized,
      };
    }
    case "FORBIDDEN":
      return {
        message:
          message && message.toLowerCase().includes("negative-stock override")
            ? message
            : "Your role cannot decide material movements.",
        errorCode: normalized,
      };
    case "SESSION_INVALID":
    case "ACTOR_REQUIRED":
    case "UNAUTHORIZED":
      return {
        message:
          "Your session has expired or could not be verified. Sign in again to continue.",
        errorCode: normalized,
      };
    default:
      return {
        message: message ?? "The decision could not be saved.",
        errorCode: normalized,
      };
  }
}

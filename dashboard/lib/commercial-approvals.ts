// G12 / RM-028: shared state/validation for commercial approval decisions.

export interface ApprovalActionState {
  error: string | null;
  fieldErrors: Record<string, string>;
  code: string | null;
  requestId?: string | null;
}

export const INITIAL_APPROVAL_ACTION_STATE: ApprovalActionState = {
  error: null,
  fieldErrors: {},
  code: null,
  requestId: null,
};

export const APPROVAL_ERROR_MESSAGES: Record<string, string> = {
  APPROVAL_ALREADY_DECIDED:
    "This approval step has already been decided. Reload the inbox to see the current chain.",
  APPROVAL_OUT_OF_SEQUENCE:
    "An earlier step in this approval chain is still pending. Decide earlier steps first.",
  FORBIDDEN:
    "Your role cannot decide this step, or you created this document.",
  VALIDATION_FAILED: "The decision was not valid.",
};

export function validateApprovalReason(
  decision: string,
  reason: string,
): string | null {
  const trimmed = reason.trim();
  if (decision === "rejected" && !trimmed) {
    return "Add a reason for rejecting this step.";
  }
  if (trimmed.length > 500) {
    return "Keep the reason under 500 characters.";
  }
  return null;
}

export function approvalOutcomeMessage(
  decided: string | null,
  doc: string | null,
): string | null {
  if (decided !== "approved" && decided !== "rejected") return null;
  const label = doc?.trim() || "This document";
  if (decided === "approved") {
    return `Step approved for ${label}.`;
  }
  return `Step rejected for ${label}. The document returned to draft and remaining pending steps were cancelled.`;
}

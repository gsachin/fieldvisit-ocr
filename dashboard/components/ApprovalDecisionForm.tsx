"use client";

import {
  startTransition,
  useActionState,
  useRef,
  useState,
} from "react";

import { decideCommercialApprovalAction } from "@/app/(app)/commercial/approvals/actions";
import {
  INITIAL_APPROVAL_ACTION_STATE,
  validateApprovalReason,
  type ApprovalActionState,
} from "@/lib/commercial-approvals";

type Decision = "approved" | "rejected";

export function ApprovalDecisionForm({
  decisionId,
  entityLabel,
  requiresMismatchConfirm = false,
}: {
  decisionId: string;
  entityLabel: string;
  requiresMismatchConfirm?: boolean;
}) {
  const [state, formAction, pending] = useActionState<
    ApprovalActionState,
    FormData
  >(decideCommercialApprovalAction, INITIAL_APPROVAL_ACTION_STATE);
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [dialogDecision, setDialogDecision] = useState<Decision | null>(null);
  const [idempotencyKey] = useState(() => {
    try {
      return crypto.randomUUID();
    } catch {
      return `approval-${Date.now()}`;
    }
  });
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const prefix = `approval-${decisionId}`;
  const reasonError = localError ?? state.fieldErrors.reason ?? null;
  const generalError = localError ?? state.error;

  function submitDecision(decision: Decision) {
    setLocalError(null);
    const data = new FormData();
    data.set("decisionId", decisionId);
    data.set("decision", decision);
    data.set("reason", reason);
    data.set("entityLabel", entityLabel);
    data.set("idempotencyKey", idempotencyKey);
    startTransition(() => {
      formAction(data);
    });
  }

  function requestDecision(decision: Decision) {
    const problem = validateApprovalReason(decision, reason);
    if (problem) {
      setLocalError(problem);
      reasonRef.current?.focus();
      return;
    }
    setLocalError(null);
    if (
      decision === "rejected" ||
      (decision === "approved" && requiresMismatchConfirm)
    ) {
      setDialogDecision(decision);
      dialogRef.current?.showModal();
      return;
    }
    submitDecision(decision);
  }

  const dialogTitle =
    dialogDecision === "rejected"
      ? "Reject this approval step?"
      : "Approve with a recorded PO mismatch exception?";
  const dialogConfirm =
    dialogDecision === "rejected"
      ? "Confirm rejection"
      : "Confirm approval with exception";

  return (
    <>
      <form
        className="decision-form"
        onSubmit={(event) => event.preventDefault()}
        noValidate
      >
        {generalError ? (
          <div className="banner banner-error" role="alert">
            <span>{generalError}</span>
            {state.requestId ? (
              <span className="field-hint queue-error-ref">
                Reference: <code>{state.requestId}</code>
              </span>
            ) : null}
          </div>
        ) : null}
        <div className="field">
          <label htmlFor={`${prefix}-reason`}>
            Reason{" "}
            <span className="muted">
              (required to reject; optional to approve)
            </span>
          </label>
          <textarea
            ref={reasonRef}
            id={`${prefix}-reason`}
            name="reason"
            rows={3}
            maxLength={500}
            value={reason}
            disabled={pending}
            aria-required={true}
            aria-invalid={Boolean(reasonError)}
            aria-describedby={`${prefix}-reason-hint${
              reasonError ? ` ${prefix}-reason-error` : ""
            }`}
            onChange={(event) => {
              setReason(event.target.value);
              setLocalError(null);
            }}
            placeholder="What did you check on the quotation or PO?"
          />
          <span className="field-hint" id={`${prefix}-reason-hint`}>
            Rejections require a reason; approval reasons are recorded with the
            audit trail. Maximum 500 characters ({reason.length}/500).
          </span>
          {reasonError ? (
            <span
              className="field-error"
              id={`${prefix}-reason-error`}
              role="alert"
            >
              {reasonError}
            </span>
          ) : null}
        </div>
        <div className="decision-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => requestDecision("approved")}
            disabled={pending}
          >
            {pending ? "Recording decision…" : "Approve step"}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => requestDecision("rejected")}
            disabled={pending}
          >
            {pending ? "Recording decision…" : "Reject step"}
          </button>
        </div>
      </form>

      <dialog
        ref={dialogRef}
        className="confirm-dialog"
        aria-labelledby={`${prefix}-confirm-title`}
      >
        <h2 id={`${prefix}-confirm-title`} className="confirm-dialog-title">
          {dialogTitle}
        </h2>
        <div className="confirm-dialog-body">
          <p>
            <strong>{entityLabel}</strong>
          </p>
          {dialogDecision === "rejected" ? (
            <p>
              The document returns to draft and remaining pending approval steps
              in this batch are cancelled. Reason: {reason.trim()}
            </p>
          ) : (
            <p>
              The purchase order total differs from the quotation total. The
              exception reason recorded on the PO will be accepted with this
              approval.
            </p>
          )}
        </div>
        <div className="decision-actions confirm-dialog-actions">
          <button
            type="button"
            className="btn"
            onClick={() => dialogRef.current?.close()}
            disabled={pending}
          >
            Keep editing
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={pending}
            onClick={() => {
              dialogRef.current?.close();
              if (dialogDecision) submitDecision(dialogDecision);
            }}
          >
            {pending ? "Recording decision…" : dialogConfirm}
          </button>
        </div>
      </dialog>
    </>
  );
}

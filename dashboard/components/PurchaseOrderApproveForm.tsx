"use client";

import {
  startTransition,
  useActionState,
  useRef,
  useState,
} from "react";

import { approvePurchaseOrderAction } from "@/app/(app)/commercial/quotations/[id]/actions";
import {
  INITIAL_COMMERCIAL_ACTION_STATE,
  type CommercialActionState,
} from "@/lib/commercial-actions";
import { mismatchLabel } from "@/lib/commercial-register";
import { formatInrFromPaise } from "@/lib/format";

export function PurchaseOrderApproveForm({
  quotationId,
  poId,
  poValuePaise,
  quotationTotalPaise,
  mismatchPaise,
}: {
  quotationId: string;
  poId: string;
  poValuePaise: number;
  quotationTotalPaise: number;
  mismatchPaise: number;
}) {
  const [state, formAction, pending] = useActionState<
    CommercialActionState,
    FormData
  >(approvePurchaseOrderAction, INITIAL_COMMERCIAL_ACTION_STATE);
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [idempotencyKey] = useState(() => {
    try {
      return crypto.randomUUID();
    } catch {
      return `po-approve-${Date.now()}`;
    }
  });
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const hasMismatch = mismatchPaise !== 0;
  const reasonError = localError ?? state.fieldErrors.exception_reason ?? null;
  const generalError =
    localError ?? (Object.keys(state.fieldErrors).length > 0 ? null : state.error);

  function submit() {
    const data = new FormData();
    data.set("quotationId", quotationId);
    data.set("poId", poId);
    data.set("exceptionReason", reason.trim());
    data.set("idempotencyKey", idempotencyKey);
    startTransition(() => formAction(data));
  }

  function requestApprove() {
    if (hasMismatch && !reason.trim()) {
      setLocalError(
        "Add an exception reason for approving a PO that differs from the quotation total.",
      );
      reasonRef.current?.focus();
      return;
    }
    if (reason.trim().length > 500) {
      setLocalError("Keep the exception reason under 500 characters.");
      return;
    }
    setLocalError(null);
    if (hasMismatch) {
      setConfirmOpen(true);
      dialogRef.current?.showModal();
      return;
    }
    submit();
  }

  return (
    <>
      <div className="po-approve-box">
        <p className="field-hint">
          PO value {formatInrFromPaise(poValuePaise)} vs quotation total{" "}
          {formatInrFromPaise(quotationTotalPaise)}:{" "}
          <strong
            className={hasMismatch ? "commercial-mismatch-flag" : undefined}
          >
            {mismatchLabel(mismatchPaise)}
          </strong>
          .
        </p>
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
          <label htmlFor={`po-approve-${poId}-reason`}>
            Exception reason {hasMismatch ? "(required for this mismatch)" : "(optional)"}
          </label>
          <textarea
            ref={reasonRef}
            id={`po-approve-${poId}-reason`}
            name="exceptionReason"
            rows={2}
            maxLength={500}
            value={reason}
            disabled={pending}
            aria-required={hasMismatch}
            aria-invalid={Boolean(reasonError)}
            aria-describedby={
              reasonError ? `po-approve-${poId}-error` : undefined
            }
            onChange={(event) => {
              setReason(event.target.value);
              setLocalError(null);
            }}
            placeholder={
              hasMismatch
                ? "Explain why the PO differs from the quotation."
                : "Optional note for the audit trail."
            }
          />
          {reasonError ? (
            <span
              className="field-error"
              id={`po-approve-${poId}-error`}
              role="alert"
            >
              {reasonError}
            </span>
          ) : null}
        </div>
        <div className="decision-actions">
          <button
            className="btn btn-primary"
            type="button"
            onClick={requestApprove}
            disabled={pending}
          >
            {pending
              ? "Approving PO…"
              : hasMismatch
                ? "Approve PO with exception…"
                : "Approve purchase order"}
          </button>
        </div>
        <p className="field-hint">
          Approving may start the configured PO approval chain (status becomes
          pending approval) or approve immediately when no rule applies.
        </p>
      </div>

      <dialog
        ref={dialogRef}
        className="confirm-dialog"
        aria-labelledby={`po-approve-${poId}-dialog-title`}
      >
        <h2
          id={`po-approve-${poId}-dialog-title`}
          className="confirm-dialog-title"
        >
          Approve PO with a mismatch exception?
        </h2>
        <div className="confirm-dialog-body">
          <p>
            <strong>PO value</strong> {formatInrFromPaise(poValuePaise)} ·{" "}
            <strong>Quotation</strong>{" "}
            {formatInrFromPaise(quotationTotalPaise)} ·{" "}
            {mismatchLabel(mismatchPaise)}.
          </p>
          <p>Exception reason: {reason.trim()}</p>
        </div>
        <div className="decision-actions confirm-dialog-actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setConfirmOpen(false);
              dialogRef.current?.close();
            }}
            disabled={pending}
          >
            Keep editing
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={pending}
            onClick={() => {
              setConfirmOpen(false);
              dialogRef.current?.close();
              submit();
            }}
          >
            {pending ? "Approving PO…" : "Confirm approval with exception"}
          </button>
        </div>
      </dialog>
      {confirmOpen ? (
        <span className="sr-only" role="status">
          Confirmation required before approving the mismatched PO.
        </span>
      ) : null}
    </>
  );
}

"use client";

import {
  startTransition,
  useActionState,
  useRef,
  useState,
} from "react";

import {
  acceptQuotationAction,
  amendQuotationAction,
  generateQuotationPdfAction,
  issueQuotationAction,
  rejectQuotationAction,
  sendQuotationAction,
} from "@/app/(app)/commercial/quotations/[id]/actions";
import {
  INITIAL_COMMERCIAL_ACTION_STATE,
  type CommercialActionState,
} from "@/lib/commercial-actions";

function ActionError({ state }: { state: CommercialActionState }) {
  if (!state.error) return null;
  return (
    <div className="banner banner-error" role="alert">
      <span>{state.error}</span>
      {state.requestId ? (
        <span className="field-hint queue-error-ref">
          Reference: <code>{state.requestId}</code>
        </span>
      ) : null}
    </div>
  );
}

export function QuotationLifecycleActions({
  quotationId,
  status,
  pdfStatus,
  pdfErrorCode = null,
  canManage,
  isSuperseded = false,
}: {
  quotationId: string;
  status: string;
  pdfStatus: string;
  pdfErrorCode?: string | null;
  canManage: boolean;
  isSuperseded?: boolean;
}) {
  const [idempotencyKey] = useState(() => {
    try {
      return crypto.randomUUID();
    } catch {
      return `quote-${Date.now()}`;
    }
  });
  const [issueState, issueFormAction, issuePending] = useActionState<
    CommercialActionState,
    FormData
  >(issueQuotationAction, INITIAL_COMMERCIAL_ACTION_STATE);
  const [acceptState, acceptFormAction, acceptPending] = useActionState<
    CommercialActionState,
    FormData
  >(acceptQuotationAction, INITIAL_COMMERCIAL_ACTION_STATE);
  const [rejectState, rejectFormAction, rejectPending] = useActionState<
    CommercialActionState,
    FormData
  >(rejectQuotationAction, INITIAL_COMMERCIAL_ACTION_STATE);
  const [amendState, amendFormAction, amendPending] = useActionState<
    CommercialActionState,
    FormData
  >(amendQuotationAction, INITIAL_COMMERCIAL_ACTION_STATE);
  const [pdfState, pdfFormAction, pdfPending] = useActionState<
    CommercialActionState,
    FormData
  >(generateQuotationPdfAction, INITIAL_COMMERCIAL_ACTION_STATE);
  const [sendState, sendFormAction, sendPending] = useActionState<
    CommercialActionState,
    FormData
  >(sendQuotationAction, INITIAL_COMMERCIAL_ACTION_STATE);
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);

  if (!canManage) return null;

  const busy =
    issuePending ||
    acceptPending ||
    rejectPending ||
    amendPending ||
    pdfPending ||
    sendPending;
  const canPdf = status === "issued" || status === "accepted";
  const canSend = canPdf;
  const pdfReady = pdfStatus === "ready";

  function submitReject() {
    const trimmed = reason.trim();
    if (!trimmed) {
      setLocalError("Add the customer's rejection reason.");
      reasonRef.current?.focus();
      return;
    }
    setLocalError(null);
    const data = new FormData();
    data.set("quotationId", quotationId);
    data.set("idempotencyKey", idempotencyKey);
    data.set("reason", trimmed);
    startTransition(() => rejectFormAction(data));
  }

  return (
    <div className="quotation-actions">
      {status === "pending_approval" ? (
        <p className="field-hint">
          This quotation is awaiting approval steps. Decide them in the{" "}
          Approval inbox; it is issued automatically when all steps approve.
        </p>
      ) : null}
      {status === "rejected" ? (
        <p className="field-hint">
          This quotation was rejected by the customer. No further lifecycle
          actions are available.
        </p>
      ) : null}
      {isSuperseded ? (
        <p className="callout callout-warn" role="note">
          This version was superseded by a newer version. It is retained for
          history; amend the latest version instead.
        </p>
      ) : null}

      {(status === "draft" || status === "issued" || status === "expired") ? (
        <div className="quotation-action-row">
          {status === "draft" ? (
            <form action={issueFormAction}>
              <input type="hidden" name="quotationId" value={quotationId} />
              <input
                type="hidden"
                name="idempotencyKey"
                value={idempotencyKey}
              />
              <button className="btn btn-primary" type="submit" disabled={busy}>
                {issuePending ? "Issuing…" : "Issue quotation"}
              </button>
            </form>
          ) : null}
          {status === "issued" ? (
            <form action={acceptFormAction}>
              <input type="hidden" name="quotationId" value={quotationId} />
              <input
                type="hidden"
                name="idempotencyKey"
                value={idempotencyKey}
              />
              <button className="btn btn-primary" type="submit" disabled={busy}>
                {acceptPending ? "Recording…" : "Record customer acceptance"}
              </button>
            </form>
          ) : null}
          {!isSuperseded && (status === "issued" || status === "expired") ? (
            <form action={amendFormAction}>
              <input type="hidden" name="quotationId" value={quotationId} />
              <input
                type="hidden"
                name="idempotencyKey"
                value={idempotencyKey}
              />
              <button className="btn" type="submit" disabled={busy}>
                {amendPending ? "Amending…" : "Amend to new version"}
              </button>
            </form>
          ) : null}
        </div>
      ) : null}
      <ActionError state={issueState} />
      <ActionError state={acceptState} />
      <ActionError state={amendState} />

      {status === "issued" ? (
        <div className="quotation-reject-box">
          <div className="field">
            <label htmlFor="quotation-reject-reason">
              Customer rejection reason (required)
            </label>
            <textarea
              ref={reasonRef}
              id="quotation-reject-reason"
              name="reason"
              rows={2}
              maxLength={500}
              value={reason}
              disabled={busy}
              aria-invalid={Boolean(localError || rejectState.fieldErrors.reason)}
              aria-describedby={
                localError || rejectState.fieldErrors.reason
                  ? "quotation-reject-error"
                  : undefined
              }
              onChange={(event) => {
                setReason(event.target.value);
                setLocalError(null);
              }}
              placeholder="Why did the customer decline this quotation?"
            />
          </div>
          {localError || rejectState.fieldErrors.reason ? (
            <p className="field-error" id="quotation-reject-error" role="alert">
              {localError ?? rejectState.fieldErrors.reason}
            </p>
          ) : null}
          <ActionError state={rejectState} />
          <button
            className="btn"
            type="button"
            onClick={submitReject}
            disabled={busy}
          >
            {rejectPending ? "Saving rejection…" : "Reject quotation"}
          </button>
        </div>
      ) : null}

      {canPdf ? (
        <div className="quotation-pdf-actions">
          <div className="quotation-action-row">
            <form action={pdfFormAction}>
              <input type="hidden" name="quotationId" value={quotationId} />
              <input
                type="hidden"
                name="idempotencyKey"
                value={idempotencyKey}
              />
              <input
                type="hidden"
                name="force"
                value={pdfReady ? "true" : "false"}
              />
              <button
                className={pdfReady ? "btn" : "btn btn-primary"}
                type="submit"
                disabled={busy}
              >
                {pdfPending
                  ? "Generating PDF…"
                  : pdfReady
                    ? "Regenerate PDF"
                    : pdfStatus === "failed" || pdfErrorCode || pdfStatus === "pending"
                      ? "Retry PDF"
                      : "Generate PDF"}
              </button>
            </form>
            {canSend ? (
              <form action={sendFormAction}>
                <input type="hidden" name="quotationId" value={quotationId} />
                <input
                  type="hidden"
                  name="idempotencyKey"
                  value={idempotencyKey}
                />
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={busy || !pdfReady}
                  title={
                    pdfReady
                      ? undefined
                      : "Generate the quotation PDF before sending."
                  }
                >
                  {sendPending ? "Creating link…" : "Send signed link"}
                </button>
              </form>
            ) : null}
          </div>
          {!pdfReady && canSend ? (
            <p className="field-hint">
              The PDF must be ready before a signed link can be sent.
            </p>
          ) : null}
          {pdfErrorCode ? (
            <p className="field-error">
              Last PDF error code: {pdfErrorCode}
            </p>
          ) : null}
          <ActionError state={pdfState} />
          <ActionError state={sendState} />
        </div>
      ) : null}
    </div>
  );
}

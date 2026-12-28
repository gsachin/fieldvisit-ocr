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
  sendForAcceptanceAction,
  sendQuotationAction,
  verifyStockAction,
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
  canVerifyStock = false,
  isSuperseded = false,
}: {
  quotationId: string;
  status: string;
  pdfStatus: string;
  pdfErrorCode?: string | null;
  canManage: boolean;
  canVerifyStock?: boolean;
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
  const [verifyState, verifyFormAction, verifyPending] = useActionState<
    CommercialActionState,
    FormData
  >(verifyStockAction, INITIAL_COMMERCIAL_ACTION_STATE);
  const [sendAcceptanceState, sendAcceptanceFormAction, sendAcceptancePending] =
    useActionState<CommercialActionState, FormData>(
      sendForAcceptanceAction,
      INITIAL_COMMERCIAL_ACTION_STATE,
    );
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
  const [verifyReason, setVerifyReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [localVerifyError, setLocalVerifyError] = useState<string | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const verifyReasonRef = useRef<HTMLTextAreaElement>(null);

  if (!canManage) return null;

  const busy =
    issuePending ||
    verifyPending ||
    sendAcceptancePending ||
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

  function submitVerifyReturn() {
    const trimmed = verifyReason.trim();
    if (!trimmed) {
      setLocalVerifyError("Add a reason for returning the quotation.");
      verifyReasonRef.current?.focus();
      return;
    }
    setLocalVerifyError(null);
    const data = new FormData();
    data.set("quotationId", quotationId);
    data.set("idempotencyKey", idempotencyKey);
    data.set("decision", "return");
    data.set("reason", trimmed);
    startTransition(() => verifyFormAction(data));
  }

  return (
    <div className="quotation-actions">
      {status === "draft" ? (
        <p className="field-hint">
          Submit for approval sends this draft to Accounts for commercial
          approval. No quotation number is assigned until the quotation is
          issued to the customer after stock verification.
        </p>
      ) : null}
      {status === "pending_approval" ? (
        <p className="field-hint">
          This quotation is awaiting Accounts approval. Accounts decides it in
          the{" "}
          <a className="inline-link" href="/commercial/approvals">
            Approval inbox
          </a>
          ; after approval it moves to inventory stock verification before it
          can be issued to the customer.
        </p>
      ) : null}
      {status === "commercial_approved" ? (
        <p className="field-hint">
          Accounts approved this quotation. An inventory user must verify stock
          availability before the quotation can be issued to the customer.
        </p>
      ) : null}
      {status === "inventory_verified" ? (
        <p className="field-hint">
          Stock verification passed. Issuing to the customer allocates the
          quotation number, locks the PDF and emits the issued event.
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

      {status === "draft" ? (
        <div className="quotation-action-row">
          <form action={issueFormAction}>
            <input type="hidden" name="quotationId" value={quotationId} />
            <input
              type="hidden"
              name="idempotencyKey"
              value={idempotencyKey}
            />
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {issuePending ? "Submitting…" : "Submit for approval"}
            </button>
          </form>
        </div>
      ) : null}

      {status === "commercial_approved" && canVerifyStock ? (
        <div className="quotation-verify-box">
          <p className="field-hint">
            Point-in-time stock check only — verification never reserves,
            holds or deducts stock.
          </p>
          <div className="quotation-action-row">
            <form action={verifyFormAction}>
              <input type="hidden" name="quotationId" value={quotationId} />
              <input
                type="hidden"
                name="idempotencyKey"
                value={idempotencyKey}
              />
              <input type="hidden" name="decision" value="approve" />
              <button
                className="btn btn-primary"
                type="submit"
                disabled={busy}
              >
                {verifyPending ? "Verifying…" : "Approve stock verification"}
              </button>
            </form>
          </div>
          <div className="field">
            <label htmlFor="quotation-verify-return-reason">
              Return reason (required to return)
            </label>
            <textarea
              ref={verifyReasonRef}
              id="quotation-verify-return-reason"
              name="verifyReason"
              rows={2}
              maxLength={500}
              value={verifyReason}
              disabled={busy}
              aria-invalid={Boolean(
                localVerifyError || verifyState.fieldErrors.reason,
              )}
              aria-describedby={
                localVerifyError || verifyState.fieldErrors.reason
                  ? "quotation-verify-error"
                  : undefined
              }
              onChange={(event) => {
                setVerifyReason(event.target.value);
                setLocalVerifyError(null);
              }}
              placeholder="Why is the quotation returned to draft?"
            />
          </div>
          {localVerifyError || verifyState.fieldErrors.reason ? (
            <p className="field-error" id="quotation-verify-error" role="alert">
              {localVerifyError ?? verifyState.fieldErrors.reason}
            </p>
          ) : null}
          <button
            className="btn"
            type="button"
            onClick={submitVerifyReturn}
            disabled={busy}
          >
            {verifyPending ? "Returning…" : "Return with reason"}
          </button>
          <ActionError state={verifyState} />
        </div>
      ) : null}

      {status === "inventory_verified" ? (
        <div className="quotation-action-row">
          <form action={sendAcceptanceFormAction}>
            <input type="hidden" name="quotationId" value={quotationId} />
            <input
              type="hidden"
              name="idempotencyKey"
              value={idempotencyKey}
            />
            <button className="btn btn-primary" type="submit" disabled={busy}>
              {sendAcceptancePending ? "Issuing…" : "Issue to customer"}
            </button>
          </form>
        </div>
      ) : null}
      <ActionError state={sendAcceptanceState} />

      {(status === "issued" || status === "expired") && !isSuperseded ? (
        <div className="quotation-action-row">
          {status === "issued" ? (
            <form action={acceptFormAction}>
              <input type="hidden" name="quotationId" value={quotationId} />
              <input
                type="hidden"
                name="idempotencyKey"
                value={idempotencyKey}
              />
              <button className="btn btn-primary" type="submit" disabled={busy}>
                {acceptPending
                  ? "Recording…"
                  : "Field visitor recorded customer acceptance"}
              </button>
            </form>
          ) : null}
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

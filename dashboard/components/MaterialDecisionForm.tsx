"use client";

import { useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { useFormStatus } from "react-dom";

import { decideMaterialAction } from "@/app/(app)/inventory/[id]/actions";
import {
  APPROVE_NOTE_MAX,
  INITIAL_DECISION_ACTION_STATE,
  OVERRIDE_HELPER,
  OVERRIDE_REASON_MAX,
  REJECT_REASON_MAX,
  REJECT_REASON_PRESETS,
  SELF_APPROVAL_MESSAGE,
  validateApprovalNote,
  validateOverrideReason,
  validateRejectReason,
} from "@/lib/material-decision";

export interface DecisionStockContext {
  materialLabel: string;
  locationCode: string;
  onHand: number;
  signedQuantity: number;
  projected: number;
  unit: string;
}

function SubmitButton({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name="decision"
      value={value}
      className={className}
      disabled={pending}
    >
      {pending ? "Saving…" : label}
    </button>
  );
}

function ConfirmOverrideButton({ onConfirm }: { onConfirm: () => void }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name="decision"
      value="approve"
      className="btn btn-danger-solid"
      disabled={pending}
      onClick={onConfirm}
    >
      {pending ? "Saving…" : "Confirm override approval"}
    </button>
  );
}

function ConfirmRejectButton({ onConfirm }: { onConfirm: () => void }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name="decision"
      value="reject"
      className="btn btn-danger-solid"
      disabled={pending}
      onClick={onConfirm}
    >
      {pending ? "Saving…" : "Confirm reject"}
    </button>
  );
}

function overriddenStockSummary(stockContext: DecisionStockContext | null) {
  if (!stockContext) {
    return "This approval will take stock below zero and will be recorded as an audited exception.";
  }
  const signedPrefix = stockContext.signedQuantity > 0 ? "+" : "";
  return `${stockContext.materialLabel} at ${stockContext.locationCode}: on hand ${stockContext.onHand} ${stockContext.unit}, movement ${signedPrefix}${stockContext.signedQuantity} ${stockContext.unit}, projected after approval ${stockContext.projected} ${stockContext.unit}.`;
}

export function MaterialDecisionForm({
  transactionId,
  isSubmitter,
  serverRejectError = null,
  projectedNegative = false,
  canOverride = false,
  expectedProjected = null,
  stockContext = null,
  materialLabel = "This material",
  movementSummary = "",
  ticketCode = null,
  locationSummary = null,
}: {
  transactionId: string;
  isSubmitter: boolean;
  serverRejectError?: string | null;
  projectedNegative?: boolean;
  canOverride?: boolean;
  expectedProjected?: number | null;
  stockContext?: DecisionStockContext | null;
  materialLabel?: string;
  movementSummary?: string;
  ticketCode?: string | null;
  locationSummary?: string | null;
}) {
  const [state, formAction] = useActionState(
    decideMaterialAction,
    INITIAL_DECISION_ACTION_STATE,
  );
  const [approvalNote, setApprovalNote] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [overrideChecked, setOverrideChecked] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(
    serverRejectError,
  );
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const rejectDialogRef = useRef<HTMLDialogElement>(null);
  const overrideConfirmedRef = useRef(false);
  const rejectConfirmedRef = useRef(false);

  const overrideAvailable = projectedNegative && canOverride && !isSubmitter;

  useEffect(() => {
    if (serverRejectError) {
      setReasonError(serverRejectError);
      document.getElementById("movement-reject-reason")?.focus();
    }
  }, [serverRejectError]);

  useEffect(() => {
    if (state.status !== "error" || !state.message) return;
    if (state.field === "approval_note") {
      setNoteError(state.message);
      document.getElementById("movement-approval-note")?.focus();
    } else if (state.field === "reject_reason") {
      setReasonError(state.message);
      document.getElementById("movement-reject-reason")?.focus();
    } else if (state.field === "override_reason") {
      setOverrideChecked(true);
      setOverrideError(state.message);
      document.getElementById("movement-override-reason")?.focus();
    }
  }, [state]);

  const formError =
    state.status === "error" && state.field === "form" ? state.message : null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const native = event.nativeEvent as SubmitEvent;
    const submitter = native.submitter as HTMLButtonElement | null;
    const decision = submitter?.value === "reject" ? "reject" : "approve";

    if (decision === "reject") {
      const validation = validateRejectReason(rejectReason);
      if (!validation.ok) {
        event.preventDefault();
        setReasonError(validation.error);
        document.getElementById("movement-reject-reason")?.focus();
        return;
      }
      setReasonError(null);
      if (!rejectConfirmedRef.current) {
        event.preventDefault();
        rejectDialogRef.current?.showModal();
        return;
      }
      rejectConfirmedRef.current = false;
      rejectDialogRef.current?.close();
      return;
    }

    const validation = validateApprovalNote(approvalNote);
    if (!validation.ok) {
      event.preventDefault();
      setNoteError(validation.error);
      document.getElementById("movement-approval-note")?.focus();
      return;
    }
    setNoteError(null);

    if (overrideAvailable && overrideChecked) {
      const overrideValidation = validateOverrideReason(overrideReason);
      if (!overrideValidation.ok) {
        event.preventDefault();
        setOverrideError(overrideValidation.error);
        document.getElementById("movement-override-reason")?.focus();
        return;
      }
      setOverrideError(null);
      if (!overrideConfirmedRef.current) {
        event.preventDefault();
        dialogRef.current?.showModal();
        return;
      }
      overrideConfirmedRef.current = false;
      dialogRef.current?.close();
    }
  }

  return (
    <>
      <form
        action={formAction}
        className="decision-form"
        onSubmit={handleSubmit}
      >
        <input type="hidden" name="transactionId" value={transactionId} />
        {expectedProjected !== null && expectedProjected !== undefined ? (
          <input
            type="hidden"
            name="expected_projected"
            value={expectedProjected}
          />
        ) : null}

        {formError ? (
          <div className="banner banner-error" role="alert">
            {formError}
          </div>
        ) : null}

        {isSubmitter ? (
          <div className="callout callout-warn" role="status">
            <strong>Second-person approval required</strong>
            <p>{SELF_APPROVAL_MESSAGE}</p>
          </div>
        ) : (
          <div className={`field ${noteError ? "invalid" : ""}`}>
            <label htmlFor="movement-approval-note">
              Approval note <span className="opt">(optional)</span>
            </label>
            <textarea
              id="movement-approval-note"
              name="approval_note"
              rows={3}
              maxLength={APPROVE_NOTE_MAX}
              placeholder="What did you check against the stock figures?"
              value={approvalNote}
              onChange={(event) => {
                setApprovalNote(event.target.value);
                setNoteError(null);
              }}
              aria-invalid={Boolean(noteError)}
              aria-describedby={
                noteError
                  ? "movement-approval-note-error"
                  : "movement-approval-note-hint"
              }
            />
            {noteError ? (
              <span
                className="field-error"
                id="movement-approval-note-error"
                role="alert"
              >
                {noteError}
              </span>
            ) : (
              <span className="field-hint" id="movement-approval-note-hint">
                Optional, up to {APPROVE_NOTE_MAX.toLocaleString("en-IN")}{" "}
                characters. Recorded on the audit trail.
              </span>
            )}
          </div>
        )}

        {overrideAvailable ? (
          <fieldset className="field-group override-section">
            <legend>Override negative stock</legend>
            <div className="callout callout-warn" role="status">
              <strong>Approval would take stock below zero</strong>
              <p>{overriddenStockSummary(stockContext)}</p>
            </div>
            <div className="field-check">
              <input
                id="movement-allow-negative"
                type="checkbox"
                name="allow_negative"
                value="on"
                checked={overrideChecked}
                onChange={(event) => {
                  setOverrideChecked(event.target.checked);
                  if (!event.target.checked) setOverrideError(null);
                }}
              />
              <label htmlFor="movement-allow-negative">
                I approve taking stock below zero
              </label>
            </div>
            <p className="field-hint">{OVERRIDE_HELPER}</p>
            {overrideChecked ? (
              <>
                <div className={`field ${overrideError ? "invalid" : ""}`}>
                  <label htmlFor="movement-override-reason">
                    Override reason (required, 10–500 characters)
                  </label>
                  <textarea
                    id="movement-override-reason"
                    name="override_reason"
                    rows={3}
                    maxLength={OVERRIDE_REASON_MAX}
                    placeholder="Explain why the stock exception is being approved."
                    value={overrideReason}
                    onChange={(event) => {
                      setOverrideReason(event.target.value);
                      setOverrideError(null);
                    }}
                    aria-invalid={Boolean(overrideError)}
                    aria-describedby={
                      overrideError
                        ? "movement-override-reason-error"
                        : "movement-override-reason-hint"
                    }
                  />
                  {overrideError ? (
                    <span
                      className="field-error"
                      id="movement-override-reason-error"
                      role="alert"
                    >
                      {overrideError}
                    </span>
                  ) : (
                    <span
                      className="field-hint"
                      id="movement-override-reason-hint"
                    >
                      Required for a negative-stock override; 10–500
                      characters. {overrideReason.trim().length}/
                      {OVERRIDE_REASON_MAX}
                    </span>
                  )}
                </div>
                <div className="callout" role="status">
                  <strong>Confirmation summary</strong>
                  <p>{overriddenStockSummary(stockContext)}</p>
                  <p>
                    Override reason:{" "}
                    {overrideReason.trim() || "Required (10–500 characters)"}
                  </p>
                  <p>
                    Clicking Approve movement opens a final confirmation
                    dialog. The exception is recorded in the movement audit
                    trail and history, and other inventory/system admins are
                    notified.
                  </p>
                </div>
              </>
            ) : null}
          </fieldset>
        ) : null}

        <div className={`field ${reasonError ? "invalid" : ""}`}>
          <label htmlFor="movement-reject-reason">
            {isSubmitter
              ? "Reason for withdrawing (required, 10–500 characters)"
              : "Reason for rejection (required if rejecting, 10–500 characters)"}
          </label>
          <div className="chip-row">
            {REJECT_REASON_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`chip ${rejectReason === preset ? "chip-active" : ""}`}
                aria-pressed={rejectReason === preset}
                onClick={() => {
                  setRejectReason(preset);
                  setReasonError(null);
                }}
              >
                {preset}
              </button>
            ))}
          </div>
          <textarea
            id="movement-reject-reason"
            name="reject_reason"
            rows={3}
            maxLength={REJECT_REASON_MAX}
            placeholder="Explain why this movement is rejected."
            value={rejectReason}
            onChange={(event) => {
              setRejectReason(event.target.value);
              setReasonError(null);
            }}
            aria-invalid={Boolean(reasonError)}
            aria-describedby={
              reasonError
                ? "movement-reject-reason-error"
                : "movement-reject-reason-hint"
            }
          />
          {reasonError ? (
            <span
              className="field-error"
              id="movement-reject-reason-error"
              role="alert"
            >
              {reasonError}
            </span>
          ) : (
            <span className="field-hint" id="movement-reject-reason-hint">
              Required to reject or withdraw this proposal; 10–500 characters.{" "}
              {rejectReason.trim().length}/{REJECT_REASON_MAX}
            </span>
          )}
        </div>

        <div className="decision-actions">
          {isSubmitter ? (
            <SubmitButton
              value="reject"
              label="Withdraw movement"
              className="btn btn-danger"
            />
          ) : (
            <>
              <SubmitButton
                value="approve"
                label="Approve movement"
                className="btn btn-primary"
              />
              <SubmitButton
                value="reject"
                label="Reject movement"
                className="btn btn-danger"
              />
            </>
          )}
        </div>

        <dialog
          ref={rejectDialogRef}
          className="confirm-dialog"
          aria-labelledby="reject-confirm-title"
          onClose={() => {
            rejectConfirmedRef.current = false;
          }}
        >
          <h2 id="reject-confirm-title" className="confirm-dialog-title">
            {isSubmitter
              ? "Withdraw this material movement?"
              : "Reject this material movement?"}
          </h2>
          <div className="confirm-dialog-body">
            <p>
              {isSubmitter
                ? "Withdrawing removes this proposal from the pending queue and "
                : "Rejecting removes this proposal from the pending queue and "}
              <strong>does not change stock</strong>.
            </p>
            <dl className="kv one-col kv-small">
              <div>
                <dt>Material</dt>
                <dd>{materialLabel}</dd>
              </div>
              <div>
                <dt>Movement</dt>
                <dd>
                  {movementSummary || "Material movement"}
                  {ticketCode ? ` · ${ticketCode}` : ""}
                </dd>
              </div>
              {locationSummary ? (
                <div>
                  <dt>Location</dt>
                  <dd>{locationSummary}</dd>
                </div>
              ) : null}
              <div>
                <dt>
                  {isSubmitter ? "Reason for withdrawing" : "Reason for rejection"}
                </dt>
                <dd>
                  {rejectReason.trim() || "Add a reason before confirming."}
                </dd>
              </div>
            </dl>
            <p className="field-hint">
              The submitter sees this reason on the ticket and can correct the
              entry.
            </p>
          </div>
          <div className="decision-actions confirm-dialog-actions">
            <button
              type="button"
              className="btn"
              onClick={() => rejectDialogRef.current?.close()}
            >
              Cancel
            </button>
            <ConfirmRejectButton
              onConfirm={() => {
                rejectConfirmedRef.current = true;
              }}
            />
          </div>
        </dialog>

        {overrideAvailable ? (
          <dialog
            ref={dialogRef}
            className="confirm-dialog"
            aria-labelledby="override-confirm-title"
          >
            <h2 id="override-confirm-title" className="confirm-dialog-title">
              Confirm negative-stock override
            </h2>
            <div className="confirm-dialog-body">
              <p>{overriddenStockSummary(stockContext)}</p>
              <ul>
                <li>
                  Override reason:{" "}
                  {overrideReason.trim() || "Required (10–500 characters)"}
                </li>
                <li>{OVERRIDE_HELPER}</li>
              </ul>
              <p>
                This approval will be recorded as an audited negative-stock
                exception.
              </p>
            </div>
            <div className="decision-actions confirm-dialog-actions">
              <button
                type="button"
                className="btn"
                onClick={() => dialogRef.current?.close()}
              >
                Cancel
              </button>
              <ConfirmOverrideButton
                onConfirm={() => {
                  overrideConfirmedRef.current = true;
                }}
              />
            </div>
          </dialog>
        ) : null}
      </form>
    </>
  );
}

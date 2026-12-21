"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFormStatus } from "react-dom";

import { decideMaterialAction } from "@/app/(app)/inventory/[id]/actions";
import {
  APPROVE_NOTE_MAX,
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
      className="btn btn-danger"
      disabled={pending}
      onClick={onConfirm}
    >
      {pending ? "Saving…" : "Confirm override approval"}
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
}: {
  transactionId: string;
  isSubmitter: boolean;
  serverRejectError?: string | null;
  projectedNegative?: boolean;
  canOverride?: boolean;
  expectedProjected?: number | null;
  stockContext?: DecisionStockContext | null;
}) {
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
  const overrideConfirmedRef = useRef(false);

  const overrideAvailable = projectedNegative && canOverride && !isSubmitter;

  useEffect(() => {
    if (serverRejectError) {
      setReasonError(serverRejectError);
      document.getElementById("movement-reject-reason")?.focus();
    }
  }, [serverRejectError]);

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
        // MW-07 / UX-08: confirmation summary dialog before an audited
        // negative-stock override is submitted.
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
        action={decideMaterialAction}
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

        {isSubmitter ? (
          <div className="callout callout-warn" role="status">
            <strong>Second-person approval required</strong>
            <p>{SELF_APPROVAL_MESSAGE}</p>
          </div>
        ) : (
          <div className="field">
            <label htmlFor="movement-approval-note">
              Approval note (optional)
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
                Optional, up to {APPROVE_NOTE_MAX} characters. Recorded on the
                audit trail.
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
                <div className="field">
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
                    dialog. The exception is audited and notified to
                    inventory/system admins.
                  </p>
                </div>
              </>
            ) : null}
          </fieldset>
        ) : null}

        <div className="field">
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

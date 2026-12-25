"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

import { decideAction } from "@/app/(app)/queue/[id]/actions";
import type { ReadinessDuplicate } from "@/domain/types";
import { INITIAL_DECISION_STATE } from "@/lib/queue";

type ConfirmDecision =
  | "approve"
  | "return"
  | "reject"
  | "link_duplicate"
  | "reject_duplicate";

const CONFIRM_COPY: Record<
  ConfirmDecision,
  { title: string; body: string; confirm: string; buttonClass: string }
> = {
  approve: {
    title: "Approve this request?",
    body: "Approving creates or updates the centre master record and records your reviewer note. This decision is final for this request.",
    confirm: "Confirm approval",
    buttonClass: "btn btn-primary",
  },
  return: {
    title: "Return for correction?",
    body: "The request is marked returned and the requester must submit a fresh request. Returned requests cannot be decided again.",
    confirm: "Confirm return",
    buttonClass: "btn",
  },
  reject: {
    title: "Reject this request?",
    body: "Rejection is final for this request; no centre is created or changed.",
    confirm: "Confirm rejection",
    buttonClass: "btn btn-danger",
  },
  link_duplicate: {
    title: "Link to this existing centre?",
    body: "No new centre is created. The request is resolved against the selected existing centre and the requester is notified.",
    confirm: "Confirm link",
    buttonClass: "btn btn-primary",
  },
  reject_duplicate: {
    title: "Reject as duplicate?",
    body: "No new centre is created. The request is rejected and recorded against the selected existing centre.",
    confirm: "Confirm duplicate rejection",
    buttonClass: "btn btn-danger",
  },
};

function TriggerButton({
  label,
  className,
  onClick,
  disabled = false,
}: {
  label: string;
  className: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="button"
      className={className}
      onClick={onClick}
      disabled={pending || disabled}
    >
      {label}
    </button>
  );
}

function ConfirmSubmitButton({
  decision,
  label,
  className,
}: {
  decision: ConfirmDecision;
  label: string;
  className: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name="decision"
      value={decision}
      className={className}
      disabled={pending}
    >
      {pending ? "Saving…" : label}
    </button>
  );
}

export function DecisionForm({
  requestId,
  centreId = null,
  returnTo,
  approveBlocked = false,
  blockers = [],
  duplicateCandidates = [],
  flaggedDuplicateId = null,
}: {
  requestId: string;
  centreId?: string | null;
  returnTo: string;
  approveBlocked?: boolean;
  blockers?: string[];
  duplicateCandidates?: ReadinessDuplicate[];
  flaggedDuplicateId?: string | null;
}) {
  const [state, formAction] = useActionState(
    decideAction,
    INITIAL_DECISION_STATE,
  );
  const [comment, setComment] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [duplicateCentreId, setDuplicateCentreId] = useState(
    flaggedDuplicateId ?? duplicateCandidates[0]?.centre_id ?? "",
  );
  const [pendingConfirm, setPendingConfirm] =
    useState<ConfirmDecision | null>(null);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const dialogRef = useRef<HTMLDialogElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  const hasDuplicateWarning =
    duplicateCandidates.length > 0 || Boolean(flaggedDuplicateId);
  const duplicateOptions: ReadinessDuplicate[] = [...duplicateCandidates];
  if (
    flaggedDuplicateId &&
    !duplicateOptions.some(
      (candidate) => candidate.centre_id === flaggedDuplicateId,
    )
  ) {
    duplicateOptions.push({
      centre_id: flaggedDuplicateId,
      centre_name: "Requester-flagged centre",
      centre_code: null,
      score: 0,
      reasons: ["Flagged by requester"],
    });
  }
  const selectedDuplicate = duplicateOptions.find(
    (candidate) => candidate.centre_id === duplicateCentreId,
  );
  const approveDisabled =
    approveBlocked || (hasDuplicateWarning && !acknowledged);
  const commentError = localError ?? state.fieldErrors.comment ?? null;
  const otherFieldErrors = Object.entries(state.fieldErrors).filter(
    ([field]) => field !== "comment",
  );
  const showCentreRecovery =
    Boolean(centreId) &&
    (state.code === "STALE_CHANGE_REQUEST" ||
      state.code === "CENTRE_CODE_EXISTS" ||
      Boolean(state.allowedActions?.includes("view_centre")));

  useEffect(() => {
    if (!pendingConfirm) return;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open && typeof dialog.showModal === "function") {
      dialog.showModal();
    }
  }, [pendingConfirm]);

  useEffect(() => {
    if (!state.error) return;
    const dialog = dialogRef.current;
    if (dialog?.open) dialog.close();
    setPendingConfirm(null);
    errorRef.current?.focus();
  }, [state.error]);

  function requestConfirm(decision: ConfirmDecision) {
    if (comment.length > 2000) {
      setLocalError("Reviewer note must be 2000 characters or fewer.");
      noteRef.current?.focus();
      return;
    }
    if (
      ["return", "reject", "reject_duplicate"].includes(decision) &&
      !comment.trim()
    ) {
      const message =
        decision === "return"
          ? "Add a note explaining what needs correction."
          : decision === "reject"
            ? "Add a note explaining why the request is rejected."
            : "Add a note explaining which existing centre this duplicates.";
      setLocalError(message);
      noteRef.current?.focus();
      return;
    }
    if (
      ["link_duplicate", "reject_duplicate"].includes(decision) &&
      !duplicateCentreId
    ) {
      setLocalError("Choose the existing centre this request duplicates.");
      return;
    }
    if (decision === "approve" && approveDisabled) {
      return;
    }
    setLocalError(null);
    setPendingConfirm(decision);
  }

  return (
    <form action={formAction} className="decision-form">
      <input type="hidden" name="requestId" value={requestId} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      <input type="hidden" name="duplicateCentreId" value={duplicateCentreId} />
      <input
        type="hidden"
        name="duplicateAcknowledged"
        value={acknowledged ? "true" : "false"}
      />

      {state.error ? (
        <div
          ref={errorRef}
          className="banner banner-error"
          role="alert"
          tabIndex={-1}
        >
          <span>{state.error}</span>
          {state.requestId ? (
            <span className="field-hint queue-error-ref">
              Reference: <code>{state.requestId}</code>
            </span>
          ) : null}
          {otherFieldErrors.length > 0 ? (
            <ul className="plain-list queue-field-errors">
              {otherFieldErrors.map(([field, message]) => (
                <li key={field}>
                  <strong>{field}</strong>: {message}
                </li>
              ))}
            </ul>
          ) : null}
          {showCentreRecovery ? (
            <span className="queue-error-recovery">
              <Link
                className="inline-link"
                href={`/centres/${centreId}`}
              >
                Open current centre record
              </Link>{" "}
              — return this request for correction so the requester can submit
              a fresh request.
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="field">
        <label htmlFor="comment">
          Reviewer note{" "}
          <span className="muted">
            (required for return, reject or reject as duplicate)
          </span>
        </label>
        <textarea
          ref={noteRef}
          id="comment"
          name="comment"
          rows={4}
          maxLength={2000}
          value={comment}
          onChange={(event) => {
            setComment(event.target.value);
            setLocalError(null);
          }}
          placeholder="What did you check against the evidence?"
          aria-invalid={Boolean(commentError)}
          aria-required={true}
          aria-describedby={
            commentError ? "comment-error comment-hint" : "comment-hint"
          }
        />
        {commentError ? (
          <span className="field-error" id="comment-error" role="alert">
            {commentError}
          </span>
        ) : null}
        <span className="field-hint" id="comment-hint">
          Required when returning, rejecting or rejecting as a duplicate;
          optional for approval. Maximum 2000 characters ({comment.length}
          /2000).
        </span>
      </div>

      {approveBlocked ? (
        <div className="banner banner-warn" role="alert">
          Approve is blocked until the readiness issues are resolved
          {blockers.length ? ` (${blockers.join(", ")})` : ""}. Use Return for
          correction so the requester can submit a fresh request.
        </div>
      ) : null}

      {hasDuplicateWarning ? (
        <div className="callout callout-warn">
          <strong>Possible duplicate centre</strong>
          <p>
            This proposal matches an existing centre. Link to the existing
            centre, reject the request as a duplicate, or explicitly confirm
            this is a new centre.
          </p>
          <div className="field">
            <label htmlFor="duplicate-centre">Existing centre</label>
            <select
              id="duplicate-centre"
              value={duplicateCentreId}
              onChange={(event) => {
                setDuplicateCentreId(event.target.value);
                setLocalError(null);
              }}
            >
              {duplicateOptions.length === 0 ? (
                <option value="">No centre selected</option>
              ) : null}
              {duplicateOptions.map((candidate) => (
                <option key={candidate.centre_id} value={candidate.centre_id}>
                  {candidate.centre_name}
                  {candidate.centre_code ? ` · ${candidate.centre_code}` : ""}
                  {candidate.score > 0
                    ? ` · ${Math.round(candidate.score * 100)}% match`
                    : ""}
                </option>
              ))}
            </select>
          </div>
          <label className="count-material-option">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
              disabled={approveBlocked}
            />{" "}
            I reviewed the possible duplicate and confirm this is a new centre.
          </label>
        </div>
      ) : null}

      <div className="callout" id="decision-consequences">
        <strong>What each decision does</strong>
        <ul>
          <li>
            <strong>Approve:</strong> creates or updates the approved centre
            record (version increments on update).
          </li>
          <li>
            <strong>Return for correction:</strong> requires a note; sends the
            request back so the requester can submit a fresh request.
          </li>
          <li>
            <strong>Reject:</strong> requires a note; closes the request with no
            centre change.
          </li>
          <li>
            <strong>Link / reject as duplicate:</strong> uses the selected
            existing centre and notifies the requester.
          </li>
        </ul>
      </div>

      <div className="decision-actions">
        <TriggerButton
          label="Approve"
          className="btn btn-primary"
          onClick={() => requestConfirm("approve")}
          disabled={approveDisabled}
        />
        <TriggerButton
          label="Return for correction"
          className="btn"
          onClick={() => requestConfirm("return")}
        />
        <TriggerButton
          label="Reject"
          className="btn btn-danger"
          onClick={() => requestConfirm("reject")}
        />
      </div>

      {hasDuplicateWarning ? (
        <div className="decision-actions duplicate-actions">
          <TriggerButton
            label="Link to this centre"
            className="btn"
            onClick={() => requestConfirm("link_duplicate")}
            disabled={!duplicateCentreId}
          />
          <TriggerButton
            label="Reject as duplicate"
            className="btn btn-danger"
            onClick={() => requestConfirm("reject_duplicate")}
            disabled={!duplicateCentreId}
          />
        </div>
      ) : null}

      <dialog
        ref={dialogRef}
        className="confirm-dialog"
        aria-labelledby="decision-confirm-title"
        onClose={() => setPendingConfirm(null)}
      >
        {pendingConfirm ? (
          <>
            <h2
              id="decision-confirm-title"
              className="confirm-dialog-title"
            >
              {CONFIRM_COPY[pendingConfirm].title}
            </h2>
            <div className="confirm-dialog-body">
              <p>{CONFIRM_COPY[pendingConfirm].body}</p>
              {comment.trim() ? (
                <p>
                  <strong>Reviewer note:</strong> {comment.trim()}
                </p>
              ) : null}
              {pendingConfirm === "link_duplicate" ||
              pendingConfirm === "reject_duplicate" ? (
                <p>
                  Existing centre:{" "}
                  <strong>
                    {selectedDuplicate?.centre_name ?? duplicateCentreId}
                  </strong>
                </p>
              ) : null}
            </div>
            <div className="decision-actions confirm-dialog-actions">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  dialogRef.current?.close();
                  setPendingConfirm(null);
                }}
              >
                Cancel
              </button>
              <ConfirmSubmitButton
                decision={pendingConfirm}
                label={CONFIRM_COPY[pendingConfirm].confirm}
                className={CONFIRM_COPY[pendingConfirm].buttonClass}
              />
            </div>
          </>
        ) : null}
      </dialog>
    </form>
  );
}

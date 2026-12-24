"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useFormStatus } from "react-dom";

import { cancelTransferAction } from "@/app/(app)/inventory/transfers/[id]/actions";
import { TransferResolutionLinks } from "@/components/TransferResolutionLinks";
import {
  INITIAL_TRANSFER_CANCEL_STATE,
  TRANSFER_CANCEL_REASON_MAX,
  cancelReasonValidation,
} from "@/lib/transfers";

function CancelSubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-danger" disabled={pending}>
      {pending ? "Cancelling…" : "Confirm cancellation"}
    </button>
  );
}

export function TransferCancelForm({ transferId }: { transferId: string }) {
  const [state, formAction] = useActionState(
    cancelTransferAction,
    INITIAL_TRANSFER_CANCEL_STATE,
  );
  const [reason, setReason] = useState("");
  const [clientError, setClientError] = useState<string | null>(null);
  const [serverDismissed, setServerDismissed] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const confirmedRef = useRef(false);
  const error = clientError ?? (serverDismissed ? null : state.error);
  const allowedActions = serverDismissed ? [] : state.allowedActions;

  useEffect(() => {
    setServerDismissed(false);
  }, [state]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const validation = cancelReasonValidation(reason);
    if (validation) {
      event.preventDefault();
      setClientError(validation);
      document.getElementById("transfer-cancel-reason")?.focus();
      return;
    }
    setClientError(null);
    setServerDismissed(true);
    if (!confirmedRef.current) {
      event.preventDefault();
      dialogRef.current?.showModal();
      return;
    }
    confirmedRef.current = false;
    dialogRef.current?.close();
  }

  return (
    <form action={formAction} onSubmit={handleSubmit}>
      <input type="hidden" name="transferId" value={transferId} />
      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}
      {allowedActions.length > 0 ? (
        <TransferResolutionLinks
          actions={allowedActions}
          context={{ transferId }}
        />
      ) : null}
      <div className="field">
        <label htmlFor="transfer-cancel-reason">
          Cancellation reason (required)
        </label>
        <textarea
          id="transfer-cancel-reason"
          name="reason"
          rows={2}
          maxLength={TRANSFER_CANCEL_REASON_MAX}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            setClientError(null);
            setServerDismissed(true);
          }}
          aria-invalid={Boolean(error)}
        />
        <span className="field-hint">
          Cancelling returns the in-transit stock (and serials) to the source
          location. This cannot be undone; dispatch a new transfer instead.
        </span>
      </div>
      <div className="decision-actions">
        <button type="submit" className="btn btn-danger">
          Cancel transfer
        </button>
      </div>
      <dialog
        ref={dialogRef}
        className="confirm-dialog"
        aria-labelledby="transfer-cancel-confirm-title"
      >
        <h2 id="transfer-cancel-confirm-title" className="confirm-dialog-title">
          Confirm transfer cancellation
        </h2>
        <div className="confirm-dialog-body">
          <p>
            Cancelling returns the in-transit stock and serials to the source
            location and marks the transfer cancelled.
          </p>
          <p>Reason: {reason.trim()}</p>
        </div>
        <div className="decision-actions confirm-dialog-actions">
          <button
            type="button"
            className="btn"
            onClick={() => dialogRef.current?.close()}
          >
            Keep transfer
          </button>
          <CancelSubmitButton />
        </div>
      </dialog>
    </form>
  );
}

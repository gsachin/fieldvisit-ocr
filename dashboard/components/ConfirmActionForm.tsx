"use client";

import { useId, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

function ConfirmSubmitButton({
  label,
  pendingLabel,
  className,
  disabled,
}: {
  label: string;
  pendingLabel: string;
  className: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className={className}
      disabled={disabled || pending}
    >
      {pending ? pendingLabel : label}
    </button>
  );
}

/**
 * MW-09 / UX-08: confirmation dialog wrapping a server action form. Uses the
 * native <dialog> element for modal focus behaviour (showModal focuses the
 * first control and the browser restores focus on close).
 */
export function ConfirmActionForm({
  action,
  hidden,
  triggerLabel,
  triggerClassName = "btn",
  title,
  confirmLabel,
  pendingLabel = "Saving…",
  confirmClassName = "btn btn-primary",
  submitDisabled = false,
  children,
}: {
  action: (formData: FormData) => void | Promise<void>;
  hidden: Record<string, string>;
  triggerLabel: string;
  triggerClassName?: string;
  title: string;
  confirmLabel: string;
  pendingLabel?: string;
  confirmClassName?: string;
  submitDisabled?: boolean;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <>
      <button
        type="button"
        className={triggerClassName}
        onClick={() => dialogRef.current?.showModal()}
      >
        {triggerLabel}
      </button>
      <dialog
        ref={dialogRef}
        className="confirm-dialog"
        aria-labelledby={titleId}
      >
        <form action={action}>
          {Object.entries(hidden).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <h2 id={titleId} className="confirm-dialog-title">
            {title}
          </h2>
          <div className="confirm-dialog-body">{children}</div>
          <div className="decision-actions confirm-dialog-actions">
            <button
              type="button"
              className="btn"
              onClick={() => dialogRef.current?.close()}
            >
              Cancel
            </button>
            <ConfirmSubmitButton
              label={confirmLabel}
              pendingLabel={pendingLabel}
              className={confirmClassName}
              disabled={submitDisabled}
            />
          </div>
        </form>
      </dialog>
    </>
  );
}

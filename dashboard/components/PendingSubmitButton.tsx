"use client";

import { useFormStatus } from "react-dom";

/**
 * MW-16: shared pending-disabled submit button for server-action forms
 * (notification read/dismiss/read-all actions). Uses useFormStatus so the
 * button is disabled and labelled while its own form is submitting.
 */
export function PendingSubmitButton({
  label,
  pendingLabel,
  className = "btn",
}: {
  label: string;
  pendingLabel?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? (pendingLabel ?? "Working…") : label}
    </button>
  );
}

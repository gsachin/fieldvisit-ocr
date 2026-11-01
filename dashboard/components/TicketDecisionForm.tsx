"use client";

import { useFormStatus } from "react-dom";

import { decideTicketAction } from "@/app/(app)/tickets/[id]/actions";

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

export function TicketDecisionForm({ ticketId }: { ticketId: string }) {
  return (
    <form action={decideTicketAction} className="decision-form">
      <input type="hidden" name="ticketId" value={ticketId} />
      <div className="field">
        <label htmlFor="comment">Manager note</label>
        <textarea
          id="comment"
          name="comment"
          rows={4}
          placeholder="What did you check before approving this visit?"
        />
        <span className="field-hint">
          A note is required when returning a ticket for correction.
        </span>
      </div>
      <div className="decision-actions">
        <SubmitButton
          value="approve"
          label="Approve visit"
          className="btn btn-primary"
        />
        <SubmitButton
          value="return"
          label="Return for correction"
          className="btn"
        />
        <SubmitButton value="reject" label="Reject" className="btn btn-danger" />
      </div>
    </form>
  );
}

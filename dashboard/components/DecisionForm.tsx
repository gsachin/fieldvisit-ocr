"use client";

import { useFormStatus } from "react-dom";

import { decideAction } from "@/app/(app)/queue/[id]/actions";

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

export function DecisionForm({ requestId }: { requestId: string }) {
  return (
    <form action={decideAction} className="decision-form">
      <input type="hidden" name="requestId" value={requestId} />
      <div className="field">
        <label htmlFor="comment">Reviewer note</label>
        <textarea
          id="comment"
          name="comment"
          rows={4}
          placeholder="What did you check against the evidence?"
        />
        <span className="field-hint">
          A note is required when returning a request for correction.
        </span>
      </div>
      <div className="decision-actions">
        <SubmitButton
          value="approve"
          label="Approve"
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

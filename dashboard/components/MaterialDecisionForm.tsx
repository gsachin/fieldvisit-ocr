"use client";

import { useFormStatus } from "react-dom";

import { decideMaterialAction } from "@/app/(app)/inventory/[id]/actions";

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

export function MaterialDecisionForm({
  transactionId,
}: {
  transactionId: string;
}) {
  return (
    <form action={decideMaterialAction} className="decision-form">
      <input type="hidden" name="transactionId" value={transactionId} />
      <div className="field">
        <label htmlFor="comment">Inventory note</label>
        <textarea
          id="comment"
          name="comment"
          rows={4}
          placeholder="What did you check against the slip?"
        />
      </div>
      <div className="decision-actions">
        <SubmitButton
          value="approve"
          label="Approve movement"
          className="btn btn-primary"
        />
        <SubmitButton value="reject" label="Reject" className="btn btn-danger" />
      </div>
    </form>
  );
}

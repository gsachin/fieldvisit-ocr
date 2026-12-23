"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";

import { reviewModelAction } from "@/app/(app)/equipment/review/actions";
import type { Model } from "@/domain/types";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Saving…" : "Record review"}
    </button>
  );
}

export function ModelReviewForm({
  equipmentId,
  models,
}: {
  equipmentId: string;
  models: Model[];
}) {
  const [decision, setDecision] = useState("link");
  return (
    <form action={reviewModelAction} className="decision-form">
      <input type="hidden" name="equipmentId" value={equipmentId} />
      <div className="field">
        <label htmlFor={`decision-${equipmentId}`}>Decision</label>
        <select
          id={`decision-${equipmentId}`}
          name="decision"
          value={decision}
          onChange={(event) => setDecision(event.target.value)}
        >
          <option value="link">Link to a catalogue model</option>
          <option value="approve_text">Approve the printed text</option>
          <option value="reject">Reject the printed text</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor={`model-${equipmentId}`}>Catalogue model</label>
        <select id={`model-${equipmentId}`} name="modelId" defaultValue="">
          <option value="">Choose a model…</option>
          {models.map((model) => (
            <option key={model.id} value={model.id}>
              {model.name} · {model.product_code}
            </option>
          ))}
        </select>
        <span className="field-hint">
          Required when linking; ignored for approve or reject.
        </span>
      </div>
      <div className="field">
        <label htmlFor={`note-${equipmentId}`}>
          Review note{decision === "reject" ? " (required)" : ""}
        </label>
        <input
          id={`note-${equipmentId}`}
          name="note"
          maxLength={500}
          required={decision === "reject"}
          placeholder={
            decision === "reject"
              ? "Required: why is the printed text rejected?"
              : "What did you check on the nameplate?"
          }
        />
      </div>
      <div className="decision-actions">
        <SubmitButton />
      </div>
    </form>
  );
}

"use client";

import { useActionState, useState } from "react";

import {
  INITIAL_IMPORT_ACTION_STATE,
  importConfirmSummary,
  type ImportActionState,
} from "@/lib/imports";

export function ImportConfirmForm({
  batchId,
  dataset,
  counts,
  action,
  retry = false,
}: {
  batchId: string;
  dataset: string;
  counts: { create: number; update: number; skip: number };
  action: (
    state: ImportActionState,
    formData: FormData,
  ) => Promise<ImportActionState>;
  retry?: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    action,
    INITIAL_IMPORT_ACTION_STATE,
  );
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  return (
    <form action={formAction}>
      <input type="hidden" name="batchId" value={batchId} />
      <input type="hidden" name="dataset" value={dataset} />
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {state.error ? (
        <div className="banner banner-error" role="alert">
          {state.error}
        </div>
      ) : null}
      <div className="callout callout-warn">
        <strong>{retry ? "Retry import" : "Confirm import"}</strong>
        <p>{importConfirmSummary(dataset, counts)}</p>
        <p className="field-hint">
          All rows are applied in one transaction. If any row fails, nothing is
          applied. There is no automatic undo; corrections use material edits or
          stock adjustments with audit.
        </p>
      </div>
      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {pending
            ? retry
              ? "Retrying…"
              : "Applying…"
            : retry
              ? "Retry import"
              : "Confirm import"}
        </button>
      </div>
    </form>
  );
}

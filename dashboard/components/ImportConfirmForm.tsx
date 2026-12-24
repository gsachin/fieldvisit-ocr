"use client";

import { useActionState, useState } from "react";

import {
  INITIAL_IMPORT_ACTION_STATE,
  formatOpeningLocationTotals,
  importConfirmSummary,
  type ImportActionState,
  type OpeningStockLocationTotal,
} from "@/lib/imports";

export function ImportConfirmForm({
  batchId,
  dataset,
  counts,
  openingTotals = [],
  action,
  retry = false,
}: {
  batchId: string;
  dataset: string;
  counts: { create: number; update: number; skip: number };
  openingTotals?: OpeningStockLocationTotal[];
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
        {dataset === "opening_stock" && openingTotals.length > 0 ? (
          <div className="import-opening-summary">
            <strong>Opening stock by location</strong>
            <ul className="plain-list">
              {openingTotals.map((total) => (
                <li key={total.locationCode}>
                  {total.locationCode}: {total.entries} entr
                  {total.entries === 1 ? "y" : "ies"}
                  {total.quantities.length > 0
                    ? ` · ${total.quantities
                        .map((entry) => `${entry.quantity} ${entry.unit}`)
                        .join(" + ")}`
                    : ""}
                </li>
              ))}
            </ul>
            <span className="field-hint">
              {formatOpeningLocationTotals(openingTotals)}
            </span>
          </div>
        ) : null}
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

"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";

import { proposeCorrectionAction } from "@/app/(app)/centres/[id]/actions";
import type { Centre } from "@/domain/types";
import {
  CORRECTION_ADDRESS_FIELDS,
  CORRECTION_CENTRE_FIELDS,
  INITIAL_CORRECTION_STATE,
  buildCentreCorrectionDiff,
  centreToCorrectionValues,
  validateCorrectionInput,
  type CorrectionFieldKey,
  type CorrectionValues,
} from "@/lib/centre-correction";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Submitting…" : "Submit correction request"}
    </button>
  );
}

function currentDisplay(centre: Centre, key: CorrectionFieldKey): string {
  if (key === "phones") return (centre.phones ?? []).join(", ") || "—";
  if (key === "services") return (centre.services ?? []).join(", ") || "—";
  if (key === "gstin" || key === "pan") {
    return "Hidden (only sent when you type a new value)";
  }
  if (
    [
      "line1",
      "line2",
      "locality",
      "district",
      "state",
      "pin",
      "post_office",
    ].includes(key)
  ) {
    const value =
      key === "post_office"
        ? centre.address.post_office || centre.address.post_office_name
        : centre.address[key as keyof Centre["address"]];
    return value === null || value === undefined || value === ""
      ? "—"
      : String(value);
  }
  const value = (centre as unknown as Record<string, unknown>)[key];
  return value === null || value === undefined || value === ""
    ? "—"
    : String(value);
}

export function CentreCorrectionForm({ centre }: { centre: Centre }) {
  const [state, formAction] = useActionState(
    proposeCorrectionAction,
    INITIAL_CORRECTION_STATE,
  );
  const [values, setValues] = useState<CorrectionValues>(() =>
    centreToCorrectionValues(centre),
  );
  const [reason, setReason] = useState("");
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const diff = buildCentreCorrectionDiff(centre, values);
  const errors = { ...state.fieldErrors, ...localErrors };

  function update(key: CorrectionFieldKey, value: string) {
    setValues((previous) => ({ ...previous, [key]: value }));
    setLocalErrors((previous) => {
      if (!(key in previous)) return previous;
      const next = { ...previous };
      delete next[key];
      return next;
    });
  }

  return (
    <form
      action={formAction}
      className="receipt-form"
      onSubmit={(event) => {
        const validation = validateCorrectionInput(values, reason);
        if (Object.keys(validation).length > 0 || diff.changedCount === 0) {
          event.preventDefault();
          setLocalErrors({
            ...validation,
            ...(diff.changedCount === 0
              ? { changes: "Change at least one field before submitting." }
              : {}),
          });
        } else {
          setLocalErrors({});
        }
      }}
    >
      <input type="hidden" name="centreId" value={centre.id} />
      <input
        type="hidden"
        name="changesJson"
        value={JSON.stringify(diff.changes)}
      />
      <input
        type="hidden"
        name="addressJson"
        value={JSON.stringify(diff.address)}
      />

      {state.error ? (
        <div className="banner banner-error" role="alert">
          {state.error}
        </div>
      ) : null}
      {localErrors.changes ? (
        <div className="banner banner-error" role="alert">
          {localErrors.changes}
        </div>
      ) : null}

      <div className="receipt-form-grid">
        {CORRECTION_CENTRE_FIELDS.map((field) => (
          <div className="field" key={field.key}>
            <label htmlFor={`correction-${field.key}`}>
              {field.label}
              {field.required ? " (required)" : ""}
            </label>
            <input
              id={`correction-${field.key}`}
              name={field.key}
              value={values[field.key]}
              onChange={(event) => update(field.key, event.target.value)}
              aria-invalid={Boolean(errors[field.key])}
            />
            <span className="field-hint">
              Current: {currentDisplay(centre, field.key)}
            </span>
            {errors[field.key] ? (
              <span className="field-error" role="alert">
                {errors[field.key]}
              </span>
            ) : null}
          </div>
        ))}
        {CORRECTION_ADDRESS_FIELDS.map((field) => (
          <div className="field" key={field.key}>
            <label htmlFor={`correction-${field.key}`}>
              {field.label}
              {field.required ? " (required)" : ""}
            </label>
            <input
              id={`correction-${field.key}`}
              name={field.key}
              value={values[field.key]}
              onChange={(event) => update(field.key, event.target.value)}
              aria-invalid={Boolean(errors[field.key])}
            />
            <span className="field-hint">
              Current: {currentDisplay(centre, field.key)}
            </span>
            {errors[field.key] ? (
              <span className="field-error" role="alert">
                {errors[field.key]}
              </span>
            ) : null}
          </div>
        ))}
      </div>

      <div className="field">
        <label htmlFor="correction-reason">Reason for correction (required)</label>
        <textarea
          id="correction-reason"
          name="reason"
          rows={3}
          maxLength={2000}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            setLocalErrors((previous) => {
              if (!previous.reason) return previous;
              const next = { ...previous };
              delete next.reason;
              return next;
            });
          }}
          aria-invalid={Boolean(errors.reason)}
        />
        {errors.reason ? (
          <span className="field-error" role="alert">
            {errors.reason}
          </span>
        ) : null}
      </div>

      <p className="field-hint">
        {diff.changedCount === 0
          ? "No changes yet. Changed fields are sent as a correction request."
          : `${diff.changedCount} changed field${
              diff.changedCount === 1 ? "" : "s"
            } will be sent for approval in the Centre approvals queue.`}
      </p>
      <div className="decision-actions">
        <SubmitButton />
      </div>
    </form>
  );
}

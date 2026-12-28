"use client";

import { useActionState, useCallback, useEffect, useRef, useState } from "react";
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
  type CorrectionLocation,
  type CorrectionValues,
} from "@/lib/centre-correction";
import { pinValidationError } from "@/lib/indian-identifiers";

function addressLabel(address: {
  line1?: string | null;
  locality?: string | null;
  district?: string | null;
  state?: string | null;
  pin?: string | null;
}): string {
  return [address.line1, address.locality, address.district, address.state, address.pin]
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean)
    .join(", ");
}

async function fetchPinLocation(pin: string): Promise<{
  location: CorrectionLocation;
  label: string | null;
}> {
  const response = await fetch("/api/address/resolve", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pin }),
  });
  const body = (await response.json().catch(() => ({}))) as {
    error?: string;
    address?: {
      line1?: string | null;
      locality?: string | null;
      district?: string | null;
      state?: string | null;
      pin?: string | null;
      latitude?: number | null;
      longitude?: number | null;
    };
  };
  if (!response.ok) {
    throw new Error(body.error || "Could not resolve a location for this PIN code.");
  }
  const latitude = body.address?.latitude;
  const longitude = body.address?.longitude;
  if (typeof latitude !== "number" || typeof longitude !== "number") {
    throw new Error("No location was found for this PIN code.");
  }
  return {
    location: { latitude, longitude },
    label: body.address ? addressLabel(body.address) || null : null,
  };
}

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
  const [location, setLocation] = useState<CorrectionLocation | null>(null);
  const [locationLabel, setLocationLabel] = useState<string | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const initialPin = (centre.address.pin ?? "").trim();
  const lastResolvedPin = useRef<string | null>(null);
  const diff = buildCentreCorrectionDiff(centre, values);
  const errors = { ...state.fieldErrors, ...localErrors };
  const pinError = pinValidationError(values.pin, { required: true });

  const resolvePin = useCallback(async (pinRaw: string) => {
    const pin = pinRaw.trim();
    const validation = pinValidationError(pin, { required: true });
    if (validation) {
      setLocationError(validation);
      return;
    }
    lastResolvedPin.current = pin;
    setLocationLoading(true);
    setLocationError(null);
    try {
      const result = await fetchPinLocation(pin);
      setLocation(result.location);
      setLocationLabel(result.label);
    } catch (error) {
      setLocation(null);
      setLocationLabel(null);
      setLocationError(
        error instanceof Error && error.message
          ? error.message
          : "Could not resolve a location for this PIN code.",
      );
    } finally {
      setLocationLoading(false);
    }
  }, []);

  useEffect(() => {
    const pin = values.pin.trim();
    if (pin === initialPin) {
      lastResolvedPin.current = null;
      setLocation(null);
      setLocationLabel(null);
      setLocationError(null);
      return;
    }
    if (pinValidationError(pin, { required: true })) return;
    if (lastResolvedPin.current === pin) return;
    void resolvePin(pin);
  }, [values.pin, initialPin, resolvePin]);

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
        const hasChanges = diff.changedCount > 0 || location !== null;
        if (Object.keys(validation).length > 0 || !hasChanges) {
          event.preventDefault();
          setLocalErrors({
            ...validation,
            ...(!hasChanges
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
      <input
        type="hidden"
        name="locationJson"
        value={location ? JSON.stringify(location) : ""}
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
              onChange={(event) =>
                update(
                  field.key,
                  field.key === "gstin" || field.key === "pan"
                    ? event.target.value.toUpperCase()
                    : event.target.value,
                )
              }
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
              inputMode={field.key === "pin" ? "numeric" : undefined}
              onChange={(event) => update(field.key, event.target.value)}
              aria-invalid={Boolean(errors[field.key])}
            />
            <span className="field-hint">
              Current: {currentDisplay(centre, field.key)}
            </span>
            {field.key === "pin" && pinError ? (
              <span className="field-hint">{pinError}</span>
            ) : null}
            {errors[field.key] ? (
              <span className="field-error" role="alert">
                {errors[field.key]}
              </span>
            ) : null}
          </div>
        ))}
      </div>

      <div className="field">
        <label htmlFor="correction-location">Location from PIN code</label>
        <button
          id="correction-location"
          type="button"
          className="btn"
          disabled={locationLoading || Boolean(pinError)}
          onClick={() => {
            void resolvePin(values.pin);
          }}
        >
          {locationLoading ? "Looking up PIN…" : "Use PIN code location"}
        </button>
        {location ? (
          <span className="field-hint" role="status">
            Location: {location.latitude}, {location.longitude}
            {locationLabel ? ` · ${locationLabel}` : ""}
          </span>
        ) : null}
        {locationError ? (
          <span className="field-error" role="alert">
            {locationError}
          </span>
        ) : null}
        <span className="field-hint">
          Resolves the PIN code to map coordinates. The location is sent with
          the correction request and applied on approval.
        </span>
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

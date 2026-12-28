"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { saveTaxProfileAction } from "@/app/(app)/admin/config/actions";
import type { CompanyTaxProfile } from "@/domain/types";
import {
  GST_STATES,
  INITIAL_TAX_PROFILE_FORM_STATE,
  gstinStateMismatch,
  taxProfileValuesFromProfile,
  validateTaxProfileInput,
  type TaxProfileFieldErrors,
  type TaxProfileFieldKey,
  type TaxProfileFormState,
  type TaxProfileValues,
} from "@/lib/tax-profile";

export function CompanyTaxProfileForm({
  profile,
}: {
  profile: CompanyTaxProfile | null;
}) {
  const [state, formAction, pending] = useActionState<
    TaxProfileFormState,
    FormData
  >(saveTaxProfileAction, INITIAL_TAX_PROFILE_FORM_STATE);
  const [values, setValues] = useState<TaxProfileValues>(() =>
    taxProfileValuesFromProfile(profile),
  );
  const [localErrors, setLocalErrors] = useState<TaxProfileFieldErrors>({});
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  const savedRef = useRef<HTMLDivElement>(null);
  const lastServerState = useRef<TaxProfileFormState | null>(null);

  useEffect(() => {
    if (state === lastServerState.current) return;
    lastServerState.current = state;
    if (!state.profile) return;
    setValues(taxProfileValuesFromProfile(state.profile));
    setLocalErrors({});
    setCleared({});
    savedRef.current?.focus();
  }, [state]);

  const fieldError = (key: TaxProfileFieldKey): string | undefined =>
    localErrors[key] ?? (cleared[key] ? undefined : state.fieldErrors[key]);
  const generalError = cleared.form ? null : state.error;

  function markEdited(key: TaxProfileFieldKey) {
    setCleared((current) =>
      current[key] && current.form
        ? current
        : { ...current, [key]: true, form: true },
    );
    setLocalErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function updateField(
    key: keyof TaxProfileValues,
    value: string,
  ) {
    setValues((current) => ({ ...current, [key]: value }));
    markEdited(key);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateTaxProfileInput(values);
    if (Object.keys(errors).length > 0) {
      setCleared({});
      setLocalErrors(errors);
      return;
    }
    setCleared({});
    setLocalErrors({});
    const data = new FormData();
    data.set("legal_name", values.legal_name);
    data.set("gstin", values.gstin);
    data.set("state_code", values.state_code);
    data.set("address", values.address);
    startTransition(() => {
      formAction(data);
    });
  }

  const legalNameError = fieldError("legal_name");
  const gstinError =
    fieldError("gstin") ??
    (values.gstin.trim()
      ? gstinStateMismatch(values.gstin, values.state_code)
      : null);
  const stateError = fieldError("state_code");
  const addressError = fieldError("address");

  return (
    <form
      id="company-tax-profile-form"
      className="decision-form tax-profile-form"
      onSubmit={handleSubmit}
      noValidate
    >
      {generalError ? (
        <div className="banner banner-error" role="alert">
          {generalError}
        </div>
      ) : null}
      {state.savedMessage ? (
        <div
          ref={savedRef}
          className="banner banner-ok"
          role="status"
          tabIndex={-1}
        >
          {state.savedMessage}
        </div>
      ) : null}
      <div className="field">
        <label htmlFor="tax-profile-legal-name">Legal name</label>
        <input
          id="tax-profile-legal-name"
          name="legal_name"
          value={values.legal_name}
          maxLength={200}
          disabled={pending}
          aria-invalid={Boolean(legalNameError)}
          onChange={(event) => updateField("legal_name", event.target.value)}
        />
        {legalNameError ? (
          <p className="field-error" role="alert">
            {legalNameError}
          </p>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor="tax-profile-gstin">GSTIN</label>
        <input
          id="tax-profile-gstin"
          name="gstin"
          value={values.gstin}
          disabled={pending}
          aria-invalid={Boolean(gstinError)}
          onChange={(event) =>
            updateField("gstin", event.target.value.toUpperCase())
          }
        />
        {gstinError ? (
          <p className="field-error" id="tax-profile-gstin-error" role="alert">
            {gstinError}
          </p>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor="tax-profile-state">
          GST state <span aria-hidden="true">*</span>
        </label>
        <select
          id="tax-profile-state"
          name="state_code"
          value={values.state_code}
          required
          disabled={pending}
          aria-invalid={Boolean(stateError)}
          onChange={(event) => updateField("state_code", event.target.value)}
        >
          <option value="">Select GST state</option>
          {GST_STATES.map((option) => (
            <option key={option.code} value={option.code}>
              {option.code} - {option.name}
            </option>
          ))}
        </select>
        {stateError ? (
          <p className="field-error" role="alert">
            {stateError}
          </p>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor="tax-profile-address">Address</label>
        <textarea
          id="tax-profile-address"
          name="address"
          value={values.address}
          maxLength={500}
          rows={3}
          disabled={pending}
          aria-invalid={Boolean(addressError)}
          onChange={(event) => updateField("address", event.target.value)}
        />
        {addressError ? (
          <p className="field-error" role="alert">
            {addressError}
          </p>
        ) : null}
      </div>
      <div className="decision-actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Saving..." : "Save tax profile"}
        </button>
      </div>
    </form>
  );
}

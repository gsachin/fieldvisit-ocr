"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { createServiceCatalogueAction } from "@/app/(app)/admin/services/actions";
import {
  CATALOGUE_CHARGE_HELP,
  CATALOGUE_CODE_HELP,
  CATALOGUE_DESCRIPTION_HELP,
  CATALOGUE_GST_HELP,
  CATALOGUE_NAME_HELP,
  CATALOGUE_SAC_HELP,
  INITIAL_SERVICE_CATALOGUE_FORM_STATE,
  catalogueCodeError,
  serviceCatalogueValidationSummary,
  validateServiceCatalogueInput,
  type ServiceCatalogueFieldErrors,
  type ServiceCatalogueFieldKey,
  type ServiceCatalogueFormState,
} from "@/lib/service-catalogue-admin";

/**
 * T13/AND-03: create a Service Master entry. Price fields are master data —
 * the admin enters a rupee amount and a GST percentage, which the server
 * stores as paise and basis points; field users never see this form.
 */
export function ServiceCatalogueCreateForm() {
  const [state, formAction, pending] = useActionState<
    ServiceCatalogueFormState,
    FormData
  >(createServiceCatalogueAction, INITIAL_SERVICE_CATALOGUE_FORM_STATE);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sacCode, setSacCode] = useState("");
  const [chargeRupees, setChargeRupees] = useState("");
  const [gstPercent, setGstPercent] = useState("");
  const [clientErrors, setClientErrors] = useState<ServiceCatalogueFieldErrors>(
    {},
  );
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  const idempotencyKeyRef = useRef<string | null>(null);
  const savedRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  function focusFirstError(errors: ServiceCatalogueFieldErrors) {
    const order: ServiceCatalogueFieldKey[] = [
      "code",
      "name",
      "description",
      "sac_code",
      "standard_charge_paise",
      "gst_rate_bp",
    ];
    const first = order.find((key) => errors[key]);
    if (!first) return;
    const ids: Partial<Record<ServiceCatalogueFieldKey, string>> = {
      code: "new-service-code",
      name: "new-service-name",
      description: "new-service-description",
      sac_code: "new-service-sac",
      standard_charge_paise: "new-service-charge",
      gst_rate_bp: "new-service-gst",
    };
    window.requestAnimationFrame(() => {
      formRef.current
        ?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${ids[first]}`)
        ?.focus();
    });
  }

  useEffect(() => {
    if (!state.fieldErrors || Object.keys(state.fieldErrors).length === 0) return;
    focusFirstError(state.fieldErrors);
  }, [state]);

  useEffect(() => {
    if (!state.serviceCatalogue) return;
    setCode("");
    setName("");
    setDescription("");
    setSacCode("");
    setChargeRupees("");
    setGstPercent("");
    setClientErrors({});
    setCleared({});
    idempotencyKeyRef.current = null;
    savedRef.current?.focus();
  }, [state.serviceCatalogue]);

  const codeProblem = catalogueCodeError(code);
  const fieldError = (key: ServiceCatalogueFieldKey): string | undefined =>
    clientErrors[key] ?? (cleared[key] ? undefined : state.fieldErrors[key]);
  const generalError = cleared.form
    ? null
    : state.error ?? fieldError("form") ?? null;
  const validationSummary = serviceCatalogueValidationSummary({
    name: fieldError("name"),
    code: fieldError("code"),
    description: fieldError("description"),
    sac_code: fieldError("sac_code"),
    standard_charge_paise: fieldError("standard_charge_paise"),
    gst_rate_bp: fieldError("gst_rate_bp"),
  });

  function handleCancel() {
    setCode("");
    setName("");
    setDescription("");
    setSacCode("");
    setChargeRupees("");
    setGstPercent("");
    setClientErrors({});
    setCleared({});
    idempotencyKeyRef.current = null;
  }

  function markEdited(key: ServiceCatalogueFieldKey) {
    setCleared((current) =>
      current[key] && current.form
        ? current
        : { ...current, [key]: true, form: true },
    );
    setClientErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateServiceCatalogueInput({
      mode: "create",
      code,
      name,
      description,
      sacCode,
      chargeRupees,
      gstPercent,
    });
    if (Object.keys(validation.fieldErrors).length > 0) {
      setCleared({});
      setClientErrors(validation.fieldErrors);
      focusFirstError(validation.fieldErrors);
      return;
    }
    setCleared({});
    setClientErrors({});
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }
    const data = new FormData();
    data.set("code", validation.normalizedCode);
    data.set("name", validation.name);
    data.set("description", validation.description ?? "");
    data.set("sac_code", validation.sacCode ?? "");
    data.set("standard_charge_rupees", chargeRupees);
    data.set("gst_percent", gstPercent);
    data.set("idempotencyKey", idempotencyKeyRef.current);
    startTransition(() => {
      formAction(data);
    });
  }

  return (
    <form
      ref={formRef}
      id="new-service-form"
      className="decision-form service-type-form"
      onSubmit={handleSubmit}
      noValidate
    >
      {generalError ? (
        <div className="banner banner-error" role="alert">
          {generalError}
        </div>
      ) : null}
      {validationSummary ? (
        <div className="banner banner-error validation-summary" role="alert">
          <strong>{validationSummary.title}</strong>{" "}
          {validationSummary.detail}
        </div>
      ) : null}
      {state.savedMessage ? (
        <div ref={savedRef} className="banner banner-ok" role="status" tabIndex={-1}>
          {state.savedMessage}
        </div>
      ) : null}
      <div className="field">
        <label htmlFor="new-service-code">
          Code <span className="req" aria-hidden="true">*</span>
        </label>
        <input
          id="new-service-code"
          name="code"
          value={code}
          maxLength={40}
          required
          disabled={pending}
          placeholder="e.g. SRV-CAL-01"
          aria-invalid={Boolean(fieldError("code") || codeProblem)}
          aria-describedby={`new-service-code-help${
            fieldError("code") || (codeProblem && code.trim())
              ? " new-service-code-error"
              : ""
          }`}
          onChange={(event) => {
            setCode(event.target.value);
            markEdited("code");
          }}
        />
        <span className="field-hint" id="new-service-code-help">
          {CATALOGUE_CODE_HELP}
        </span>
        {fieldError("code") ?? (codeProblem && code.trim() ? codeProblem : null) ? (
          <p className="field-error" id="new-service-code-error" role="alert">
            {fieldError("code") ?? (code.trim() ? codeProblem : null)}
          </p>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor="new-service-name">
          Service name <span className="req" aria-hidden="true">*</span>
        </label>
        <input
          id="new-service-name"
          name="name"
          value={name}
          maxLength={200}
          required
          disabled={pending}
          placeholder="e.g. Tube calibration"
          aria-invalid={Boolean(fieldError("name"))}
          aria-describedby={`new-service-name-help${
            fieldError("name") ? " new-service-name-error" : ""
          }`}
          onChange={(event) => {
            setName(event.target.value);
            markEdited("name");
          }}
        />
        <span className="field-hint" id="new-service-name-help">
          {CATALOGUE_NAME_HELP}
        </span>
        {fieldError("name") ? (
          <p className="field-error" id="new-service-name-error" role="alert">
            {fieldError("name")}
          </p>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor="new-service-description">Description</label>
        <textarea
          id="new-service-description"
          name="description"
          value={description}
          maxLength={2000}
          rows={2}
          disabled={pending}
          aria-invalid={Boolean(fieldError("description"))}
          aria-describedby="new-service-description-help"
          onChange={(event) => {
            setDescription(event.target.value);
            markEdited("description");
          }}
        />
        <span className="field-hint" id="new-service-description-help">
          {CATALOGUE_DESCRIPTION_HELP}
        </span>
        {fieldError("description") ? (
          <p className="field-error" role="alert">
            {fieldError("description")}
          </p>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor="new-service-sac">SAC / HSN code</label>
        <input
          id="new-service-sac"
          name="sac_code"
          value={sacCode}
          maxLength={20}
          disabled={pending}
          placeholder="e.g. 9987"
          aria-invalid={Boolean(fieldError("sac_code"))}
          aria-describedby="new-service-sac-help"
          onChange={(event) => {
            setSacCode(event.target.value);
            markEdited("sac_code");
          }}
        />
        <span className="field-hint" id="new-service-sac-help">
          {CATALOGUE_SAC_HELP}
        </span>
        {fieldError("sac_code") ? (
          <p className="field-error" role="alert">
            {fieldError("sac_code")}
          </p>
        ) : null}
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="new-service-charge">
            Standard charge (rupees) <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="new-service-charge"
            name="standard_charge_rupees"
            value={chargeRupees}
            inputMode="decimal"
            required
            disabled={pending}
            placeholder="e.g. 1500.00"
            aria-invalid={Boolean(fieldError("standard_charge_paise"))}
            aria-describedby="new-service-charge-help"
            onChange={(event) => {
              setChargeRupees(event.target.value);
              markEdited("standard_charge_paise");
            }}
          />
          <span className="field-hint" id="new-service-charge-help">
            {CATALOGUE_CHARGE_HELP}
          </span>
          {fieldError("standard_charge_paise") ? (
            <p className="field-error" role="alert">
              {fieldError("standard_charge_paise")}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor="new-service-gst">
            GST rate (%) <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="new-service-gst"
            name="gst_percent"
            value={gstPercent}
            inputMode="decimal"
            required
            disabled={pending}
            placeholder="e.g. 18"
            aria-invalid={Boolean(fieldError("gst_rate_bp"))}
            aria-describedby="new-service-gst-help"
            onChange={(event) => {
              setGstPercent(event.target.value);
              markEdited("gst_rate_bp");
            }}
          />
          <span className="field-hint" id="new-service-gst-help">
            {CATALOGUE_GST_HELP}
          </span>
          {fieldError("gst_rate_bp") ? (
            <p className="field-error" role="alert">
              {fieldError("gst_rate_bp")}
            </p>
          ) : null}
        </div>
      </div>
      <div className="decision-actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Creating…" : "Create service"}
        </button>
        <button
          type="button"
          className="btn"
          disabled={pending}
          onClick={handleCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

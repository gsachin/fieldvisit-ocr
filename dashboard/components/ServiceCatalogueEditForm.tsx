"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { updateServiceCatalogueAction } from "@/app/(app)/admin/services/actions";
import { CopyableCode } from "@/components/CopyableCode";
import type { ServiceCatalogue } from "@/domain/types";
import {
  CATALOGUE_CHARGE_HELP,
  CATALOGUE_CODE_HELP,
  CATALOGUE_DESCRIPTION_HELP,
  CATALOGUE_GST_HELP,
  CATALOGUE_NAME_HELP,
  CATALOGUE_SAC_HELP,
  CATALOGUE_STATUS_HELP,
  INITIAL_SERVICE_CATALOGUE_FORM_STATE,
  catalogueChargeInput,
  catalogueCodeError,
  catalogueGstInput,
  serviceCatalogueDeactivationWarning,
  serviceCatalogueDirty,
  serviceCatalogueValidationSummary,
  validateServiceCatalogueInput,
  type ServiceCatalogueFieldErrors,
  type ServiceCatalogueFieldKey,
  type ServiceCatalogueFormState,
} from "@/lib/service-catalogue-admin";

/**
 * T13/AND-03: edit one Service Master entry inline. The code is immutable,
 * price edits are converted from rupees/percent to paise/basis points before
 * the server action runs, and deactivating asks for confirmation because the
 * service disappears from the field picker.
 */
export function ServiceCatalogueEditForm({
  service,
}: {
  service: ServiceCatalogue;
}) {
  const [state, formAction, pending] = useActionState<
    ServiceCatalogueFormState,
    FormData
  >(updateServiceCatalogueAction, INITIAL_SERVICE_CATALOGUE_FORM_STATE);
  const [baseline, setBaseline] = useState(service);
  const [name, setName] = useState(service.name);
  const [description, setDescription] = useState(service.description ?? "");
  const [sacCode, setSacCode] = useState(service.sac_code ?? "");
  const [chargeRupees, setChargeRupees] = useState(
    catalogueChargeInput(service.standard_charge_paise),
  );
  const [gstPercent, setGstPercent] = useState(
    catalogueGstInput(service.gst_rate_bp),
  );
  const [active, setActive] = useState(service.active ? "true" : "false");
  const [clientErrors, setClientErrors] = useState<ServiceCatalogueFieldErrors>(
    {},
  );
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  const dialogRef = useRef<HTMLDialogElement>(null);
  const savedRef = useRef<HTMLDivElement>(null);
  const prefix = `service-${service.id}`;

  useEffect(() => {
    if (!state.serviceCatalogue) return;
    const saved = state.serviceCatalogue;
    setBaseline(saved);
    setName(saved.name);
    setDescription(saved.description ?? "");
    setSacCode(saved.sac_code ?? "");
    setChargeRupees(catalogueChargeInput(saved.standard_charge_paise));
    setGstPercent(catalogueGstInput(saved.gst_rate_bp));
    setActive(saved.active ? "true" : "false");
    setClientErrors({});
    setCleared({});
  }, [state.serviceCatalogue]);

  const dirty = serviceCatalogueDirty({
    name,
    description,
    sacCode,
    chargeRupees,
    gstPercent,
    active: active === "true",
    baseline,
  });

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  useEffect(() => {
    if (!state.savedMessage || dirty) return;
    savedRef.current?.focus();
  }, [state.savedMessage, dirty]);

  const fieldError = (key: ServiceCatalogueFieldKey): string | undefined =>
    clientErrors[key] ?? (cleared[key] ? undefined : state.fieldErrors[key]);
  const generalError = cleared.form
    ? null
    : state.error ?? fieldError("form") ?? null;
  const validationSummary = serviceCatalogueValidationSummary({
    name: fieldError("name"),
    description: fieldError("description"),
    sac_code: fieldError("sac_code"),
    standard_charge_paise: fieldError("standard_charge_paise"),
    gst_rate_bp: fieldError("gst_rate_bp"),
    active: fieldError("active"),
  });

  function resetToBaseline() {
    setActive(baseline.active ? "true" : "false");
    setName(baseline.name);
    setDescription(baseline.description ?? "");
    setSacCode(baseline.sac_code ?? "");
    setChargeRupees(catalogueChargeInput(baseline.standard_charge_paise));
    setGstPercent(catalogueGstInput(baseline.gst_rate_bp));
    setClientErrors({});
    setCleared({});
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

  function submitUpdate() {
    const data = new FormData();
    data.set("serviceId", service.id);
    data.set("name", name);
    data.set("description", description);
    data.set("sac_code", sacCode);
    data.set("standard_charge_rupees", chargeRupees);
    data.set("gst_percent", gstPercent);
    data.set("active", active);
    startTransition(() => {
      formAction(data);
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateServiceCatalogueInput({
      mode: "update",
      name,
      description,
      sacCode,
      chargeRupees,
      gstPercent,
    });
    if (Object.keys(validation.fieldErrors).length > 0) {
      setCleared({});
      setClientErrors(validation.fieldErrors);
      return;
    }
    setCleared({});
    setClientErrors({});
    if (baseline.active && active === "false") {
      dialogRef.current?.showModal();
      return;
    }
    submitUpdate();
  }

  return (
    <>
      <form
        id={prefix}
        className="decision-form service-type-form"
        onSubmit={handleSubmit}
        noValidate
      >
        {state.savedMessage && !dirty ? (
          <div
            ref={savedRef}
            className="banner banner-ok"
            role="status"
            tabIndex={-1}
          >
            {state.savedMessage}
          </div>
        ) : null}
        {dirty ? (
          <p className="field-hint service-type-dirty" role="status">
            Unsaved changes
          </p>
        ) : null}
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
        <div className="callout">
          <strong>Change impact</strong>
          <p>
            The server prices every quotation line from this service. Existing
            quotation lines keep the charge and GST they were created with.
          </p>
        </div>
        <div className="field">
          <span className="field-label">Code (cannot be changed)</span>
          <CopyableCode
            value={service.code}
            label="service code"
            title={`${CATALOGUE_CODE_HELP} Cannot be changed.`}
          />
          <span className="field-hint" id={`${prefix}-code-help`}>
            {CATALOGUE_CODE_HELP}
          </span>
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-name`}>Name <span className="req" aria-hidden="true">*</span></label>
          <input
            id={`${prefix}-name`}
            name="name"
            value={name}
            maxLength={200}
            required
            disabled={pending}
            aria-invalid={Boolean(fieldError("name"))}
            aria-describedby={`${prefix}-name-help${fieldError("name") ? ` ${prefix}-name-error` : ""}`}
            onChange={(event) => {
              setName(event.target.value);
              markEdited("name");
            }}
          />
          <span className="field-hint" id={`${prefix}-name-help`}>
            {CATALOGUE_NAME_HELP}
          </span>
          {fieldError("name") ? (
            <p className="field-error" id={`${prefix}-name-error`} role="alert">
              {fieldError("name")}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-description`}>Description</label>
          <textarea
            id={`${prefix}-description`}
            name="description"
            value={description}
            maxLength={2000}
            rows={2}
            disabled={pending}
            aria-invalid={Boolean(fieldError("description"))}
            aria-describedby={`${prefix}-description-help`}
            onChange={(event) => {
              setDescription(event.target.value);
              markEdited("description");
            }}
          />
          <span className="field-hint" id={`${prefix}-description-help`}>
            {CATALOGUE_DESCRIPTION_HELP}
          </span>
          {fieldError("description") ? (
            <p className="field-error" role="alert">
              {fieldError("description")}
            </p>
          ) : null}
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor={`${prefix}-sac`}>SAC / HSN code</label>
            <input
              id={`${prefix}-sac`}
              name="sac_code"
              value={sacCode}
              maxLength={20}
              disabled={pending}
              aria-invalid={Boolean(fieldError("sac_code"))}
              aria-describedby={`${prefix}-sac-help`}
              onChange={(event) => {
                setSacCode(event.target.value);
                markEdited("sac_code");
              }}
            />
            <span className="field-hint" id={`${prefix}-sac-help`}>
              {CATALOGUE_SAC_HELP}
            </span>
            {fieldError("sac_code") ? (
              <p className="field-error" role="alert">
                {fieldError("sac_code")}
              </p>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor={`${prefix}-active`}>Status</label>
            <select
              id={`${prefix}-active`}
              name="active"
              value={active}
              disabled={pending}
              aria-describedby={`${prefix}-active-help`}
              onChange={(event) => {
                setActive(event.target.value);
                markEdited("active");
              }}
            >
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
            <span className="field-hint" id={`${prefix}-active-help`}>
              {CATALOGUE_STATUS_HELP}
            </span>
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor={`${prefix}-charge`}>
              Standard charge (rupees) <span className="req" aria-hidden="true">*</span>
            </label>
            <input
              id={`${prefix}-charge`}
              name="standard_charge_rupees"
              value={chargeRupees}
              inputMode="decimal"
              required
              disabled={pending}
              aria-invalid={Boolean(fieldError("standard_charge_paise"))}
              aria-describedby={`${prefix}-charge-help`}
              onChange={(event) => {
                setChargeRupees(event.target.value);
                markEdited("standard_charge_paise");
              }}
            />
            <span className="field-hint" id={`${prefix}-charge-help`}>
              {CATALOGUE_CHARGE_HELP}
            </span>
            {fieldError("standard_charge_paise") ? (
              <p className="field-error" role="alert">
                {fieldError("standard_charge_paise")}
              </p>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor={`${prefix}-gst`}>
              GST rate (%) <span className="req" aria-hidden="true">*</span>
            </label>
            <input
              id={`${prefix}-gst`}
              name="gst_percent"
              value={gstPercent}
              inputMode="decimal"
              required
              disabled={pending}
              aria-invalid={Boolean(fieldError("gst_rate_bp"))}
              aria-describedby={`${prefix}-gst-help`}
              onChange={(event) => {
                setGstPercent(event.target.value);
                markEdited("gst_rate_bp");
              }}
            />
            <span className="field-hint" id={`${prefix}-gst-help`}>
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
            {pending ? "Saving…" : "Save changes"}
          </button>
          <button
            type="button"
            className="btn"
            disabled={pending}
            onClick={resetToBaseline}
          >
            Cancel
          </button>
        </div>
      </form>

      <dialog
        ref={dialogRef}
        className="confirm-dialog"
        aria-labelledby={`${prefix}-deactivate-title`}
      >
        <h2 id={`${prefix}-deactivate-title`} className="confirm-dialog-title">
          Deactivate {baseline.name}?
        </h2>
        <div className="confirm-dialog-body">
          <p>{serviceCatalogueDeactivationWarning()}</p>
          <p>
            Existing quotation lines keep the charge and GST they were created
            with.
          </p>
        </div>
        <div className="decision-actions confirm-dialog-actions">
          <button
            type="button"
            className="btn"
            onClick={() => {
              dialogRef.current?.close();
              setActive("true");
            }}
            disabled={pending}
          >
            Keep active
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              dialogRef.current?.close();
              submitUpdate();
            }}
            disabled={pending}
          >
            {pending ? "Saving…" : "Deactivate service"}
          </button>
        </div>
      </dialog>
    </>
  );
}

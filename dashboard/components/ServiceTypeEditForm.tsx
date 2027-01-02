"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { updateServiceTypeAction } from "@/app/(app)/admin/service-types/actions";
import { ChecklistEditor } from "@/components/ChecklistEditor";
import { CopyableCode } from "@/components/CopyableCode";
import type { ServiceType } from "@/domain/types";
import {
  INITIAL_SERVICE_TYPE_FORM_STATE,
  SERVICE_APPROVAL_HELP,
  SERVICE_APPROVAL_RULE_HINT,
  SERVICE_CODE_HELP,
  SERVICE_LABEL_HELP,
  SERVICE_STATUS_HELP,
  serviceApprovalEffectiveHint,
  serviceTypeDeactivationWarning,
  serviceTypeDirty,
  serviceTypeValidationSummary,
  validateServiceTypeInput,
  type ServiceTypeFieldErrors,
  type ServiceTypeFieldKey,
  type ServiceTypeFormState,
} from "@/lib/service-types-admin";

export function ServiceTypeEditForm({
  serviceType,
}: {
  serviceType: ServiceType;
}) {
  const [state, formAction, pending] = useActionState<
    ServiceTypeFormState,
    FormData
  >(updateServiceTypeAction, INITIAL_SERVICE_TYPE_FORM_STATE);
  const [baseline, setBaseline] = useState(serviceType);
  const [label, setLabel] = useState(serviceType.label);
  const [active, setActive] = useState(serviceType.active ? "true" : "false");
  const [requiresApproval, setRequiresApproval] = useState(
    serviceType.requires_approval,
  );
  const [checklist, setChecklist] = useState<string[]>(
    serviceType.checklist.length > 0 ? serviceType.checklist : [""],
  );
  const [clientErrors, setClientErrors] = useState<ServiceTypeFieldErrors>({});
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  const dialogRef = useRef<HTMLDialogElement>(null);
  const savedRef = useRef<HTMLDivElement>(null);
  const prefix = `service-type-${serviceType.id}`;

  useEffect(() => {
    if (!state.serviceType) return;
    const saved = state.serviceType;
    setBaseline(saved);
    setLabel(saved.label);
    setActive(saved.active ? "true" : "false");
    setRequiresApproval(saved.requires_approval);
    setChecklist(saved.checklist.length > 0 ? saved.checklist : [""]);
    setClientErrors({});
    setCleared({});
  }, [state.serviceType]);

  const dirty = serviceTypeDirty({
    label,
    active: active === "true",
    requiresApproval,
    checklist,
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

  const fieldError = (key: ServiceTypeFieldKey): string | undefined =>
    clientErrors[key] ?? (cleared[key] ? undefined : state.fieldErrors[key]);
  const generalError = cleared.form
    ? null
    : state.error ?? fieldError("form") ?? null;
  const validationSummary = serviceTypeValidationSummary({
    label: fieldError("label"),
    checklist: fieldError("checklist"),
    active: fieldError("active"),
    requires_approval: fieldError("requires_approval"),
  });

  function resetToBaseline() {
    setLabel(baseline.label);
    setActive(baseline.active ? "true" : "false");
    setRequiresApproval(baseline.requires_approval);
    setChecklist(
      baseline.checklist.length > 0 ? baseline.checklist : [""],
    );
    setClientErrors({});
    setCleared({});
  }

  function markEdited(key: ServiceTypeFieldKey) {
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
    data.set("serviceTypeId", serviceType.id);
    data.set("label", label);
    data.set("active", active);
    if (requiresApproval) data.set("requires_approval", "on");
    for (const item of checklist) data.append("checklist", item);
    startTransition(() => {
      formAction(data);
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateServiceTypeInput({
      mode: "update",
      label,
      checklist,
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
          <div
            className="banner banner-error validation-summary"
            role="alert"
          >
            <strong>{validationSummary.title}</strong>{" "}
            {validationSummary.detail}
          </div>
        ) : null}
        <div className="callout">
          <strong>Change impact</strong>
          <p>
            {(serviceType.ticket_count ?? 0)} ticket{(serviceType.ticket_count ?? 0) === 1 ? "" : "s"} currently use this service type. Existing tickets keep their service type.
          </p>
        </div>
        <div className="field">
          <span className="field-label">Code (cannot be changed)</span>
          <CopyableCode
            value={serviceType.code}
            label="service type code"
            title={`${SERVICE_CODE_HELP} Cannot be changed.`}
          />
          <span className="field-hint" id={`${prefix}-code-help`}>
            {SERVICE_CODE_HELP}
          </span>
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-label`}>Label <span aria-hidden="true">*</span></label>
          <input
            id={`${prefix}-label`}
            name="label"
            value={label}
            maxLength={120}
            required
            disabled={pending}
            aria-invalid={Boolean(fieldError("label"))}
            aria-describedby={`${prefix}-label-help${fieldError("label") ? ` ${prefix}-label-error` : ""}`}
            onChange={(event) => {
              setLabel(event.target.value);
              markEdited("label");
            }}
          />
          <span className="field-hint" id={`${prefix}-label-help`}>
            {SERVICE_LABEL_HELP}
          </span>
          {fieldError("label") ? (
            <p className="field-error" id={`${prefix}-label-error`} role="alert">
              {fieldError("label")}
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
            {SERVICE_STATUS_HELP}
          </span>
        </div>
        <ChecklistEditor
          idPrefix={prefix}
          items={checklist}
          onChange={(next) => {
            setChecklist(next);
            markEdited("checklist");
          }}
          disabled={pending}
          error={fieldError("checklist")}
        />
        <div className="field">
          <label className="field-check">
            <input
              type="checkbox"
              name="requires_approval"
              checked={requiresApproval}
              disabled={pending}
              aria-describedby={`${prefix}-approval-help ${prefix}-approval-effective`}
              onChange={(event) => {
                setRequiresApproval(event.target.checked);
                markEdited("requires_approval");
              }}
            />
            Requires manager approval
          </label>
          <span className="field-hint" id={`${prefix}-approval-help`}>
            {SERVICE_APPROVAL_HELP}
          </span>
          <span className="field-hint" id={`${prefix}-approval-effective`}>
            {serviceApprovalEffectiveHint(requiresApproval)}{" "}
            {SERVICE_APPROVAL_RULE_HINT}
          </span>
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
          Deactivate {baseline.label}?
        </h2>
        <div className="confirm-dialog-body">
          <p>{serviceTypeDeactivationWarning()}</p>
          <p>
            Existing ticket impact: {serviceType.ticket_count ?? 0} ticket{(serviceType.ticket_count ?? 0) === 1 ? "" : "s"} use this service type; existing tickets keep their service type.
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
            {pending ? "Saving…" : "Deactivate service type"}
          </button>
        </div>
      </dialog>
    </>
  );
}

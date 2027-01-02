"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { createServiceTypeAction } from "@/app/(app)/admin/service-types/actions";
import { ChecklistEditor } from "@/components/ChecklistEditor";
import {
  INITIAL_SERVICE_TYPE_FORM_STATE,
  SERVICE_APPROVAL_HELP,
  SERVICE_APPROVAL_RULE_HINT,
  SERVICE_CODE_HELP,
  SERVICE_LABEL_HELP,
  normalizeServiceCode,
  serviceApprovalEffectiveHint,
  serviceCodeError,
  suggestServiceCode,
  validateServiceTypeInput,
  type ServiceTypeFieldErrors,
  type ServiceTypeFieldKey,
  type ServiceTypeFormState,
} from "@/lib/service-types-admin";

export function ServiceTypeCreateForm() {
  const [state, formAction, pending] = useActionState<
    ServiceTypeFormState,
    FormData
  >(createServiceTypeAction, INITIAL_SERVICE_TYPE_FORM_STATE);
  const [code, setCode] = useState("");
  const [codeTouched, setCodeTouched] = useState(false);
  const [label, setLabel] = useState("");
  const [requiresApproval, setRequiresApproval] = useState(true);
  const [checklist, setChecklist] = useState<string[]>([""]);
  const [clientErrors, setClientErrors] = useState<ServiceTypeFieldErrors>({});
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  const idempotencyKeyRef = useRef<string | null>(null);
  const savedRef = useRef<HTMLDivElement>(null);

  function focusFirstError(errors: ServiceTypeFieldErrors) {
    const first = (["code", "label", "checklist"] as ServiceTypeFieldKey[]).find(
      (key) => errors[key],
    );
    if (!first) return;
    window.requestAnimationFrame(() => {
      const id =
        first === "checklist" ? "new-service-type-checklist-row-0" : `new-${first}`;
      document.getElementById(id)?.focus();
    });
  }

  useEffect(() => {
    if (!state.fieldErrors || Object.keys(state.fieldErrors).length === 0) return;
    focusFirstError(state.fieldErrors);
  }, [state]);

  useEffect(() => {
    if (!state.serviceType) return;
    setCode("");
    setCodeTouched(false);
    setLabel("");
    setRequiresApproval(true);
    setChecklist([""]);
    setClientErrors({});
    setCleared({});
    idempotencyKeyRef.current = null;
    savedRef.current?.focus();
  }, [state.serviceType]);

  const preview = normalizeServiceCode(code);
  const codeProblem = serviceCodeError(code);
  const fieldError = (key: ServiceTypeFieldKey): string | undefined =>
    clientErrors[key] ?? (cleared[key] ? undefined : state.fieldErrors[key]);
  const generalError = cleared.form
    ? null
    : state.error ?? fieldError("form") ?? null;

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

  function handleCancel() {
    setCode("");
    setCodeTouched(false);
    setLabel("");
    setRequiresApproval(true);
    setChecklist([""]);
    setClientErrors({});
    setCleared({});
    idempotencyKeyRef.current = null;
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const validation = validateServiceTypeInput({
      mode: "create",
      code,
      label,
      checklist,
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
    data.set("label", label);
    if (requiresApproval) data.set("requires_approval", "on");
    for (const item of checklist) data.append("checklist", item);
    data.set("idempotencyKey", idempotencyKeyRef.current);
    startTransition(() => {
      formAction(data);
    });
  }

  return (
    <form
      id="new-service-type-form"
      className="decision-form service-type-form"
      onSubmit={handleSubmit}
      noValidate
    >
      {generalError ? (
        <div className="banner banner-error" role="alert">
          {generalError}
        </div>
      ) : null}
      {state.savedMessage ? (
        <div ref={savedRef} className="banner banner-ok" role="status" tabIndex={-1}>
          {state.savedMessage}
        </div>
      ) : null}
      <div className="field">
        <label htmlFor="new-code">
          Code <span className="req" aria-hidden="true">*</span>
        </label>
        <input
          id="new-code"
          name="code"
          value={code}
          maxLength={40}
          required
          disabled={pending}
          placeholder="e.g. calibration"
          aria-invalid={Boolean(fieldError("code") || codeProblem)}
          aria-describedby={`new-code-help new-code-preview${
            fieldError("code") || (codeProblem && code.trim())
              ? " new-code-error"
              : ""
          }`}
          onChange={(event) => {
            setCode(event.target.value);
            setCodeTouched(true);
            markEdited("code");
          }}
        />
        <span className="field-hint" id="new-code-help">
          {SERVICE_CODE_HELP}
        </span>
        <span className="field-hint" id="new-code-preview">
          Saved as{" "}
          <code className="mono">{preview || "…"}</code>
        </span>
        {fieldError("code") ?? (codeProblem && code.trim() ? codeProblem : null) ? (
          <p className="field-error" id="new-code-error" role="alert">
            {fieldError("code") ??
              (code.trim() ? codeProblem : null)}
          </p>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor="new-label">
          Label <span className="req" aria-hidden="true">*</span>
        </label>
        <input
          id="new-label"
          name="label"
          value={label}
          maxLength={120}
          required
          disabled={pending}
          aria-invalid={Boolean(fieldError("label"))}
          aria-describedby={`new-label-help${
            fieldError("label") ? " new-label-error" : ""
          }`}
          onChange={(event) => {
            const nextLabel = event.target.value;
            setLabel(nextLabel);
            markEdited("label");
            if (!codeTouched) {
              setCode(suggestServiceCode(nextLabel));
              markEdited("code");
            }
          }}
        />
        <span className="field-hint" id="new-label-help">
          {SERVICE_LABEL_HELP}
        </span>
        {fieldError("label") ? (
          <p className="field-error" id="new-label-error" role="alert">
            {fieldError("label")}
          </p>
        ) : null}
      </div>
      <ChecklistEditor
        idPrefix="new-service-type"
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
            aria-describedby="new-approval-help new-approval-effective"
            onChange={(event) => {
              setRequiresApproval(event.target.checked);
              markEdited("requires_approval");
            }}
          />
          Requires manager approval
        </label>
        <span className="field-hint" id="new-approval-help">
          {SERVICE_APPROVAL_HELP}
        </span>
        <span className="field-hint" id="new-approval-effective">
          {serviceApprovalEffectiveHint(requiresApproval)}{" "}
          {SERVICE_APPROVAL_RULE_HINT}
        </span>
      </div>
      <div className="decision-actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Creating…" : "Create service type"}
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

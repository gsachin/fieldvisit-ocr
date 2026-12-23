"use client";

import {
  startTransition,
  useActionState,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { reviewModelAction } from "@/app/(app)/equipment/review/actions";
import type { Model } from "@/domain/types";
import {
  INITIAL_MODEL_REVIEW_STATE,
  MODEL_REVIEW_OPTIONS,
  modelReviewDecisionConsequence,
  validateModelReviewInput,
  type ModelReviewFieldErrors,
  type ModelReviewState,
} from "@/lib/model-review";

type FieldKey = keyof ModelReviewFieldErrors;

function SubmitLabel({
  decision,
  pending,
}: {
  decision: string;
  pending: boolean;
}) {
  if (pending) return <>Saving…</>;
  if (decision === "link") return <>Link catalogue model &amp; approve</>;
  if (decision === "reject") return <>Reject printed text…</>;
  return <>Approve printed text</>;
}

export function ModelReviewForm({
  equipmentId,
  models,
  equipmentLabel,
  returnTo,
}: {
  equipmentId: string;
  models: Model[];
  equipmentLabel?: string;
  returnTo?: string;
}) {
  const [state, formAction, pending] = useActionState<
    ModelReviewState,
    FormData
  >(reviewModelAction, INITIAL_MODEL_REVIEW_STATE);
  const [decision, setDecision] = useState("link");
  const [modelId, setModelId] = useState("");
  const [note, setNote] = useState("");
  const [clientErrors, setClientErrors] = useState<ModelReviewFieldErrors>({});
  const [clearedFields, setClearedFields] = useState<Record<string, boolean>>(
    {},
  );
  const dialogRef = useRef<HTMLDialogElement>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  const selectedModel = models.find((model) => model.id === modelId) ?? null;
  const fieldError = (key: FieldKey): string | undefined =>
    clientErrors[key] ??
    (clearedFields[key] ? undefined : state.fieldErrors[key]);
  const generalError = clearedFields.form
    ? null
    : state.error ?? fieldError("form") ?? null;
  const isLink = decision === "link";
  const isReject = decision === "reject";
  const prefix = `model-review-${equipmentId}`;

  function markEdited(key: FieldKey) {
    setClearedFields((current) =>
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

  function buildFormData(): FormData {
    const data = new FormData();
    data.set("equipmentId", equipmentId);
    data.set("decision", decision);
    data.set("modelId", isLink ? modelId : "");
    data.set("note", note);
    data.set("returnTo", returnTo ?? "");
    data.set("equipmentLabel", equipmentLabel ?? "");
    data.set(
      "modelLabel",
      isLink && selectedModel
        ? `${selectedModel.name} (${selectedModel.product_code})`
        : "",
    );
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = crypto.randomUUID();
    }
    data.set("idempotencyKey", idempotencyKeyRef.current);
    return data;
  }

  function submitReview() {
    setClearedFields({});
    setClientErrors({});
    const data = buildFormData();
    startTransition(() => {
      formAction(data);
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateModelReviewInput({
      decision,
      modelId: isLink ? modelId : "",
      note,
    });
    if (Object.keys(errors).length > 0) {
      setClearedFields({});
      setClientErrors(errors);
      return;
    }
    if (isReject) {
      setClearedFields({});
      setClientErrors({});
      dialogRef.current?.showModal();
      return;
    }
    submitReview();
  }

  return (
    <>
      <form className="decision-form" onSubmit={handleSubmit} noValidate>
        {generalError ? (
          <div className="banner banner-error" role="alert">
            {generalError}
          </div>
        ) : null}
        <div className="field">
          <label htmlFor={`${prefix}-decision`}>Decision</label>
          <select
            id={`${prefix}-decision`}
            name="decision"
            value={decision}
            disabled={pending}
            aria-invalid={Boolean(fieldError("decision"))}
            aria-describedby={`${prefix}-decision-help${
              fieldError("decision") ? ` ${prefix}-decision-error` : ""
            }`}
            onChange={(event) => {
              setDecision(event.target.value);
              markEdited("decision");
              markEdited("modelId");
              markEdited("note");
            }}
          >
            {MODEL_REVIEW_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <p className="field-hint" id={`${prefix}-decision-help`}>
            {modelReviewDecisionConsequence(decision)}
          </p>
          {fieldError("decision") ? (
            <p
              className="field-error"
              id={`${prefix}-decision-error`}
              role="alert"
            >
              {fieldError("decision")}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-model`}>
            Catalogue model {isLink ? "(required)" : "(only used for Link)"}
          </label>
          <select
            id={`${prefix}-model`}
            name="modelId"
            value={modelId}
            disabled={!isLink || pending}
            aria-disabled={!isLink || pending}
            aria-invalid={Boolean(fieldError("modelId"))}
            aria-describedby={`${prefix}-model-help${
              fieldError("modelId") ? ` ${prefix}-model-error` : ""
            }`}
            onChange={(event) => {
              setModelId(event.target.value);
              markEdited("modelId");
            }}
          >
            <option value="">Choose a model…</option>
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.name} · {model.product_code}
              </option>
            ))}
          </select>
          <p className="field-hint" id={`${prefix}-model-help`}>
            {isLink
              ? "Required when linking: the selected catalogue model replaces the printed model text."
              : "Not used for this decision — the printed text stays as-is for approve or reject."}
          </p>
          {fieldError("modelId") ? (
            <p
              className="field-error"
              id={`${prefix}-model-error`}
              role="alert"
            >
              {fieldError("modelId")}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-note`}>
            Review note{isReject ? " (required)" : " (optional)"}
          </label>
          <input
            id={`${prefix}-note`}
            name="note"
            value={note}
            maxLength={500}
            disabled={pending}
            aria-invalid={Boolean(fieldError("note"))}
            aria-describedby={
              fieldError("note") ? `${prefix}-note-error` : undefined
            }
            onChange={(event) => {
              setNote(event.target.value);
              markEdited("note");
            }}
            placeholder={
              isReject
                ? "Required: why is the printed text rejected?"
                : "What did you check on the nameplate?"
            }
          />
          {fieldError("note") ? (
            <p
              className="field-error"
              id={`${prefix}-note-error`}
              role="alert"
            >
              {fieldError("note")}
            </p>
          ) : null}
        </div>
        <div className="decision-actions">
          <button type="submit" className="btn btn-primary" disabled={pending}>
            <SubmitLabel decision={decision} pending={pending} />
          </button>
        </div>
      </form>

      <dialog
        ref={dialogRef}
        className="confirm-dialog"
        aria-labelledby={`${prefix}-reject-title`}
      >
        <h2 id={`${prefix}-reject-title`} className="confirm-dialog-title">
          Reject printed model text?
        </h2>
        <div className="confirm-dialog-body">
          <p>
            <strong>{equipmentLabel ?? "This equipment"}</strong> will be
            marked rejected so the field team must correct the printed model
            text.
          </p>
          <p>Reason: {note.trim()}</p>
        </div>
        <div className="decision-actions confirm-dialog-actions">
          <button
            type="button"
            className="btn"
            onClick={() => dialogRef.current?.close()}
            disabled={pending}
          >
            Keep editing
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              dialogRef.current?.close();
              submitReview();
            }}
            disabled={pending}
          >
            {pending ? "Saving…" : "Confirm rejection"}
          </button>
        </div>
      </dialog>
    </>
  );
}

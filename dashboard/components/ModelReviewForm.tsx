"use client";

import {
  startTransition,
  useActionState,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import { reviewModelAction } from "@/app/(app)/equipment/review/actions";
import type { Model } from "@/domain/types";
import {
  INITIAL_MODEL_REVIEW_STATE,
  MODEL_REVIEW_OPTIONS,
  filterModelOptions,
  groupModelsByBrand,
  modelOptionLabel,
  validateModelReviewInput,
  type ModelReviewDecision,
  type ModelReviewFieldErrors,
  type ModelReviewState,
} from "@/lib/model-review";

type FieldKey = keyof ModelReviewFieldErrors;

function SubmitLabel({
  decision,
  pending,
}: {
  decision: "" | ModelReviewDecision;
  pending: boolean;
}) {
  if (pending) return <>Saving…</>;
  if (!decision) return <>Choose a decision</>;
  if (decision === "link") return <>Link catalogue model &amp; approve</>;
  if (decision === "reject") return <>Reject printed text…</>;
  return <>Approve printed text</>;
}

export function ModelReviewForm({
  equipmentId,
  models,
  equipmentMake,
  suggestedModelId,
  modelsUnavailable = false,
  equipmentLabel,
  returnTo,
}: {
  equipmentId: string;
  models: Model[];
  equipmentMake?: string | null;
  suggestedModelId?: string | null;
  modelsUnavailable?: boolean;
  equipmentLabel?: string;
  returnTo?: string;
}) {
  const [state, formAction, pending] = useActionState<
    ModelReviewState,
    FormData
  >(reviewModelAction, INITIAL_MODEL_REVIEW_STATE);
  const initialModel =
    suggestedModelId && !modelsUnavailable
      ? models.find((model) => model.id === suggestedModelId) ?? null
      : null;
  const [decision, setDecision] = useState<"" | ModelReviewDecision>("");
  const [modelId, setModelId] = useState(initialModel?.id ?? "");
  const [modelQuery, setModelQuery] = useState(
    initialModel ? modelOptionLabel(initialModel) : "",
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [showAllBrands, setShowAllBrands] = useState(false);
  const [note, setNote] = useState("");
  const [clientErrors, setClientErrors] = useState<ModelReviewFieldErrors>({});
  const [clearedFields, setClearedFields] = useState<Record<string, boolean>>(
    {},
  );
  const dialogRef = useRef<HTMLDialogElement>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  const isLink = decision === "link";
  const isReject = decision === "reject";
  const prefix = `model-review-${equipmentId}`;
  const selectedModel = models.find((model) => model.id === modelId) ?? null;

  const brandScoped = filterModelOptions(models, {
    make: equipmentMake,
    query: "",
    showAllBrands: false,
  });
  const hasBrandFilter = brandScoped.brandFiltered;
  const selectedLabel = selectedModel ? modelOptionLabel(selectedModel) : "";
  const filterQuery =
    selectedModel && modelQuery === selectedLabel ? "" : modelQuery;
  const filtered = filterModelOptions(models, {
    make: equipmentMake,
    query: filterQuery,
    showAllBrands,
  });
  const groupedModels = groupModelsByBrand(filtered.models);
  const flatModels = groupedModels.flatMap((group) => group.models);
  const indexById = new Map(flatModels.map((model, index) => [model.id, index]));
  const activeOption = pickerOpen ? flatModels[activeIndex] ?? null : null;

  const fieldError = (key: FieldKey): string | undefined =>
    clientErrors[key] ??
    (clearedFields[key] ? undefined : state.fieldErrors[key]);
  const generalError = clearedFields.form
    ? null
    : state.error ?? fieldError("form") ?? null;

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

  function chooseDecision(next: ModelReviewDecision) {
    setDecision(next);
    setPickerOpen(false);
    markEdited("decision");
    markEdited("modelId");
    markEdited("note");
  }

  function selectModel(model: Model) {
    setModelId(model.id);
    setModelQuery(modelOptionLabel(model));
    setPickerOpen(false);
    markEdited("modelId");
  }

  function handleModelQueryChange(value: string) {
    setModelQuery(value);
    setPickerOpen(true);
    setActiveIndex(0);
    markEdited("modelId");
    const normalized = value.trim().toLowerCase();
    const exact = normalized
      ? models.find(
          (model) =>
            modelOptionLabel(model).toLowerCase() === normalized ||
            model.product_code.trim().toLowerCase() === normalized ||
            model.name.trim().toLowerCase() === normalized,
        )
      : undefined;
    setModelId(exact ? exact.id : "");
  }

  function handlePickerKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!isLink) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setPickerOpen(true);
      setActiveIndex((index) =>
        flatModels.length === 0 ? 0 : Math.min(flatModels.length - 1, index + 1),
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setPickerOpen(true);
      setActiveIndex((index) => Math.max(0, index - 1));
    } else if (
      event.key === "Enter" &&
      pickerOpen &&
      activeOption !== null
    ) {
      event.preventDefault();
      selectModel(activeOption);
    } else if (event.key === "Escape") {
      setPickerOpen(false);
    }
  }

  function buildFormData(): FormData {
    const data = new FormData();
    data.set("equipmentId", equipmentId);
    data.set("decision", decision);
    data.set("modelId", isLink ? modelId : "");
    data.set("note", note);
    data.set("returnTo", returnTo ?? "");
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
    if (!decision) {
      setClearedFields({});
      setClientErrors({
        decision: "Choose a review decision before submitting.",
      });
      return;
    }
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
      <form
        className="decision-form model-review-form"
        onSubmit={handleSubmit}
        noValidate
      >
        {generalError ? (
          <div className="banner banner-error" role="alert">
            {generalError}
          </div>
        ) : null}
        <fieldset
          className="model-review-decisions"
          aria-describedby={`${prefix}-decision-help${
            fieldError("decision") ? ` ${prefix}-decision-error` : ""
          }`}
        >
          <legend>Decision (required)</legend>
          <p className="field-hint" id={`${prefix}-decision-help`}>
            Choose one outcome before recording the review. Nothing is
            preselected.
          </p>
          {MODEL_REVIEW_OPTIONS.map((option) => {
            const disabled =
              pending || (option.value === "link" && modelsUnavailable);
            const checked = decision === option.value;
            return (
              <label
                key={option.value}
                className={`model-decision-option${
                  checked ? " is-selected" : ""
                }${disabled && !pending ? " is-disabled" : ""}`}
              >
                <input
                  type="radio"
                  name={`${prefix}-decision`}
                  value={option.value}
                  checked={checked}
                  disabled={disabled}
                  aria-describedby={
                    fieldError("decision")
                      ? `${prefix}-decision-error`
                      : undefined
                  }
                  onChange={() => chooseDecision(option.value)}
                />
                <span className="model-decision-copy">
                  <strong>{option.label}</strong>
                  <span className="field-hint">{option.consequence}</span>
                </span>
              </label>
            );
          })}
        </fieldset>
        {fieldError("decision") ? (
          <p
            className="field-error"
            id={`${prefix}-decision-error`}
            role="alert"
          >
            {fieldError("decision")}
          </p>
        ) : null}

        {isLink ? (
          <div className="field">
            <label htmlFor={`${prefix}-model`}>
              Catalogue model (required)
            </label>
            <div className="model-combobox">
              <input
                id={`${prefix}-model`}
                type="search"
                role="combobox"
                aria-expanded={pickerOpen}
                aria-controls={`${prefix}-model-listbox`}
                aria-autocomplete="list"
                aria-activedescendant={
                  activeOption
                    ? `${prefix}-model-option-${activeOption.id}`
                    : undefined
                }
                autoComplete="off"
                placeholder="Search models by name, code or brand"
                value={modelQuery}
                disabled={pending}
                aria-invalid={Boolean(fieldError("modelId"))}
                aria-describedby={`${prefix}-model-help${
                  fieldError("modelId") ? ` ${prefix}-model-error` : ""
                }`}
                onFocus={() => setPickerOpen(true)}
                onBlur={() => setPickerOpen(false)}
                onKeyDown={handlePickerKeyDown}
                onChange={(event) =>
                  handleModelQueryChange(event.target.value)
                }
              />
              {pickerOpen ? (
                <ul
                  id={`${prefix}-model-listbox`}
                  role="listbox"
                  className="model-listbox"
                  aria-label="Catalogue models"
                >
                  {flatModels.length === 0 ? (
                    <li role="presentation" className="model-listbox-empty">
                      No models match “{modelQuery.trim()}”.
                    </li>
                  ) : (
                    groupedModels.map((group) => (
                      <li key={group.brand} role="presentation">
                        <div className="model-listbox-group">
                          {group.brand}
                        </div>
                        <ul role="group" aria-label={group.brand}>
                          {group.models.map((model) => {
                            const index = indexById.get(model.id) ?? 0;
                            const active = index === activeIndex;
                            return (
                              <li
                                key={model.id}
                                id={`${prefix}-model-option-${model.id}`}
                                role="option"
                                aria-selected={model.id === modelId}
                                className={`model-listbox-option${
                                  active ? " is-active" : ""
                                }`}
                                onMouseDown={(event) =>
                                  event.preventDefault()
                                }
                                onMouseEnter={() => setActiveIndex(index)}
                                onClick={() => selectModel(model)}
                              >
                                <span>{model.name}</span>
                                <span className="field-hint">
                                  {model.product_code}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                      </li>
                    ))
                  )}
                </ul>
              ) : null}
            </div>
            {selectedModel ? (
              <p className="field-hint model-selected">
                Selected: <strong>{modelOptionLabel(selectedModel)}</strong>
              </p>
            ) : null}
            <p className="field-hint" id={`${prefix}-model-help`}>
              {modelsUnavailable
                ? "Catalogue models could not be loaded. Reload the queue to link a model; approve printed text or reject still work."
                : filtered.brandFiltered
                  ? `Showing ${filtered.models.length} of ${filtered.poolCount} ${filtered.brandLabel} models matching this equipment's make.`
                  : `Showing ${filtered.models.length} of ${filtered.poolCount} active models.`}{" "}
              Type to narrow; use arrow keys and Enter to choose.
            </p>
            {!modelsUnavailable && hasBrandFilter ? (
              <button
                type="button"
                className="inline-link report-clear-field"
                onClick={() => {
                  setShowAllBrands((current) => !current);
                  setActiveIndex(0);
                }}
              >
                {showAllBrands
                  ? `Show only ${equipmentMake ?? "matching"} models`
                  : `Show all brands (${models.filter((model) => model.active !== false).length})`}
              </button>
            ) : null}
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
        ) : null}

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
          <button
            type="submit"
            className="btn btn-primary"
            disabled={pending || !decision}
          >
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

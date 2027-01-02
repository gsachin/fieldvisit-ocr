"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { updateModelAction } from "@/app/(app)/admin/models/actions";
import { CopyableCode } from "@/components/CopyableCode";
import type { Model } from "@/domain/types";
import {
  INITIAL_MODEL_FORM_STATE,
  MODEL_BRAND_HELP,
  MODEL_CODE_HELP,
  MODEL_DESCRIPTION_MAX,
  MODEL_FAMILY_HELP,
  MODEL_PUBLICATION_ERROR,
  MODEL_PUBLISH_HELP,
  MODEL_STATUS_HELP,
  modelDeactivationWarning,
  modelPublicationWarning,
  modelValidationSummary,
  validateModelInput,
  type ModelFieldErrors,
  type ModelFieldKey,
  type ModelFormState,
} from "@/lib/model-admin";

export function ModelEditForm({ model }: { model: Model }) {
  const [state, formAction, pending] = useActionState<
    ModelFormState,
    FormData
  >(updateModelAction, INITIAL_MODEL_FORM_STATE);
  const [name, setName] = useState(model.name);
  const [brand, setBrand] = useState(model.brand ?? "");
  const [family, setFamily] = useState(model.family ?? "");
  const [description, setDescription] = useState(
    model.public_description ?? "",
  );
  const [active, setActive] = useState(model.active ? "true" : "false");
  const [published, setPublished] = useState(model.website_published);
  const [baseline, setBaseline] = useState(model);
  const [clientErrors, setClientErrors] = useState<ModelFieldErrors>({});
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const savedRef = useRef<HTMLDivElement>(null);
  const prefix = `model-${model.id}`;

  useEffect(() => {
    if (!state.model) return;
    const saved = state.model;
    setBaseline(saved);
    setName(saved.name);
    setBrand(saved.brand ?? "");
    setFamily(saved.family ?? "");
    setDescription(saved.public_description ?? "");
    setActive(saved.active ? "true" : "false");
    setPublished(saved.website_published);
    setClientErrors({});
    setCleared({});
  }, [state.model]);

  const dirty =
    name.trim() !== baseline.name ||
    brand.trim() !== (baseline.brand ?? "") ||
    family.trim() !== (baseline.family ?? "") ||
    description.trim() !== (baseline.public_description ?? "") ||
    (active === "true") !== baseline.active ||
    published !== baseline.website_published;

  useEffect(() => {
    if (!state.savedMessage || dirty) return;
    savedRef.current?.focus();
  }, [state.savedMessage, dirty]);

  const fieldError = (key: ModelFieldKey): string | undefined =>
    clientErrors[key] ?? (cleared[key] ? undefined : state.fieldErrors[key]);
  const generalError = cleared.form
    ? null
    : state.error ?? fieldError("form") ?? null;
  const visibleErrors: ModelFieldErrors = {};
  for (const key of [
    "product_code",
    "name",
    "brand",
    "family",
    "public_description",
    "active",
    "website_published",
  ] as ModelFieldKey[]) {
    const message = fieldError(key);
    if (message) visibleErrors[key] = message;
  }
  const validationSummary = modelValidationSummary(visibleErrors);
  const publicationWarning = modelPublicationWarning(
    active === "true",
    published,
  );

  function markEdited(key: ModelFieldKey) {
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
    data.set("modelId", model.id);
    data.set("name", name);
    data.set("brand", brand);
    data.set("family", family);
    data.set("public_description", description);
    data.set("active", active);
    if (published) data.set("website_published", "on");
    startTransition(() => {
      formAction(data);
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateModelInput({
      mode: "update",
      name,
      brand,
      family,
      public_description: description,
      active: active === "true",
      website_published: published,
    });
    if (Object.keys(errors).length > 0) {
      setCleared({});
      setClientErrors(errors);
      requestAnimationFrame(() => {
        const first = Object.keys(errors)[0] as ModelFieldKey;
        const ids: Partial<Record<ModelFieldKey, string>> = {
          name: `${prefix}-name`, brand: `${prefix}-brand`, family: `${prefix}-family`,
          public_description: `${prefix}-description`, active: `${prefix}-active`,
          website_published: `${prefix}-published`,
        };
        formRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`#${ids[first]}`)?.focus();
      });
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
        ref={formRef}
        id={prefix}
        className="decision-form model-admin-form"
        onSubmit={handleSubmit}
        noValidate
      >
        {validationSummary ? (
          <div className="banner banner-error validation-summary" role="alert">
            <strong>{validationSummary.title}</strong>{" "}
            {validationSummary.detail}
          </div>
        ) : null}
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
          <p className="field-hint" role="status">
            Unsaved changes
          </p>
        ) : null}
        {generalError ? (
          <div className="banner banner-error" role="alert">
            {generalError}
          </div>
        ) : null}
        <div className="field">
          <span className="field-label">Product code (cannot be changed)</span>
          <CopyableCode
            value={model.product_code}
            label="product code"
            title={`${MODEL_CODE_HELP} Cannot be changed.`}
          />
          <span className="field-hint" id={`${prefix}-code-help`}>
            {MODEL_CODE_HELP}
          </span>
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-name`}>Name</label>
          <input
            id={`${prefix}-name`}
            name="name"
            value={name}
            maxLength={200}
            disabled={pending}
            aria-invalid={Boolean(fieldError("name"))}
            onChange={(event) => {
              setName(event.target.value);
              markEdited("name");
            }}
          />
          {fieldError("name") ? (
            <p className="field-error" role="alert">
              {fieldError("name")}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-brand`}>Brand</label>
          <input
            id={`${prefix}-brand`}
            name="brand"
            value={brand}
            maxLength={120}
            disabled={pending}
            aria-invalid={Boolean(fieldError("brand"))}
            aria-describedby={`${prefix}-brand-help`}
            onChange={(event) => {
              setBrand(event.target.value);
              markEdited("brand");
            }}
          />
          <span className="field-hint" id={`${prefix}-brand-help`}>
            {MODEL_BRAND_HELP}
          </span>
          {fieldError("brand") ? (
            <p className="field-error" role="alert">
              {fieldError("brand")}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-family`}>Family</label>
          <input
            id={`${prefix}-family`}
            name="family"
            value={family}
            maxLength={120}
            disabled={pending}
            aria-describedby={`${prefix}-family-help`}
            onChange={(event) => {
              setFamily(event.target.value);
              markEdited("family");
            }}
          />
          <span className="field-hint" id={`${prefix}-family-help`}>
            {MODEL_FAMILY_HELP}
          </span>
          {fieldError("family") ? (
            <p className="field-error" role="alert">
              {fieldError("family")}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-description`}>Public description</label>
          <textarea
            id={`${prefix}-description`}
            name="public_description"
            rows={3}
            maxLength={MODEL_DESCRIPTION_MAX}
            value={description}
            disabled={pending}
            aria-invalid={Boolean(fieldError("public_description"))}
            aria-describedby={`${prefix}-description-help ${prefix}-description-count${
              fieldError("public_description")
                ? ` ${prefix}-description-error`
                : ""
            }`}
            onChange={(event) => {
              setDescription(event.target.value);
              markEdited("public_description");
            }}
          />
          <span className="field-hint" id={`${prefix}-description-help`}>
            Shown on the website only when the model is published.
          </span>
          <span
            className="field-hint character-count"
            id={`${prefix}-description-count`}
          >
            {description.length}/{MODEL_DESCRIPTION_MAX} characters
          </span>
          {fieldError("public_description") ? (
            <p
              className="field-error"
              id={`${prefix}-description-error`}
              role="alert"
            >
              {fieldError("public_description")}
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
            {MODEL_STATUS_HELP}
          </span>
          {fieldError("active") ? (
            <p className="field-error" role="alert">
              {fieldError("active")}
            </p>
          ) : null}
        </div>
        <label className="field-check">
          <input
            type="checkbox"
            name="website_published"
            checked={published}
            disabled={pending}
            aria-invalid={Boolean(
              fieldError("website_published") ?? publicationWarning,
            )}
            aria-describedby={`${prefix}-publish-help${
              fieldError("website_published") || publicationWarning
                ? ` ${prefix}-publish-error`
                : ""
            }`}
            onChange={(event) => {
              setPublished(event.target.checked);
              markEdited("website_published");
            }}
          />
          Website published
        </label>
        <span className="field-hint" id={`${prefix}-publish-help`}>
          {MODEL_PUBLISH_HELP}
        </span>
        {fieldError("website_published") ? (
          <p
            className="field-error"
            id={`${prefix}-publish-error`}
            role="alert"
          >
            {fieldError("website_published")}
          </p>
        ) : publicationWarning ? (
          <p
            className="field-error"
            id={`${prefix}-publish-error`}
            role="alert"
          >
            {MODEL_PUBLICATION_ERROR}
          </p>
        ) : null}
        <div className="decision-actions">
          <button type="submit" className="btn btn-primary" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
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
          <p>{modelDeactivationWarning(baseline)}</p>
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
            {pending ? "Saving…" : "Deactivate model"}
          </button>
        </div>
      </dialog>
    </>
  );
}

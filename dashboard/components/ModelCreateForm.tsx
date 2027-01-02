"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import { createModelAction } from "@/app/(app)/admin/models/actions";
import {
  INITIAL_MODEL_FORM_STATE,
  MODEL_BRAND_HELP,
  MODEL_CODE_HELP,
  MODEL_DESCRIPTION_MAX,
  MODEL_FAMILY_HELP,
  MODEL_PUBLISH_HELP,
  MODEL_STATUS_HELP,
  modelPublicationWarning,
  modelValidationSummary,
  validateModelInput,
  type ModelFieldErrors,
  type ModelFieldKey,
  type ModelFormState,
} from "@/lib/model-admin";

export function ModelCreateForm({ initialName = "" }: { initialName?: string }) {
  const [state, formAction, pending] = useActionState<
    ModelFormState,
    FormData
  >(createModelAction, INITIAL_MODEL_FORM_STATE);
  const [productCode, setProductCode] = useState("");
  const [name, setName] = useState(initialName);
  const [brand, setBrand] = useState("");
  const [family, setFamily] = useState("");
  const [description, setDescription] = useState("");
  const [active, setActive] = useState("true");
  const [published, setPublished] = useState(false);
  const [clientErrors, setClientErrors] = useState<ModelFieldErrors>({});
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  const formRef = useRef<HTMLFormElement>(null);
  const savedRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!state.model) return;
    setProductCode("");
    setName("");
    setBrand("");
    setFamily("");
    setDescription("");
    setActive("true");
    setPublished(false);
    setClientErrors({});
    setCleared({});
    savedRef.current?.focus();
  }, [state.model]);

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

  function handleCancel() {
    setProductCode("");
    setName(initialName);
    setBrand("");
    setFamily("");
    setDescription("");
    setActive("true");
    setPublished(false);
    setClientErrors({});
    setCleared({});
  }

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

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const errors = validateModelInput({
      mode: "create",
      product_code: productCode,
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
          product_code: "model-create-code",
          name: "model-create-name",
          brand: "model-create-brand",
          family: "model-create-family",
          public_description: "model-create-description",
          website_published: "model-create-published",
        };
        formRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(`#${ids[first]}`)?.focus();
      });
      return;
    }
    setCleared({});
    setClientErrors({});
    const data = new FormData();
    data.set("product_code", productCode);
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

  return (
    <form
      ref={formRef}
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
      {generalError ? (
        <div className="banner banner-error" role="alert">
          {generalError}
        </div>
      ) : null}
      <div className="field-row">
        <div className="field">
          <label htmlFor="model-create-code">
            Product code <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="model-create-code"
            name="product_code"
            value={productCode}
            maxLength={80}
            required
            disabled={pending}
            placeholder="e.g. ANITA-CT-64"
            aria-invalid={Boolean(fieldError("product_code"))}
            aria-describedby="model-create-code-help"
            onChange={(event) => {
              setProductCode(event.target.value);
              markEdited("product_code");
            }}
          />
          <span className="field-hint" id="model-create-code-help">
            {MODEL_CODE_HELP}
          </span>
          {fieldError("product_code") ? (
            <p className="field-error" role="alert">
              {fieldError("product_code")}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor="model-create-name">
            Name <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="model-create-name"
            name="name"
            value={name}
            maxLength={200}
            required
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
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="model-create-brand">Brand</label>
          <input
            id="model-create-brand"
            name="brand"
            value={brand}
            maxLength={120}
            disabled={pending}
            aria-invalid={Boolean(fieldError("brand"))}
            aria-describedby="model-create-brand-help"
            onChange={(event) => {
              setBrand(event.target.value);
              markEdited("brand");
            }}
          />
          <span className="field-hint" id="model-create-brand-help">
            {MODEL_BRAND_HELP}
          </span>
          {fieldError("brand") ? (
            <p className="field-error" role="alert">
              {fieldError("brand")}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label htmlFor="model-create-family">Family</label>
          <input
            id="model-create-family"
            name="family"
            value={family}
            maxLength={120}
            disabled={pending}
            aria-describedby="model-create-family-help"
            onChange={(event) => {
              setFamily(event.target.value);
              markEdited("family");
            }}
          />
          <span className="field-hint" id="model-create-family-help">
            {MODEL_FAMILY_HELP}
          </span>
          {fieldError("family") ? (
            <p className="field-error" role="alert">
              {fieldError("family")}
            </p>
          ) : null}
        </div>
      </div>
      <div className="field">
        <label htmlFor="model-create-description">Public description</label>
        <textarea
          id="model-create-description"
          name="public_description"
          rows={3}
          maxLength={MODEL_DESCRIPTION_MAX}
          value={description}
          disabled={pending}
          aria-invalid={Boolean(fieldError("public_description"))}
          onChange={(event) => {
            setDescription(event.target.value);
            markEdited("public_description");
          }}
        />
        <span className="field-hint">
          Shown on the website only when the model is published.
        </span>
        <span className="field-hint character-count">
          {description.length}/{MODEL_DESCRIPTION_MAX} characters
        </span>
        {fieldError("public_description") ? (
          <p className="field-error" role="alert">
            {fieldError("public_description")}
          </p>
        ) : null}
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="model-create-active">Status</label>
          <select
            id="model-create-active"
            name="active"
            value={active}
            disabled={pending}
            aria-describedby="model-create-active-help"
            onChange={(event) => {
              setActive(event.target.value);
              markEdited("active");
            }}
          >
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
          <span className="field-hint" id="model-create-active-help">
            {MODEL_STATUS_HELP}
          </span>
          {fieldError("active") ? (
            <p className="field-error" role="alert">
              {fieldError("active")}
            </p>
          ) : null}
        </div>
        <div className="field">
          <label className="field-check">
            <input
              type="checkbox"
              name="website_published"
              checked={published}
              disabled={pending}
              aria-invalid={Boolean(
                fieldError("website_published") ?? publicationWarning,
              )}
              aria-describedby={`model-create-publish-help${
                fieldError("website_published") || publicationWarning
                  ? " model-create-publish-error"
                  : ""
              }`}
              onChange={(event) => {
                setPublished(event.target.checked);
                markEdited("website_published");
              }}
            />
            Website published
          </label>
          <span className="field-hint" id="model-create-publish-help">
            {MODEL_PUBLISH_HELP}
          </span>
          {fieldError("website_published") ? (
            <p
              className="field-error"
              id="model-create-publish-error"
              role="alert"
            >
              {fieldError("website_published")}
            </p>
          ) : publicationWarning ? (
            <p
              className="field-error"
              id="model-create-publish-error"
              role="alert"
            >
              {publicationWarning}
            </p>
          ) : null}
        </div>
      </div>
      <div className="decision-actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending ? "Creating…" : "Create model"}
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

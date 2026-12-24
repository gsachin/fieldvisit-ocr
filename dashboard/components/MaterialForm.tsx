"use client";

import Link from "next/link";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import type {
  MaterialLocationMinimum,
  MaterialMaster,
  StockLocation,
} from "@/domain/types";
import {
  INITIAL_MATERIAL_FORM_STATE,
  firstMaterialErrorKey,
  initialMaterialFormValues,
  type MaterialFieldErrors,
  type MaterialFieldKey,
  type MaterialFormState,
  type MaterialFormValues,
} from "@/lib/material-form";
import {
  locationMinimumFieldName,
  locationMinimumTargets,
} from "@/lib/material-minimums";
import { validateMaterialPricing } from "@/lib/material-pricing";

const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
  gap: "12px",
  marginBottom: "12px",
};

function SubmitButton({
  label,
  pending,
}: {
  label: string;
  pending: boolean;
}) {
  return (
    <button className="btn btn-primary" type="submit" disabled={pending}>
      {pending ? "Saving…" : label}
    </button>
  );
}

function materialFieldElementId(
  idPrefix: string,
  key: MaterialFieldKey,
  values: MaterialFormValues,
): string | null {
  switch (key) {
    case "code":
      return `${idPrefix}-code`;
    case "name":
      return `${idPrefix}-name`;
    case "unit":
      return `${idPrefix}-unit`;
    case "category":
      return `${idPrefix}-category`;
    case "part_number":
      return `${idPrefix}-part`;
    case "barcode":
      return `${idPrefix}-barcode`;
    case "description":
      return `${idPrefix}-description`;
    case "minimum_level":
      return `${idPrefix}-minimum`;
    case "default_location_id":
      return `${idPrefix}-location`;
    case "chargeable":
      return `${idPrefix}-chargeable`;
    case "sale_price":
      return `${idPrefix}-sale_price`;
    case "gst_rate_percent":
      return `${idPrefix}-gst_rate_percent`;
    case "hsn_sac":
      return `${idPrefix}-hsn_sac`;
    case "cost_price":
      return `${idPrefix}-cost_price`;
    case "serialised":
      return `${idPrefix}-serialised`;
    case "image":
      return `${idPrefix}-image`;
    case "location_minimums": {
      const firstLocation = Object.keys(values.location_minimums)[0];
      return firstLocation
        ? `${idPrefix}-location-min-${firstLocation}`
        : null;
    }
    case "form":
      return null;
  }
}

function focusMaterialField(
  idPrefix: string,
  key: MaterialFieldKey,
  values: MaterialFormValues,
) {
  if (typeof document === "undefined") return;
  const id = materialFieldElementId(idPrefix, key, values);
  if (id) document.getElementById(id)?.focus();
}

export function MaterialForm({
  action,
  material,
  locations,
  locationMinimums = [],
  idPrefix,
  canEditCommercial,
  canViewCost,
  mode,
  submitLabel,
  unitLocked = false,
  serialisedLocked = false,
}: {
  action: (
    previousState: MaterialFormState,
    formData: FormData,
  ) => Promise<MaterialFormState>;
  material?: MaterialMaster;
  locations: StockLocation[];
  locationMinimums?: MaterialLocationMinimum[];
  idPrefix: string;
  canEditCommercial: boolean;
  canViewCost: boolean;
  mode: "create" | "edit";
  submitLabel: string;
  unitLocked?: boolean;
  serialisedLocked?: boolean;
}) {
  const initialValuesRef = useRef<MaterialFormValues | null>(null);
  if (initialValuesRef.current === null) {
    initialValuesRef.current = initialMaterialFormValues(
      material,
      locationMinimums,
      { canViewCost },
    );
  }
  const initialValues = initialValuesRef.current;
  const initialStateRef = useRef<MaterialFormState | null>(null);
  if (initialStateRef.current === null) {
    initialStateRef.current = {
      ...INITIAL_MATERIAL_FORM_STATE,
      values: initialValues,
    };
  }
  const [state, formAction, pending] = useActionState<
    MaterialFormState,
    FormData
  >(action, initialStateRef.current);
  const [values, setValues] = useState<MaterialFormValues>(initialValues);
  const [clientErrors, setClientErrors] = useState<MaterialFieldErrors>({});
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  const lastServerState = useRef<MaterialFormState | null>(null);

  const fieldError = (key: MaterialFieldKey): string | undefined =>
    clientErrors[key] ?? (cleared[key] ? undefined : state.fieldErrors[key]);
  const generalError = cleared.form ? null : state.error;
  const conflict = state.conflict;
  const conflictMessage = conflict ? fieldError(conflict.field) : undefined;

  useEffect(() => {
    if (state === lastServerState.current) return;
    lastServerState.current = state;
    setValues(state.values);
    const first = firstMaterialErrorKey(state.fieldErrors);
    if (first && !cleared[first]) {
      focusMaterialField(idPrefix, first, state.values);
    }
  }, [state, cleared, idPrefix]);

  const selectable = locations.filter(
    (location) =>
      location.active || location.id === material?.default_location_id,
  );
  const minimumTargets = locationMinimumTargets(locations, locationMinimums);
  const overrideCount = minimumTargets.filter(
    (target) => target.override !== null,
  ).length;

  function markEdited(key: MaterialFieldKey) {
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

  function setFieldValue<K extends keyof MaterialFormValues>(
    key: K,
    value: MaterialFormValues[K],
    errorKey: MaterialFieldKey = key as MaterialFieldKey,
  ) {
    setValues((current) => ({ ...current, [key]: value }));
    markEdited(errorKey);
  }

  function updateLocationMinimum(locationId: string, value: string) {
    setValues((current) => ({
      ...current,
      location_minimums: {
        ...current.location_minimums,
        [locationId]: value,
      },
    }));
    markEdited("location_minimums");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // DEC-02: stock-only roles omit commercial fields entirely; the server
    // action and backend reject forged commercial edits independently.
    if (!canEditCommercial) {
      setCleared({});
      return;
    }
    const result = validateMaterialPricing({
      chargeable: values.chargeable,
      salePrice: values.sale_price,
      costPrice: values.cost_price,
      gstPercent: values.gst_rate_percent,
      hsnSac: values.hsn_sac,
      includeCost: canViewCost,
    });
    if (result.values === null) {
      event.preventDefault();
      setClientErrors(result.errors as MaterialFieldErrors);
      const first = firstMaterialErrorKey(
        result.errors as MaterialFieldErrors,
      );
      if (first) focusMaterialField(idPrefix, first, values);
      return;
    }
    setClientErrors({});
    setCleared({});
  }

  const codeError = fieldError("code");
  const nameError = fieldError("name");
  const unitError = fieldError("unit");
  const categoryError = fieldError("category");
  const partError = fieldError("part_number");
  const barcodeError = fieldError("barcode");
  const descriptionError = fieldError("description");
  const minimumError = fieldError("minimum_level");
  const locationError = fieldError("default_location_id");
  const saleError = fieldError("sale_price");
  const gstError = fieldError("gst_rate_percent");
  const hsnError = fieldError("hsn_sac");
  const costError = fieldError("cost_price");
  const serialisedError = fieldError("serialised");
  const imageError = fieldError("image");
  const locationMinimumsError = fieldError("location_minimums");

  return (
    <form action={formAction} onSubmit={handleSubmit}>
      {material ? (
        <>
          <input type="hidden" name="materialId" value={material.id} />
          <input
            type="hidden"
            name="original_default_location_id"
            value={material.default_location_id ?? ""}
          />
        </>
      ) : null}
      {conflict ? (
        <div className="banner banner-error" role="alert">
          <span>
            {conflictMessage ?? "Another material already has this value."}
          </span>{" "}
          {conflict.materialId ? (
            <Link
              className="inline-link"
              href={`/inventory/materials/${conflict.materialId}`}
            >
              View existing material
              {conflict.materialCode ? ` ${conflict.materialCode}` : ""}
            </Link>
          ) : null}
        </div>
      ) : null}
      {generalError ? (
        <div className="banner banner-error" role="alert">
          {generalError}
        </div>
      ) : null}

      <section className="form-section">
        <h3 className="form-section-title">Identity</h3>
        <div style={gridStyle}>
          {material ? (
            <div className="field">
              <label htmlFor={`${idPrefix}-code`}>Code</label>
              <input id={`${idPrefix}-code`} value={values.code} disabled />
              <span className="field-hint">The code cannot change.</span>
            </div>
          ) : (
            <div className="field">
              <label htmlFor={`${idPrefix}-code`}>Code</label>
              <input
                id={`${idPrefix}-code`}
                name="code"
                required
                maxLength={80}
                value={values.code}
                aria-invalid={Boolean(codeError)}
                aria-describedby={
                  codeError ? `${idPrefix}-code-error` : undefined
                }
                onChange={(event) => setFieldValue("code", event.target.value)}
              />
              {codeError ? (
                <span
                  className="field-error"
                  id={`${idPrefix}-code-error`}
                  role="alert"
                >
                  {codeError}
                </span>
              ) : null}
            </div>
          )}
          <div className="field">
            <label htmlFor={`${idPrefix}-name`}>Name</label>
            <input
              id={`${idPrefix}-name`}
              name="name"
              required
              maxLength={200}
              value={values.name}
              aria-invalid={Boolean(nameError)}
              aria-describedby={
                nameError ? `${idPrefix}-name-error` : undefined
              }
              onChange={(event) => setFieldValue("name", event.target.value)}
            />
            {nameError ? (
              <span
                className="field-error"
                id={`${idPrefix}-name-error`}
                role="alert"
              >
                {nameError}
              </span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-unit`}>
              Unit
              {material && unitLocked ? (
                <span aria-hidden="true" className="field-lock">
                  {" "}
                  · Locked
                </span>
              ) : null}
            </label>
            {material && unitLocked ? (
              <input type="hidden" name="unit" value={values.unit} />
            ) : null}
            <input
              id={`${idPrefix}-unit`}
              name={material && unitLocked ? undefined : "unit"}
              required
              maxLength={20}
              disabled={material && unitLocked ? true : false}
              value={values.unit}
              aria-invalid={Boolean(unitError)}
              aria-describedby={
                [
                  material && unitLocked ? `${idPrefix}-unit-hint` : "",
                  unitError ? `${idPrefix}-unit-error` : "",
                ]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
              onChange={(event) => setFieldValue("unit", event.target.value)}
            />
            {material && unitLocked ? (
              <span className="field-hint" id={`${idPrefix}-unit-hint`}>
                Unit cannot change because stock or ledger history exists for
                this material. Create a new material if the unit is different.
              </span>
            ) : null}
            {unitError ? (
              <span
                className="field-error"
                id={`${idPrefix}-unit-error`}
                role="alert"
              >
                {unitError}
              </span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-category`}>Category</label>
            <input
              id={`${idPrefix}-category`}
              name="category"
              maxLength={80}
              value={values.category}
              aria-invalid={Boolean(categoryError)}
              aria-describedby={
                categoryError ? `${idPrefix}-category-error` : undefined
              }
              onChange={(event) =>
                setFieldValue("category", event.target.value)
              }
            />
            {categoryError ? (
              <span
                className="field-error"
                id={`${idPrefix}-category-error`}
                role="alert"
              >
                {categoryError}
              </span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-part`}>Part number</label>
            <input
              id={`${idPrefix}-part`}
              name="part_number"
              maxLength={80}
              value={values.part_number}
              aria-invalid={Boolean(partError)}
              aria-describedby={
                partError ? `${idPrefix}-part-error` : undefined
              }
              onChange={(event) =>
                setFieldValue("part_number", event.target.value)
              }
            />
            {partError ? (
              <span
                className="field-error"
                id={`${idPrefix}-part-error`}
                role="alert"
              >
                {partError}
              </span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-barcode`}>Barcode</label>
            <input
              id={`${idPrefix}-barcode`}
              name="barcode"
              maxLength={80}
              value={values.barcode}
              aria-invalid={Boolean(barcodeError)}
              aria-describedby={
                barcodeError ? `${idPrefix}-barcode-error` : undefined
              }
              onChange={(event) =>
                setFieldValue("barcode", event.target.value)
              }
            />
            {barcodeError ? (
              <span
                className="field-error"
                id={`${idPrefix}-barcode-error`}
                role="alert"
              >
                {barcodeError}
              </span>
            ) : null}
          </div>
        </div>
      </section>

      <section className="form-section">
        <h3 className="form-section-title">Pricing &amp; tax</h3>
        <label className="field-check">
          <input
            id={`${idPrefix}-chargeable`}
            type="checkbox"
            name="chargeable"
            checked={values.chargeable}
            disabled={!canEditCommercial}
            onChange={(event) => {
              setFieldValue("chargeable", event.target.checked);
              markEdited("sale_price");
            }}
          />
          Chargeable part
        </label>
        <span className="field-hint">
          Chargeable parts are billed to customers and need a sale price and
          customer release for billable consumption on tickets.
        </span>
        <div style={{ ...gridStyle, marginTop: "12px" }}>
          <div className="field">
            <label htmlFor={`${idPrefix}-sale_price`}>
              Sale price (₹)
              {!canEditCommercial ? (
                <span aria-hidden="true" className="field-lock">
                  {" "}
                  · Locked
                </span>
              ) : null}
            </label>
            <input
              id={`${idPrefix}-sale_price`}
              name="sale_price"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={values.sale_price}
              onChange={(event) =>
                setFieldValue("sale_price", event.target.value)
              }
              disabled={!canEditCommercial}
              aria-invalid={Boolean(saleError)}
              aria-describedby={
                saleError
                  ? `${idPrefix}-sale_price-error`
                  : `${idPrefix}-sale_price-hint`
              }
            />
            {saleError ? (
              <span
                className="field-error"
                id={`${idPrefix}-sale_price-error`}
                role="alert"
              >
                {saleError}
              </span>
            ) : (
              <span
                className="field-hint"
                id={`${idPrefix}-sale_price-hint`}
              >
                Chargeable parts need a sale price above ₹0. Non-chargeable
                parts have ₹0 sale price.
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-gst_rate_percent`}>GST rate (%)</label>
            <input
              id={`${idPrefix}-gst_rate_percent`}
              name="gst_rate_percent"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="18"
              value={values.gst_rate_percent}
              onChange={(event) =>
                setFieldValue("gst_rate_percent", event.target.value)
              }
              disabled={!canEditCommercial}
              aria-invalid={Boolean(gstError)}
              aria-describedby={
                gstError
                  ? `${idPrefix}-gst_rate_percent-error`
                  : `${idPrefix}-gst_rate_percent-hint`
              }
            />
            {gstError ? (
              <span
                className="field-error"
                id={`${idPrefix}-gst_rate_percent-error`}
                role="alert"
              >
                {gstError}
              </span>
            ) : (
              <span
                className="field-hint"
                id={`${idPrefix}-gst_rate_percent-hint`}
              >
                Enter 18 for 18%. Up to 2 decimal places.
              </span>
            )}
          </div>

          <div className="field">
            <label htmlFor={`${idPrefix}-hsn_sac`}>HSN/SAC</label>
            <input
              id={`${idPrefix}-hsn_sac`}
              name="hsn_sac"
              maxLength={20}
              value={values.hsn_sac}
              onChange={(event) =>
                setFieldValue("hsn_sac", event.target.value)
              }
              disabled={!canEditCommercial}
              aria-invalid={Boolean(hsnError)}
              aria-describedby={
                hsnError ? `${idPrefix}-hsn_sac-error` : undefined
              }
            />
            {hsnError ? (
              <span
                className="field-error"
                id={`${idPrefix}-hsn_sac-error`}
                role="alert"
              >
                {hsnError}
              </span>
            ) : null}
          </div>

          {canViewCost ? (
            <div className="field">
              <label htmlFor={`${idPrefix}-cost_price`}>Cost price (₹)</label>
              <input
                id={`${idPrefix}-cost_price`}
                name="cost_price"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="Not set"
                value={values.cost_price}
                onChange={(event) =>
                  setFieldValue("cost_price", event.target.value)
                }
                disabled={!canEditCommercial}
                aria-invalid={Boolean(costError)}
                aria-describedby={
                  costError
                    ? `${idPrefix}-cost_price-error`
                    : `${idPrefix}-cost_price-hint`
                }
              />
              {costError ? (
                <span
                  className="field-error"
                  id={`${idPrefix}-cost_price-error`}
                  role="alert"
                >
                  {costError}
                </span>
              ) : (
                <span
                  className="field-hint"
                  id={`${idPrefix}-cost_price-hint`}
                >
                  Used for stock valuation reports; not shown on customer
                  documents. Leave blank for “Not set”.
                </span>
              )}
            </div>
          ) : null}
        </div>
        {!canEditCommercial ? (
          <p className="field-hint">
            Only master-data or system admins can edit commercial pricing.
            Your role can update stock fields.
          </p>
        ) : null}
        {mode === "edit" ? (
          <p className="field-hint">
            Existing quotations and transactions keep their captured prices.
          </p>
        ) : null}
      </section>

      <section className="form-section">
        <h3 className="form-section-title">Stock rules</h3>
        <div style={gridStyle}>
          <div className="field">
            <label htmlFor={`${idPrefix}-minimum`}>Minimum level</label>
            <input
              id={`${idPrefix}-minimum`}
              name="minimum_level"
              type="number"
              min="0"
              step="0.001"
              value={values.minimum_level}
              aria-invalid={Boolean(minimumError)}
              aria-describedby={
                minimumError ? `${idPrefix}-minimum-error` : undefined
              }
              onChange={(event) =>
                setFieldValue("minimum_level", event.target.value)
              }
            />
            {minimumError ? (
              <span
                className="field-error"
                id={`${idPrefix}-minimum-error`}
                role="alert"
              >
                {minimumError}
              </span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-location`}>Default location</label>
            <select
              id={`${idPrefix}-location`}
              name="default_location_id"
              value={values.default_location_id}
              aria-invalid={Boolean(locationError)}
              aria-describedby={
                locationError ? `${idPrefix}-location-error` : undefined
              }
              onChange={(event) =>
                setFieldValue("default_location_id", event.target.value)
              }
            >
              <option value="">No default location</option>
              {selectable.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.code} · {location.name}
                  {location.active ? "" : " (inactive)"}
                </option>
              ))}
            </select>
            <Link className="inline-link" href="/inventory/locations">
              Manage locations
            </Link>
            {locationError ? (
              <span
                className="field-error"
                id={`${idPrefix}-location-error`}
                role="alert"
              >
                {locationError}
              </span>
            ) : null}
            {mode === "edit" ? (
              <span className="field-hint">
                Only movements without an explicit location move to the new
                default; existing located stock stays.
              </span>
            ) : null}
          </div>
        </div>
        <p className="field-hint">
          The global minimum is the fallback for every location without an
          override. Leave it blank to mark stock as “No minimum set”.
        </p>
        {locationMinimumsError ? (
          <span
            className="field-error"
            id={`${idPrefix}-location-minimums-error`}
            role="alert"
          >
            {locationMinimumsError}
          </span>
        ) : null}
        {minimumTargets.length > 0 ? (
          <details className="minimum-overrides">
            <summary>
              Per-location minimums
              {overrideCount > 0
                ? ` (${overrideCount} override${overrideCount === 1 ? "" : "s"})`
                : " (optional)"}
            </summary>
            <p className="field-hint">
              Set a threshold for locations that need their own reorder point
              (for example an engineer van). Leave a location blank to use the
              global fallback, or clear an existing override. Only active
              locations are evaluated; inactive thresholds are retained for
              history.
            </p>
            <div className="minimum-overrides-list">
              {minimumTargets.map(({ location, override, inactiveOverride }) => {
                const inputId = `${idPrefix}-location-min-${location.id}`;
                const hintId = `${inputId}-hint`;
                return (
                  <div className="field" key={location.id}>
                    <label htmlFor={inputId}>
                      {location.code} · {location.name}
                      {!location.active ? " (inactive)" : ""}
                    </label>
                    <input
                      id={inputId}
                      name={locationMinimumFieldName(location.id)}
                      type="number"
                      min="0"
                      max="1000000"
                      step="0.001"
                      value={values.location_minimums[location.id] ?? ""}
                      onChange={(event) =>
                        updateLocationMinimum(location.id, event.target.value)
                      }
                      placeholder={
                        material?.minimum_level !== null &&
                        material?.minimum_level !== undefined
                          ? `Use global (${material.minimum_level})`
                          : "Use global minimum"
                      }
                      aria-describedby={hintId}
                    />
                    <span className="field-hint" id={hintId}>
                      {inactiveOverride
                        ? "Inactive location — retained for history and excluded from evaluation. Leave unchanged or clear to remove."
                        : override !== null
                          ? `Location override ${override} ${material?.unit ?? ""}; leave blank to clear.`
                          : material?.minimum_level !== null &&
                              material?.minimum_level !== undefined
                            ? `Blank uses global minimum ${material.minimum_level} ${material?.unit ?? ""}.`
                            : "Blank uses the global minimum (currently not set)."}
                    </span>
                  </div>
                );
              })}
            </div>
          </details>
        ) : null}
      </section>

      <section className="form-section">
        <h3 className="form-section-title">Description &amp; image</h3>
        <div className="field">
          <label htmlFor={`${idPrefix}-description`}>Description</label>
          <textarea
            id={`${idPrefix}-description`}
            name="description"
            rows={3}
            maxLength={2000}
            value={values.description}
            aria-invalid={Boolean(descriptionError)}
            aria-describedby={
              descriptionError ? `${idPrefix}-description-error` : undefined
            }
            onChange={(event) =>
              setFieldValue("description", event.target.value)
            }
          />
          {descriptionError ? (
            <span
              className="field-error"
              id={`${idPrefix}-description-error`}
              role="alert"
            >
              {descriptionError}
            </span>
          ) : null}
        </div>
        {material && serialisedLocked ? (
          <>
            <input
              type="hidden"
              name="serialised"
              value={values.serialised ? "true" : "false"}
            />
            <label className="field-check">
              <input
                id={`${idPrefix}-serialised`}
                type="checkbox"
                checked={values.serialised}
                disabled
                readOnly
              />
              Serialised part
              <span aria-hidden="true" className="field-lock">
                {" "}
                · Locked
              </span>
            </label>
            <span className="field-hint">
              Serial tracking cannot change while stock, holds or pending
              movements exist. Resolve items first.
            </span>
          </>
        ) : (
          <label className="field-check">
            <input
              id={`${idPrefix}-serialised`}
              type="checkbox"
              name="serialised"
              checked={values.serialised}
              aria-invalid={Boolean(serialisedError)}
              aria-describedby={
                serialisedError ? `${idPrefix}-serialised-error` : undefined
              }
              onChange={(event) =>
                setFieldValue("serialised", event.target.checked)
              }
            />
            Serialised part (every movement needs a serial)
          </label>
        )}
        {serialisedError ? (
          <span
            className="field-error"
            id={`${idPrefix}-serialised-error`}
            role="alert"
          >
            {serialisedError}
          </span>
        ) : null}
        <div className="field" style={{ marginTop: "12px" }}>
          <label htmlFor={`${idPrefix}-image`}>Image</label>
          <input
            id={`${idPrefix}-image`}
            name="image"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-invalid={Boolean(imageError)}
            aria-describedby={
              imageError ? `${idPrefix}-image-error` : undefined
            }
          />
          <span className="field-hint">
            JPEG, PNG or WebP up to 5 MB.
            {material?.has_image
              ? " Uploading replaces the current image."
              : ""}
          </span>
          {imageError ? (
            <span
              className="field-error"
              id={`${idPrefix}-image-error`}
              role="alert"
            >
              {imageError}
            </span>
          ) : null}
        </div>
      </section>

      <div className="form-actions">
        <SubmitButton label={submitLabel} pending={pending} />
      </div>
    </form>
  );
}

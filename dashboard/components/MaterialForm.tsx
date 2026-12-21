"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useFormStatus } from "react-dom";

import type {
  MaterialLocationMinimum,
  MaterialMaster,
  StockLocation,
} from "@/domain/types";
import {
  locationMinimumFieldName,
  locationMinimumTargets,
} from "@/lib/material-minimums";
import {
  basisPointsToPercentInput,
  paiseToRupeeInput,
  validateMaterialPricing,
  type MaterialPricingErrors,
} from "@/lib/material-pricing";

const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
  gap: "12px",
  marginBottom: "12px",
};

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn btn-primary" type="submit" disabled={pending}>
      {pending ? "Saving…" : label}
    </button>
  );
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
  action: (formData: FormData) => void | Promise<void>;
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
  const [chargeable, setChargeable] = useState(material?.chargeable ?? false);
  const [salePrice, setSalePrice] = useState(
    material?.price_visible === false
      ? ""
      : paiseToRupeeInput(material?.unit_price_minor),
  );
  const [costPrice, setCostPrice] = useState(
    canViewCost ? paiseToRupeeInput(material?.cost_price_minor) : "",
  );
  const [gstPercent, setGstPercent] = useState(
    material?.price_visible === false
      ? ""
      : basisPointsToPercentInput(material?.gst_rate_bp),
  );
  const [hsnSac, setHsnSac] = useState(material?.hsn_sac ?? "");
  const [errors, setErrors] = useState<MaterialPricingErrors>({});

  const selectable = locations.filter(
    (location) =>
      location.active || location.id === material?.default_location_id,
  );
  const minimumTargets = locationMinimumTargets(locations, locationMinimums);
  const overrideCount = minimumTargets.filter(
    (target) => target.override !== null,
  ).length;

  function clearError(field: keyof MaterialPricingErrors) {
    setErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // DEC-02: stock-only roles omit commercial fields entirely; the server
    // action and backend reject forged commercial edits independently.
    if (!canEditCommercial) return;
    const result = validateMaterialPricing({
      chargeable,
      salePrice,
      costPrice,
      gstPercent,
      hsnSac,
      includeCost: canViewCost,
    });
    if (result.values === null) {
      event.preventDefault();
      setErrors(result.errors);
      const first = Object.keys(result.errors)[0];
      if (first) {
        document.getElementById(`${idPrefix}-${first}`)?.focus();
      }
      return;
    }
    setErrors({});
  }

  return (
    <form action={action} onSubmit={handleSubmit}>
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

      <section className="form-section">
        <h3 className="form-section-title">Identity</h3>
        <div style={gridStyle}>
          {material ? (
            <div className="field">
              <label htmlFor={`${idPrefix}-code`}>Code</label>
              <input id={`${idPrefix}-code`} value={material.code} disabled />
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
              />
            </div>
          )}
          <div className="field">
            <label htmlFor={`${idPrefix}-name`}>Name</label>
            <input
              id={`${idPrefix}-name`}
              name="name"
              required
              maxLength={200}
              defaultValue={material?.name ?? ""}
            />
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
              <input type="hidden" name="unit" value={material.unit} />
            ) : null}
            <input
              id={`${idPrefix}-unit`}
              name={material && unitLocked ? undefined : "unit"}
              required
              maxLength={20}
              disabled={material && unitLocked ? true : false}
              defaultValue={material?.unit ?? ""}
              aria-describedby={
                material && unitLocked ? `${idPrefix}-unit-hint` : undefined
              }
            />
            {material && unitLocked ? (
              <span className="field-hint" id={`${idPrefix}-unit-hint`}>
                Unit cannot change because stock or ledger history exists for
                this material. Create a new material if the unit is different.
              </span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-category`}>Category</label>
            <input
              id={`${idPrefix}-category`}
              name="category"
              maxLength={80}
              defaultValue={material?.category ?? ""}
            />
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-part`}>Part number</label>
            <input
              id={`${idPrefix}-part`}
              name="part_number"
              maxLength={80}
              defaultValue={material?.part_number ?? ""}
            />
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-barcode`}>Barcode</label>
            <input
              id={`${idPrefix}-barcode`}
              name="barcode"
              maxLength={80}
              defaultValue={material?.barcode ?? ""}
            />
          </div>
        </div>
      </section>

      <section className="form-section">
        <h3 className="form-section-title">Pricing &amp; tax</h3>
        <label className="field-check">
          <input
            type="checkbox"
            name="chargeable"
            checked={chargeable}
            disabled={!canEditCommercial}
            onChange={(event) => {
              setChargeable(event.target.checked);
              clearError("sale_price");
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
              value={salePrice}
              onChange={(event) => {
                setSalePrice(event.target.value);
                clearError("sale_price");
              }}
              disabled={!canEditCommercial}
              aria-invalid={Boolean(errors.sale_price)}
              aria-describedby={
                errors.sale_price
                  ? `${idPrefix}-sale_price-error`
                  : `${idPrefix}-sale_price-hint`
              }
            />
            {errors.sale_price ? (
              <span
                className="field-error"
                id={`${idPrefix}-sale_price-error`}
                role="alert"
              >
                {errors.sale_price}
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
              value={gstPercent}
              onChange={(event) => {
                setGstPercent(event.target.value);
                clearError("gst_rate_percent");
              }}
              disabled={!canEditCommercial}
              aria-invalid={Boolean(errors.gst_rate_percent)}
              aria-describedby={
                errors.gst_rate_percent
                  ? `${idPrefix}-gst_rate_percent-error`
                  : `${idPrefix}-gst_rate_percent-hint`
              }
            />
            {errors.gst_rate_percent ? (
              <span
                className="field-error"
                id={`${idPrefix}-gst_rate_percent-error`}
                role="alert"
              >
                {errors.gst_rate_percent}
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
              value={hsnSac}
              onChange={(event) => {
                setHsnSac(event.target.value);
                clearError("hsn_sac");
              }}
              disabled={!canEditCommercial}
              aria-invalid={Boolean(errors.hsn_sac)}
              aria-describedby={
                errors.hsn_sac ? `${idPrefix}-hsn_sac-error` : undefined
              }
            />
            {errors.hsn_sac ? (
              <span
                className="field-error"
                id={`${idPrefix}-hsn_sac-error`}
                role="alert"
              >
                {errors.hsn_sac}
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
                value={costPrice}
                onChange={(event) => {
                  setCostPrice(event.target.value);
                  clearError("cost_price");
                }}
                disabled={!canEditCommercial}
                aria-invalid={Boolean(errors.cost_price)}
                aria-describedby={
                  errors.cost_price
                    ? `${idPrefix}-cost_price-error`
                    : `${idPrefix}-cost_price-hint`
                }
              />
              {errors.cost_price ? (
                <span
                  className="field-error"
                  id={`${idPrefix}-cost_price-error`}
                  role="alert"
                >
                  {errors.cost_price}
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
              defaultValue={material?.minimum_level ?? ""}
            />
          </div>
          <div className="field">
            <label htmlFor={`${idPrefix}-location`}>Default location</label>
            <select
              id={`${idPrefix}-location`}
              name="default_location_id"
              defaultValue={material?.default_location_id ?? ""}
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
                      defaultValue={override === null ? "" : String(override)}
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
            defaultValue={material?.description ?? ""}
          />
        </div>
        {material && serialisedLocked ? (
          <>
            <input
              type="hidden"
              name="serialised"
              value={material.serialised ? "true" : "false"}
            />
            <label className="field-check">
              <input
                type="checkbox"
                checked={material.serialised}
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
              type="checkbox"
              name="serialised"
              defaultChecked={material?.serialised ?? false}
            />
            Serialised part (every movement needs a serial)
          </label>
        )}
        <div className="field" style={{ marginTop: "12px" }}>
          <label htmlFor={`${idPrefix}-image`}>Image</label>
          <input
            id={`${idPrefix}-image`}
            name="image"
            type="file"
            accept="image/jpeg,image/png,image/webp"
          />
          <span className="field-hint">
            JPEG, PNG or WebP up to 5 MB.
            {material?.has_image
              ? " Uploading replaces the current image."
              : ""}
          </span>
        </div>
      </section>

      <div className="form-actions">
        <SubmitButton label={submitLabel} />
      </div>
    </form>
  );
}

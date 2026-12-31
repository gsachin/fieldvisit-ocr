"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useState,
  useTransition,
  type FormEvent,
} from "react";

import {
  createAdjustmentAction,
  createOpeningStockAction,
} from "@/app/(app)/inventory/new/actions";
import { Panel } from "@/components/ui/Panel";
import type {
  Availability,
  MaterialMaster,
  StockLocation,
} from "@/domain/types";
import { formatDateTime } from "@/lib/format";
import {
  ADJUSTMENT_REASON_PRESETS,
  INITIAL_STOCK_MOVEMENT_STATE,
  OPENING_REASON_MAX,
  OPENING_REASON_PRESETS,
  STOCK_REASON_MAX,
  adjustmentDirection,
  movementKindLabel,
  parseStockQuantity,
  projectedStockOnHand,
  signedMovementQuantity,
  validateAdjustment,
  validateOpeningStock,
  type MovementKind,
  type StockMovementErrors,
  type StockMovementField,
} from "@/lib/stock-movement";

function fieldId(field: StockMovementField): string {
  switch (field) {
    case "location_id":
      return "stock-location";
    case "quantity":
      return "stock-quantity";
    case "condition":
      return "stock-condition";
    case "reason":
      return "stock-reason";
    case "part_serial":
      return "stock-serial";
    case "received_cost_price_minor":
      return "stock-cost";
    default:
      return "stock-form";
  }
}

const KIND_OPTIONS: {
  kind: MovementKind;
  description: string;
}[] = [
  {
    kind: "opening",
    description:
      "First stock at a location. Posts immediately once per material and location.",
  },
  {
    kind: "adjustment_increase",
    description:
      "Add stock after a count or correction. Creates a proposed movement for a second approver.",
  },
  {
    kind: "adjustment_decrease",
    description:
      "Remove stock after a count or correction. Creates a proposed movement for a second approver.",
  },
];

export function StockMovementForm({
  material,
  locations,
  availabilityRows,
  asOf,
  canPostOpening,
  canViewCost,
  initialLocationId,
  initialKind,
  locationWarning,
  initialQuantity = "",
  initialReason = "",
  initialPartSerial = "",
}: {
  material: MaterialMaster;
  locations: StockLocation[];
  availabilityRows: Availability[];
  asOf: string;
  canPostOpening: boolean;
  canViewCost: boolean;
  initialLocationId: string;
  initialKind: MovementKind;
  locationWarning?: string | null;
  initialQuantity?: string;
  initialReason?: string;
  initialPartSerial?: string;
}) {
  const router = useRouter();
  const startingKind: MovementKind =
    initialKind === "opening" && !canPostOpening
      ? "adjustment_increase"
      : initialKind;
  const [kind, setKind] = useState<MovementKind>(startingKind);
  const [openingState, openingFormAction, openingPending] = useActionState(
    createOpeningStockAction,
    INITIAL_STOCK_MOVEMENT_STATE,
  );
  const [adjustmentState, adjustmentFormAction, adjustmentPending] =
    useActionState(createAdjustmentAction, INITIAL_STOCK_MOVEMENT_STATE);
  const [locationId, setLocationId] = useState(initialLocationId);
  const [quantity, setQuantity] = useState(initialQuantity);
  const [condition, setCondition] = useState(
    startingKind === "adjustment_decrease" ? "used" : "new",
  );
  const [conditionTouched, setConditionTouched] = useState(false);
  const [reason, setReason] = useState(initialReason);
  const [partSerial, setPartSerial] = useState(initialPartSerial);
  const [costPrice, setCostPrice] = useState("");
  const [errors, setErrors] = useState<StockMovementErrors>({});
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [isRefreshing, startTransition] = useTransition();

  const isOpening = kind === "opening";
  const direction = adjustmentDirection(kind);
  const activeState = isOpening ? openingState : adjustmentState;
  const state = activeState.kind === kind ? activeState : null;
  const pending = openingPending || adjustmentPending;

  // STOCK_CHANGED: re-fetch the server page while keeping the entered values
  // so the impact preview shows the current figures before re-confirming.
  useEffect(() => {
    if (state?.code === "STOCK_CHANGED") {
      router.refresh();
    }
  }, [state, router]);

  const selectedRow = availabilityRows.find(
    (row) => row.location_id === locationId,
  );
  const currentOnHand = selectedRow?.on_hand ?? 0;
  const currentProposed = selectedRow?.proposed ?? 0;
  const currentHeld = selectedRow?.held ?? 0;
  const currentAvailable = selectedRow?.available ?? 0;
  const parsedQuantity = parseStockQuantity(quantity);
  const signedQuantity =
    parsedQuantity.ok && (isOpening || direction !== null)
      ? signedMovementQuantity(kind, parsedQuantity.value)
      : null;
  const projectedOnHand =
    signedQuantity === null
      ? null
      : projectedStockOnHand(currentOnHand, signedQuantity);
  const activeLocations = locations.filter((location) => location.active);
  const selectedLocation = activeLocations.find(
    (location) => location.id === locationId,
  );
  const reasonPresets = isOpening
    ? OPENING_REASON_PRESETS
    : ADJUSTMENT_REASON_PRESETS;
  const reasonMax = isOpening
    ? OPENING_REASON_MAX
    : STOCK_REASON_MAX;

  function clearError(field: StockMovementField) {
    setErrors((previous) => {
      if (!previous[field]) return previous;
      const next = { ...previous };
      delete next[field];
      return next;
    });
  }

  function selectKind(next: MovementKind) {
    if (next === "opening" && !canPostOpening) return;
    setKind(next);
    setErrors({});
    if (!conditionTouched) {
      setCondition(next === "adjustment_decrease" ? "used" : "new");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const validation = isOpening
      ? validateOpeningStock({
          materialId: material.id,
          locationId,
          quantity,
          condition,
          reason,
          partSerial,
          costPrice,
          materialSerialised: material.serialised,
          includeCost: canViewCost,
        })
      : validateAdjustment({
          materialId: material.id,
          locationId,
          direction: direction ?? "increase",
          quantity,
          condition,
          reason,
          partSerial,
        });
    if (validation.values === null) {
      event.preventDefault();
      setErrors(validation.errors);
      const firstField = Object.keys(validation.errors)[0] as
        | StockMovementField
        | undefined;
      if (firstField) {
        document.getElementById(fieldId(firstField))?.focus();
      }
      return;
    }
    setErrors({});
  }

  return (
    <div>
      {state?.error ? (
        <div className="banner banner-error" role="alert">
          {state.error}{" "}
          {state.code === "OPENING_STOCK_ALREADY_POSTED" ? (
            <Link
              className="inline-link"
              href={`/inventory/materials/${material.id}`}
            >
              View material stock
            </Link>
          ) : null}
          {state.code === "STOCK_CHANGED" ? (
            <Link
              className="inline-link"
              href={`/inventory/new?material_id=${material.id}${
                locationId ? `&location_id=${locationId}` : ""
              }&kind=${kind}`}
            >
              Reload form
            </Link>
          ) : null}
        </div>
      ) : null}

      <form
        action={isOpening ? openingFormAction : adjustmentFormAction}
        onSubmit={handleSubmit}
        id="stock-form"
      >
        <input type="hidden" name="materialId" value={material.id} />
        <input type="hidden" name="locationId" value={locationId} />
        <input type="hidden" name="movementKind" value={kind} />
        <input
          type="hidden"
          name="materialSerialised"
          value={material.serialised ? "true" : "false"}
        />
        <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
        <input
          type="hidden"
          name="expected_on_hand"
          value={String(currentOnHand)}
        />
        <input
          type="hidden"
          name="expected_proposed"
          value={String(currentProposed)}
        />
        <input
          type="hidden"
          name="expected_held"
          value={String(currentHeld)}
        />

        <div className="case-grid">
          <div className="case-main">
            <Panel title="Stock movement">
              <div className="field-group" style={{ marginBottom: "14px" }}>
                <strong style={{ fontSize: "13px" }}>Movement kind</strong>
                <div
                  role="radiogroup"
                  aria-label="Movement kind"
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "6px",
                  }}
                >
                  {KIND_OPTIONS.map((option) => {
                    const disabled =
                      pending ||
                      (option.kind === "opening" && !canPostOpening);
                    return (
                      <label
                        key={option.kind}
                        className="field-check"
                        style={{
                          alignItems: "flex-start",
                          flexDirection: "column",
                          gap: "2px",
                        }}
                      >
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "8px",
                          }}
                        >
                          <input
                            type="radio"
                            name="movementKindUi"
                            value={option.kind}
                            checked={kind === option.kind}
                            disabled={disabled}
                            onChange={() => selectKind(option.kind)}
                          />
                          {movementKindLabel(option.kind)}
                        </span>
                        <span className="field-hint">
                          {option.description}{" "}
                          {option.kind === "opening" && !canPostOpening
                            ? "Only inventory users or system admins can post opening stock."
                            : ""}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="field">
                <label htmlFor="stock-location">Location</label>
                <select
                  id="stock-location"
                  name="location_id"
                  value={locationId}
                  onChange={(event) => {
                    setLocationId(event.target.value);
                    clearError("location_id");
                  }}
                  aria-invalid={Boolean(errors.location_id)}
                  aria-describedby={
                    errors.location_id
                      ? "stock-location-error"
                      : "stock-location-hint"
                  }
                >
                  <option value="">Choose an active location</option>
                  {activeLocations.map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.code} · {location.name} · {location.kind}
                    </option>
                  ))}
                </select>
                {errors.location_id ? (
                  <span
                    className="field-error"
                    id="stock-location-error"
                    role="alert"
                  >
                    {errors.location_id}
                  </span>
                ) : (
                  <span className="field-hint" id="stock-location-hint">
                    Only active locations are listed.{" "}
                    <Link className="inline-link" href="/inventory/locations">
                      Manage locations
                    </Link>
                  </span>
                )}
                {locationWarning ? (
                  <span className="banner banner-warn" role="status">
                    {locationWarning}
                  </span>
                ) : null}
              </div>

              <div style={gridStyle}>
                <div className="field">
                  <label htmlFor="stock-quantity">
                    Quantity ({material.unit})
                  </label>
                  <input
                    id="stock-quantity"
                    name="quantity"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0"
                    value={quantity}
                    onChange={(event) => {
                      setQuantity(event.target.value);
                      clearError("quantity");
                    }}
                    aria-invalid={Boolean(errors.quantity)}
                    aria-describedby={
                      errors.quantity
                        ? "stock-quantity-error"
                        : "stock-quantity-hint"
                    }
                  />
                  {errors.quantity ? (
                    <span
                      className="field-error"
                      id="stock-quantity-error"
                      role="alert"
                    >
                      {errors.quantity}
                    </span>
                  ) : (
                    <span className="field-hint" id="stock-quantity-hint">
                      Positive number up to 1,000,000 {material.unit}.
                    </span>
                  )}
                </div>

                <div className="field">
                  <label htmlFor="stock-condition">Condition</label>
                  <select
                    id="stock-condition"
                    name="condition"
                    value={condition}
                    onChange={(event) => {
                      setCondition(event.target.value);
                      setConditionTouched(true);
                      clearError("condition");
                    }}
                  >
                    <option value="new">New</option>
                    <option value="used">Used</option>
                  </select>
                  <span className="field-hint">
                    {isOpening
                      ? "Stock condition recorded on the ledger row."
                      : "Defaults follow the direction; choose explicitly if the count differs."}
                  </span>
                </div>
              </div>

              {material.serialised ? (
                <div className="field">
                  <label htmlFor="stock-serial">
                    {isOpening
                      ? "Serial number"
                      : "Serial number (optional for adjustments)"}
                  </label>
                  <input
                    id="stock-serial"
                    name="part_serial"
                    maxLength={120}
                    value={partSerial}
                    onChange={(event) => {
                      setPartSerial(event.target.value);
                      clearError("part_serial");
                    }}
                    aria-invalid={Boolean(errors.part_serial)}
                    aria-describedby={
                      errors.part_serial
                        ? "stock-serial-error"
                        : "stock-serial-hint"
                    }
                  />
                  {errors.part_serial ? (
                    <span
                      className="field-error"
                      id="stock-serial-error"
                      role="alert"
                    >
                      {errors.part_serial}
                    </span>
                  ) : (
                    <span className="field-hint" id="stock-serial-hint">
                      {isOpening
                        ? "This part is serialised; enter the single serial for this opening line."
                        : "Adjustments may cover a bulk quantity; enter a serial only when one applies."}
                    </span>
                  )}
                </div>
              ) : null}

              {isOpening && canViewCost ? (
                <div className="field">
                  <label htmlFor="stock-cost">
                    Received cost price (₹)
                  </label>
                  <input
                    id="stock-cost"
                    name="cost_price"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="Not set"
                    value={costPrice}
                    onChange={(event) => {
                      setCostPrice(event.target.value);
                      clearError("received_cost_price_minor");
                    }}
                    aria-invalid={Boolean(errors.received_cost_price_minor)}
                    aria-describedby={
                      errors.received_cost_price_minor
                        ? "stock-cost-error"
                        : "stock-cost-hint"
                    }
                  />
                  {errors.received_cost_price_minor ? (
                    <span
                      className="field-error"
                      id="stock-cost-error"
                      role="alert"
                    >
                      {errors.received_cost_price_minor}
                    </span>
                  ) : (
                    <span className="field-hint" id="stock-cost-hint">
                      Optional cost snapshot for stock valuation; not shown to
                      inventory users or on customer documents.
                    </span>
                  )}
                </div>
              ) : null}

              <div className="field">
                <label htmlFor="stock-reason">
                  {isOpening
                    ? "Reason for opening stock"
                    : direction === "decrease"
                      ? "Reason for decrease"
                      : "Reason for increase"}
                </label>
                <div className="chip-row">
                  {reasonPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      className={`chip ${
                        reason === preset ? "chip-active" : ""
                      }`}
                      onClick={() => {
                        setReason(preset);
                        clearError("reason");
                      }}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  id="stock-reason"
                  name="reason"
                  rows={3}
                  maxLength={reasonMax}
                  value={reason}
                  onChange={(event) => {
                    setReason(event.target.value);
                    clearError("reason");
                  }}
                  aria-invalid={Boolean(errors.reason)}
                  aria-describedby={
                    errors.reason ? "stock-reason-error" : "stock-reason-hint"
                  }
                />
                {errors.reason ? (
                  <span
                    className="field-error"
                    id="stock-reason-error"
                    role="alert"
                  >
                    {errors.reason}
                  </span>
                ) : (
                  <span className="field-hint" id="stock-reason-hint">
                    10–500 characters. Required for every opening and
                    adjustment to keep the audit record clear.{" "}
                    {reason.trim().length}/{reasonMax}
                  </span>
                )}
              </div>

              <div className="form-actions">
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={pending}
                >
                  {pending
                    ? isOpening
                      ? "Recording…"
                      : "Submitting…"
                    : isOpening
                      ? "Record opening stock"
                      : direction === "decrease"
                        ? "Submit decrease for approval"
                        : "Submit increase for approval"}
                </button>
                <Link className="btn" href="/inventory">
                  Cancel
                </Link>
              </div>
            </Panel>
          </div>

          <aside className="case-side">
            <Panel
              title="Impact preview"
              aside={<span className="panel-aside">as of {formatDateTime(asOf)}</span>}
            >
              {selectedLocation ? (
                <>
                  <dl className="kv">
                    <div>
                      <dt>Location</dt>
                      <dd>
                        {selectedLocation.code} · {selectedLocation.name}
                      </dd>
                    </div>
                    <div>
                      <dt>Current on hand</dt>
                      <dd className="mono">
                        {currentOnHand} {material.unit}
                      </dd>
                    </div>
                    <div>
                      <dt>Proposed</dt>
                      <dd className="mono">
                        {currentProposed} {material.unit}
                      </dd>
                    </div>
                    <div>
                      <dt>Held</dt>
                      <dd className="mono">
                        {currentHeld} {material.unit}
                      </dd>
                    </div>
                    <div>
                      <dt>Available</dt>
                      <dd className="mono">
                        {currentAvailable} {material.unit}
                      </dd>
                    </div>
                    <div>
                      <dt>{isOpening ? "Opening quantity" : "Adjustment"}</dt>
                      <dd className="mono">
                        {signedQuantity === null
                          ? "—"
                          : `${signedQuantity > 0 ? "+" : ""}${signedQuantity} ${material.unit}`}
                      </dd>
                    </div>
                    <div>
                      <dt>Projected on hand</dt>
                      <dd className="mono">
                        {projectedOnHand === null
                          ? "—"
                          : `${projectedOnHand} ${material.unit}`}
                      </dd>
                    </div>
                  </dl>
                  {projectedOnHand !== null && projectedOnHand < 0 ? (
                    <div className="banner banner-warn" role="status">
                      {isOpening
                        ? "Projected on hand is negative. Increase the opening quantity or review existing negative stock before submitting."
                        : "Projected on hand is negative. Approval would be blocked until stock is available; reduce the quantity or add stock first."}
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="muted">
                  Choose a location to preview the current stock and projected
                  on hand.
                </p>
              )}
              <div className="form-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    startTransition(() => {
                      router.refresh();
                    })
                  }
                  disabled={isRefreshing}
                >
                  {isRefreshing ? "Refreshing…" : "Refresh preview"}
                </button>
              </div>
              <p className="field-hint">
                {isOpening
                  ? "Opening stock posts immediately and is audited. It can be recorded once per material and location, and never needs a customer release."
                  : "Adjustments always create a proposed movement. Stock changes only after a different inventory approver approves it; you cannot approve your own proposal. Adjustments never need a customer release."}
              </p>
            </Panel>
          </aside>
        </div>
      </form>
    </div>
  );
}

const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
  gap: "12px",
  marginBottom: "12px",
};

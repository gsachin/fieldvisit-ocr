"use client";

import Link from "next/link";
import { useActionState, useRef, useState, type FormEvent } from "react";
import { useFormStatus } from "react-dom";

import { dispatchTransferAction } from "@/app/(app)/inventory/transfers/new/actions";
import type {
  Availability,
  MaterialMaster,
  StockLocation,
} from "@/domain/types";
import {
  INITIAL_TRANSFER_ACTION_STATE,
  TRANSFER_REASON_MAX,
  TRANSFER_REASON_MIN,
  formatTransferQuantity,
  formatUnitQuantities,
  parseSerialInput,
  resolveTransferLinePreview,
  resolveTransferMaterialShortfalls,
  validateTransferDraft,
  type TransferLinePreview,
} from "@/lib/transfers";
import { parseStockQuantity } from "@/lib/stock-movement";

interface WizardLine {
  key: string;
  materialId: string;
  quantity: string;
  condition: "new" | "used";
  serials: string;
}

function normalizeBarcode(raw: string): string {
  return raw.replace(/[\s-]+/g, "").trim().toUpperCase();
}

function PendingButton({
  label,
  disabled = false,
}: {
  label: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      className="btn btn-primary"
      disabled={pending || disabled}
    >
      {pending ? "Dispatching…" : label}
    </button>
  );
}

export function TransferWizard({
  locations,
  materials,
  availability,
  previewAsOf,
}: {
  locations: StockLocation[];
  materials: MaterialMaster[];
  availability: Availability[];
  previewAsOf: string;
}) {
  const [state, formAction] = useActionState(
    dispatchTransferAction,
    INITIAL_TRANSFER_ACTION_STATE,
  );
  const [sourceId, setSourceId] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [reason, setReason] = useState("");
  const [lines, setLines] = useState<WizardLine[]>([]);
  const [scanValue, setScanValue] = useState("");
  const [scanError, setScanError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const dialogRef = useRef<HTMLDialogElement>(null);
  const confirmedRef = useRef(false);

  const materialById = new Map(materials.map((material) => [material.id, material]));
  const sourceLocation = locations.find((location) => location.id === sourceId);
  const destinationLocation = locations.find(
    (location) => location.id === destinationId,
  );
  const effectiveErrors: Record<string, string | undefined> = {
    ...state.errors,
    ...errors,
  };

  function previewFor(line: WizardLine): TransferLinePreview {
    return resolveTransferLinePreview({
      materialId: line.materialId,
      condition: line.condition,
      quantity: line.quantity,
      sourceId,
      destinationId,
      sourceCode: sourceLocation?.code ?? null,
      destinationCode: destinationLocation?.code ?? null,
      materialUnit: materialById.get(line.materialId)?.unit ?? null,
      availability,
    });
  }

  const materialShortfalls = resolveTransferMaterialShortfalls({
    lines: lines.map((line) => ({
      materialId: line.materialId,
      quantity: line.quantity,
    })),
    availability,
    sourceId,
    materialUnits: Object.fromEntries(
      materials.map((material) => [material.id, material.unit]),
    ),
  });
  const hasBlockedLines = lines.some((line) => {
    const preview = previewFor(line);
    return preview.blocked || Boolean(materialShortfalls[line.materialId]);
  });
  const summaryTotals = formatUnitQuantities(
    lines.flatMap((line) => {
      const parsed = parseStockQuantity(line.quantity);
      if (!parsed.ok) return [];
      const material = materialById.get(line.materialId);
      return [{ quantity: parsed.value, unit: material?.unit ?? "units" }];
    }),
  );

  function addLine(material: MaterialMaster, quantity = "1") {
    setLines((prev) => [
      ...prev,
      {
        key: `${material.id}-${Date.now()}-${prev.length}`,
        materialId: material.id,
        quantity,
        condition: "new",
        serials: "",
      },
    ]);
  }

  function scanMaterial() {
    const cleaned = scanValue.trim();
    if (!cleaned) return;
    const canonical = normalizeBarcode(cleaned);
    const match = materials.find(
      (material) =>
        material.id === cleaned ||
        material.code.toLowerCase() === cleaned.toLowerCase() ||
        (material.barcode &&
          normalizeBarcode(material.barcode) === canonical),
    );
    if (!match) {
      setScanError(
        `No active material matches "${cleaned}". Check the barcode or search by code.`,
      );
      return;
    }
    setScanError(null);
    setScanValue("");
    const nextIndex = lines.length;
    addLine(match);
    window.setTimeout(() => {
      document.getElementById(`transfer-line-${nextIndex}-qty`)?.focus();
    }, 0);
  }

  function updateLine(index: number, patch: Partial<WizardLine>) {
    setLines((prev) =>
      prev.map((line, i) => (i === index ? { ...line, ...patch } : line)),
    );
    setErrors((prev) => {
      const next = { ...prev };
      delete next[`lines.${index}.material_id`];
      delete next[`lines.${index}.quantity`];
      delete next[`lines.${index}.serials`];
      return next;
    });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    const blockedNow = lines.some((line) => {
      const preview = previewFor(line);
      return preview.blocked || Boolean(materialShortfalls[line.materialId]);
    });
    if (blockedNow) {
      event.preventDefault();
      return;
    }
    const validation = validateTransferDraft({
      sourceId,
      destinationId,
      reason,
      lines: lines.map((line) => ({
        materialId: line.materialId,
        quantity: line.quantity,
        condition: line.condition,
        serials: line.serials,
        materialSerialised: Boolean(
          materialById.get(line.materialId)?.serialised,
        ),
      })),
    });
    if (validation.values === null) {
      event.preventDefault();
      setErrors(validation.errors);
      const firstKey = Object.keys(validation.errors)[0];
      if (firstKey === "source_location_id") {
        document.getElementById("transfer-source")?.focus();
      } else if (firstKey === "destination_location_id") {
        document.getElementById("transfer-destination")?.focus();
      } else if (firstKey === "reason") {
        document.getElementById("transfer-reason")?.focus();
      } else if (firstKey?.startsWith("lines.")) {
        const [, index, field] = firstKey.split(".");
        document
          .getElementById(
            `transfer-line-${index}-${field === "material_id" ? "material" : field === "serials" ? "serials" : "qty"}`,
          )
          ?.focus();
      }
      return;
    }
    setErrors({});
    if (!confirmedRef.current) {
      event.preventDefault();
      dialogRef.current?.showModal();
      return;
    }
    confirmedRef.current = false;
    dialogRef.current?.close();
  }

  const linesJson = JSON.stringify(
    lines.map((line) => ({
      materialId: line.materialId,
      quantity: line.quantity,
      condition: line.condition,
      serials: line.serials,
      materialSerialised: Boolean(materialById.get(line.materialId)?.serialised),
    })),
  );

  return (
    <>
      <form action={formAction} onSubmit={handleSubmit} className="decision-form">
        <input type="hidden" name="linesJson" value={linesJson} />
        <input type="hidden" name="idempotencyKey" value={idempotencyKey} />

        {state.error ? (
          <div className="banner banner-error" role="alert">
            {state.error}
          </div>
        ) : null}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "12px",
          }}
        >
          <div className="field">
            <label htmlFor="transfer-source">Source location</label>
            <select
              id="transfer-source"
              name="sourceId"
              required
              value={sourceId}
              onChange={(event) => {
                setSourceId(event.target.value);
                setErrors((prev) => ({ ...prev, source_location_id: undefined }));
              }}
              aria-invalid={Boolean(effectiveErrors.source_location_id)}
            >
              <option value="">Choose active source</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.code} · {location.name} ({location.kind})
                </option>
              ))}
            </select>
            {effectiveErrors.source_location_id ? (
              <span className="field-error" role="alert">
                {effectiveErrors.source_location_id}
              </span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="transfer-destination">Destination location</label>
            <select
              id="transfer-destination"
              name="destinationId"
              required
              value={destinationId}
              onChange={(event) => {
                setDestinationId(event.target.value);
                setErrors((prev) => ({
                  ...prev,
                  destination_location_id: undefined,
                }));
              }}
              aria-invalid={Boolean(effectiveErrors.destination_location_id)}
            >
              <option value="">Choose active destination</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.code} · {location.name} ({location.kind})
                  {location.warehouse_location_id ? " · linked warehouse" : ""}
                </option>
              ))}
            </select>
            {effectiveErrors.destination_location_id ? (
              <span className="field-error" role="alert">
                {effectiveErrors.destination_location_id}
              </span>
            ) : null}
          </div>
        </div>

        <div className="callout">
          <strong>Add transfer lines</strong>
          <p className="field-hint">
            Scan a barcode (or type a material code) and press Enter to add a
            line with quantity 1.
          </p>
          <div className="search">
            <input
              name="scan"
              value={scanValue}
              onChange={(event) => {
                setScanValue(event.target.value);
                setScanError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  scanMaterial();
                }
              }}
              placeholder="Scan barcode or type material code"
              aria-label="Scan barcode or material code to add a transfer line"
              autoFocus
            />
            <button className="btn" type="button" onClick={scanMaterial}>
              Add scanned line
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => {
                const first = materials[0];
                if (first) addLine(first);
              }}
              disabled={materials.length === 0}
            >
              Add line
            </button>
          </div>
          {scanError ? (
            <div className="banner banner-warn" role="alert">
              {scanError}
            </div>
          ) : null}
        </div>

        {lines.length === 0 ? (
          <p className="muted">
            No lines yet. Scan a material or use Add line.
          </p>
        ) : (
          <>
            <p className="field-hint">
              Stock preview as of {previewAsOf}.
            </p>
            <div className="transfer-lines">
            {lines.map((line, index) => {
              const material = materialById.get(line.materialId);
              const parsedQty = parseStockQuantity(line.quantity);
              const qty = parsedQty.ok ? parsedQty.value : 0;
              const preview = previewFor(line);
              const materialShortfall =
                materialShortfalls[line.materialId] ?? null;
              const blocked =
                preview.blocked || materialShortfall !== null;
              const serials = parseSerialInput(line.serials);
              return (
                <div className="callout" key={line.key}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
                      gap: "10px",
                    }}
                  >
                    <div className="field">
                      <label htmlFor={`transfer-line-${index}-material`}>
                        Material
                      </label>
                      <select
                        id={`transfer-line-${index}-material`}
                        value={line.materialId}
                        onChange={(event) =>
                          updateLine(index, { materialId: event.target.value })
                        }
                      >
                        {materials.map((option) => (
                          <option key={option.id} value={option.id}>
                            {option.code} · {option.name}
                            {option.serialised ? " · serialised" : ""}
                          </option>
                        ))}
                      </select>
                      {effectiveErrors[`lines.${index}.material_id`] ? (
                        <span className="field-error" role="alert">
                          {effectiveErrors[`lines.${index}.material_id`]}
                        </span>
                      ) : null}
                    </div>
                    <div className="field">
                      <label htmlFor={`transfer-line-${index}-qty`}>
                        Quantity{material ? ` (${material.unit})` : ""}
                      </label>
                      <input
                        id={`transfer-line-${index}-qty`}
                        inputMode="decimal"
                        value={line.quantity}
                        onChange={(event) =>
                          updateLine(index, { quantity: event.target.value })
                        }
                      />
                      {effectiveErrors[`lines.${index}.quantity`] ? (
                        <span className="field-error" role="alert">
                          {effectiveErrors[`lines.${index}.quantity`]}
                        </span>
                      ) : null}
                    </div>
                    <div className="field">
                      <label htmlFor={`transfer-line-${index}-condition`}>
                        Condition
                      </label>
                      <select
                        id={`transfer-line-${index}-condition`}
                        value={line.condition}
                        onChange={(event) =>
                          updateLine(index, {
                            condition:
                              event.target.value === "used" ? "used" : "new",
                          })
                        }
                      >
                        <option value="new">New</option>
                        <option value="used">Used</option>
                      </select>
                    </div>
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() =>
                        setLines((prev) => prev.filter((_, i) => i !== index))
                      }
                    >
                      Remove line
                    </button>
                  </div>
                  {material?.serialised ? (
                    <div className="field">
                      <label htmlFor={`transfer-line-${index}-serials`}>
                        Part serials (one per unit, comma or space separated)
                      </label>
                      <input
                        id={`transfer-line-${index}-serials`}
                        value={line.serials}
                        onChange={(event) =>
                          updateLine(index, { serials: event.target.value })
                        }
                        placeholder="Scan/enter serial numbers"
                      />
                      <span className="field-hint">
                        {serials.length} serial(s) entered; quantity{" "}
                        {qty > 0 ? qty : "—"}.
                      </span>
                      {effectiveErrors[`lines.${index}.serials`] ? (
                        <span className="field-error" role="alert">
                          {effectiveErrors[`lines.${index}.serials`]}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                  <div className="transfer-line-preview">
                    <p className="field-hint">
                      {preview.sourceSelected
                        ? preview.sourceHasRow
                          ? `Source ${preview.sourceLocationCode}: ${preview.condition} stock ${formatTransferQuantity(preview.sourceConditionOnHand)} ${preview.unit}, total available ${formatTransferQuantity(preview.sourceTotalAvailable)} ${preview.unit}.`
                          : `Source ${preview.sourceLocationCode}: no stock record — on hand 0 ${preview.unit}, ${preview.condition} stock 0 ${preview.unit}, total available 0 ${preview.unit}.`
                        : "Choose a source to preview."}{" "}
                      {preview.quantity !== null &&
                      !blocked &&
                      preview.sourceAfterDispatch !== null
                        ? `After dispatch: ${formatTransferQuantity(preview.sourceAfterDispatch)} ${preview.unit} ${preview.condition} stock. `
                        : null}
                      {preview.destinationSelected
                        ? preview.destinationHasRow
                          ? `Destination ${preview.destinationLocationCode}: on hand ${formatTransferQuantity(preview.destinationOnHand)} ${preview.unit} → after receipt ${
                              preview.destinationAfterReceipt !== null
                                ? `${formatTransferQuantity(preview.destinationAfterReceipt)} ${preview.unit}`
                                : "—"
                            }; ${preview.condition} stock ${formatTransferQuantity(preview.destinationConditionOnHand)} → ${
                              preview.destinationConditionAfterReceipt !== null
                                ? formatTransferQuantity(
                                    preview.destinationConditionAfterReceipt,
                                  )
                                : "—"
                            } ${preview.unit}.`
                          : `Destination ${preview.destinationLocationCode}: no stock record — on hand 0 ${preview.unit} → after receipt ${
                              preview.destinationAfterReceipt !== null
                                ? `${formatTransferQuantity(preview.destinationAfterReceipt)} ${preview.unit}`
                                : "—"
                            }; ${preview.condition} stock 0 → ${
                              preview.destinationConditionAfterReceipt !== null
                                ? formatTransferQuantity(
                                    preview.destinationConditionAfterReceipt,
                                  )
                                : "—"
                            } ${preview.unit}.`
                        : "Choose a destination to preview."}
                    </p>
                    {materialShortfall ? (
                      <p className="field-error" role="alert">
                        Only{" "}
                        {formatTransferQuantity(materialShortfall.available)}{" "}
                        {materialShortfall.unit} available at source for this
                        material — Short by{" "}
                        {formatTransferQuantity(materialShortfall.shortfall)}{" "}
                        {materialShortfall.unit}.
                      </p>
                    ) : preview.blocked ? (
                      <p className="field-error" role="alert">
                        Only{" "}
                        {formatTransferQuantity(preview.sourceConditionAvailable)}{" "}
                        {preview.unit} available in {preview.condition} condition
                        at {preview.sourceLocationCode ?? "source"} — Short by{" "}
                        {formatTransferQuantity(preview.shortfall)}{" "}
                        {preview.unit}.
                      </p>
                    ) : null}
                  </div>
                </div>
              );
            })}
            </div>
          </>
        )}
        {effectiveErrors.lines ? (
          <span className="field-error" role="alert">
            {effectiveErrors.lines}
          </span>
        ) : null}

        <div className="field">
          <label htmlFor="transfer-reason">
            Reason (required, 10–500 characters)
          </label>
          <textarea
            id="transfer-reason"
            name="reason"
            rows={3}
            minLength={TRANSFER_REASON_MIN}
            maxLength={TRANSFER_REASON_MAX}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              setErrors((prev) => ({ ...prev, reason: undefined }));
            }}
            aria-invalid={Boolean(effectiveErrors.reason)}
          />
          <span className="field-hint">
            {reason.trim().length}/{TRANSFER_REASON_MAX}. Transfers never need a
            customer release.
          </span>
          {effectiveErrors.reason ? (
            <span className="field-error" role="alert">
              {effectiveErrors.reason}
            </span>
          ) : null}
        </div>

        <div className="callout" role="status">
          <strong>Dispatch summary</strong>
          <p>
            {sourceLocation?.code ?? "source"} →{" "}
            {destinationLocation?.code ?? "destination"}
            {" · "}
            {lines.length} line{lines.length === 1 ? "" : "s"}. Dispatching
            removes stock from the source immediately and marks it in transit
            until received or cancelled.
          </p>
          {lines.length > 0 ? (
            <>
              <ul className="transfer-summary-lines">
                {lines.map((line) => {
                  const material = materialById.get(line.materialId);
                  const parsed = parseStockQuantity(line.quantity);
                  const qtyText = parsed.ok
                    ? formatTransferQuantity(parsed.value)
                    : line.quantity.trim() || "—";
                  return (
                    <li key={line.key}>
                      {material?.code ?? "Material"} ·{" "}
                      {material?.name ?? ""} · {qtyText}{" "}
                      {material?.unit ?? ""} · {line.condition}
                    </li>
                  );
                })}
              </ul>
              <p className="field-hint">Totals by unit: {summaryTotals}</p>
            </>
          ) : null}
        </div>

        <div className="decision-actions">
          <PendingButton
            label="Dispatch transfer"
            disabled={hasBlockedLines}
          />
          <Link className="btn" href="/inventory/transfers">
            Cancel
          </Link>
        </div>

        <dialog
          ref={dialogRef}
          className="confirm-dialog"
          aria-labelledby="transfer-dispatch-confirm-title"
        >
          <h2 id="transfer-dispatch-confirm-title" className="confirm-dialog-title">
            Confirm transfer dispatch
          </h2>
          <div className="confirm-dialog-body">
            <p>
              Dispatch{" "}
              <strong>
                {locations.find((loc) => loc.id === sourceId)?.code ?? "source"}
              </strong>{" "}
              →{" "}
              <strong>
                {locations.find((loc) => loc.id === destinationId)?.code ??
                  "destination"}
              </strong>
              ?
            </p>
            <ul>
              {lines.map((line) => (
                <li key={line.key}>
                  {materialById.get(line.materialId)?.code ?? "Material"} ·{" "}
                  {line.quantity} {materialById.get(line.materialId)?.unit ?? ""}{" "}
                  · {line.condition}
                </li>
              ))}
            </ul>
            <p>{reason.trim()}</p>
          </div>
          <div className="decision-actions confirm-dialog-actions">
            <button
              type="button"
              className="btn"
              onClick={() => dialogRef.current?.close()}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              onClick={() => {
                confirmedRef.current = true;
              }}
            >
              Confirm dispatch
            </button>
          </div>
        </dialog>
      </form>
    </>
  );
}

"use client";

import Link from "next/link";
import {
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";

import {
  dispatchTransferAction,
  loadTransferMaterialAvailabilityAction,
  searchTransferMaterialsAction,
} from "@/app/(app)/inventory/transfers/new/actions";
import { TransferResolutionLinks } from "@/components/TransferResolutionLinks";
import type {
  Availability,
  MaterialMaster,
  StockLocation,
} from "@/domain/types";
import {
  INITIAL_TRANSFER_ACTION_STATE,
  TRANSFER_REASON_MAX,
  TRANSFER_REASON_MIN,
  exactTransferMaterialMatch,
  formatTransferQuantity,
  formatUnitQuantities,
  parseSerialInput,
  remapTransferLineErrors,
  resolveTransferLinePreview,
  resolveTransferMaterialShortfalls,
  transferFieldLabel,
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

function locationOptionLabel(location: StockLocation): string {
  return `${location.code} · ${location.name} (${location.kind})${
    location.user_name ? ` · engineer ${location.user_name}` : ""
  }${
    location.warehouse_location_name || location.warehouse_location_code
      ? ` · warehouse ${
          location.warehouse_location_name ??
          location.warehouse_location_code
        }`
      : ""
  }`;
}

function locationMatchesSearch(location: StockLocation, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [
    location.code,
    location.name,
    location.kind,
    location.user_name,
    location.warehouse_location_name,
    location.warehouse_location_code,
  ]
    .filter(Boolean)
    .some((value) => String(value).toLowerCase().includes(needle));
}

function locationPickerOptions(
  locations: StockLocation[],
  query: string,
  selectedId: string,
): { matched: StockLocation[]; visible: StockLocation[] } {
  const matched = locations.filter((location) =>
    locationMatchesSearch(location, query),
  );
  if (
    selectedId &&
    !matched.some((location) => location.id === selectedId)
  ) {
    const selected = locations.find((location) => location.id === selectedId);
    if (selected) return { matched, visible: [selected, ...matched] };
  }
  return { matched, visible: matched };
}

function locationSearchStatus(
  total: number,
  matched: number,
  query: string,
  label: "source" | "destination",
  hasSelected: boolean,
): string {
  const trimmed = query.trim();
  if (!trimmed) {
    return `Showing all ${total} ${label} locations.`;
  }
  if (matched === 0) {
    return `No locations match "${trimmed}".${
      hasSelected ? " Selected location kept." : ""
    }`;
  }
  return `Showing ${matched} of ${total} ${label} locations.`;
}

export function TransferWizard({
  locations,
  previewAsOf,
}: {
  locations: StockLocation[];
  previewAsOf: string;
}) {
  const [state, formAction, pending] = useActionState(
    dispatchTransferAction,
    INITIAL_TRANSFER_ACTION_STATE,
  );
  const [sourceId, setSourceId] = useState("");
  const [destinationId, setDestinationId] = useState("");
  const [reason, setReason] = useState("");
  const [lines, setLines] = useState<WizardLine[]>([]);
  const [materialCache, setMaterialCache] = useState<
    Record<string, MaterialMaster>
  >({});
  const [availabilityByMaterial, setAvailabilityByMaterial] = useState<
    Record<string, Availability[]>
  >({});
  const [availabilityLoading, setAvailabilityLoading] = useState<
    Record<string, boolean>
  >({});
  const [availabilityErrors, setAvailabilityErrors] = useState<
    Record<string, string>
  >({});
  const [materialQuery, setMaterialQuery] = useState("");
  const [sourceLocationQuery, setSourceLocationQuery] = useState("");
  const [destinationLocationQuery, setDestinationLocationQuery] = useState("");
  const [materialResults, setMaterialResults] = useState<
    MaterialMaster[] | null
  >(null);
  const [materialSearching, setMaterialSearching] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const [serverDismissed, setServerDismissed] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const dialogRef = useRef<HTMLDialogElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const sourceSelectRef = useRef<HTMLSelectElement>(null);
  const materialInputRef = useRef<HTMLInputElement>(null);
  const lineCounterRef = useRef(0);
  const loadingRef = useRef<Set<string>>(new Set());
  const submittingRef = useRef(false);
  const prevPendingRef = useRef(false);

  // IU-014: initial focus follows Source -> Destination -> lines. Never
  // autofocus the later scan box before locations are chosen.
  useEffect(() => {
    sourceSelectRef.current?.focus();
  }, []);

  useEffect(() => {
    setServerDismissed(false);
  }, [state]);

  useEffect(() => {
    if (prevPendingRef.current && !pending) {
      submittingRef.current = false;
      dialogRef.current?.close();
    }
    prevPendingRef.current = pending;
  }, [pending]);

  const sourceLocation = locations.find((location) => location.id === sourceId);
  const destinationLocation = locations.find(
    (location) => location.id === destinationId,
  );
  const sourceLocationPicker = locationPickerOptions(
    locations,
    sourceLocationQuery,
    sourceId,
  );
  const destinationLocationPicker = locationPickerOptions(
    locations,
    destinationLocationQuery,
    destinationId,
  );
  const generalError = serverDismissed ? null : state.error;
  const allowedActions = serverDismissed ? [] : state.allowedActions;
  const effectiveErrors: Record<string, string> = {
    ...(serverDismissed ? {} : state.errors),
    ...localErrors,
  };
  const errorEntries = Object.entries(effectiveErrors).filter(
    ([, message]) => Boolean(message),
  );

  function markEdited() {
    setServerDismissed(true);
    setScanError(null);
  }

  function clearLocalError(...keys: string[]) {
    setLocalErrors((current) => {
      if (!keys.some((key) => key in current)) return current;
      const next = { ...current };
      for (const key of keys) delete next[key];
      return next;
    });
  }

  function availabilityFor(materialId: string): Availability[] {
    return availabilityByMaterial[materialId] ?? [];
  }

  function lineAvailabilityReady(line: WizardLine): boolean {
    return (
      !availabilityLoading[line.materialId] &&
      !availabilityErrors[line.materialId] &&
      Object.prototype.hasOwnProperty.call(
        availabilityByMaterial,
        line.materialId,
      )
    );
  }

  async function loadAvailability(materialId: string, force = false) {
    if (loadingRef.current.has(materialId)) return;
    if (
      !force &&
      Object.prototype.hasOwnProperty.call(availabilityByMaterial, materialId)
    ) {
      return;
    }
    loadingRef.current.add(materialId);
    setAvailabilityLoading((current) => ({ ...current, [materialId]: true }));
    setAvailabilityErrors((current) => {
      const next = { ...current };
      delete next[materialId];
      return next;
    });
    try {
      const result = await loadTransferMaterialAvailabilityAction(materialId);
      if (result.error) {
        setAvailabilityErrors((current) => ({
          ...current,
          [materialId]: result.error ?? "Stock availability could not be loaded.",
        }));
      } else {
        setAvailabilityByMaterial((current) => ({
          ...current,
          [materialId]: result.items,
        }));
      }
    } catch {
      setAvailabilityErrors((current) => ({
        ...current,
        [materialId]: "Stock availability could not be loaded. Try again.",
      }));
    } finally {
      loadingRef.current.delete(materialId);
      setAvailabilityLoading((current) => ({
        ...current,
        [materialId]: false,
      }));
    }
  }

  function previewFor(line: WizardLine): TransferLinePreview {
    const material = materialCache[line.materialId];
    return resolveTransferLinePreview({
      materialId: line.materialId,
      condition: line.condition,
      quantity: line.quantity,
      sourceId,
      destinationId,
      sourceCode: sourceLocation?.code ?? null,
      destinationCode: destinationLocation?.code ?? null,
      materialUnit: material?.unit ?? null,
      availability: availabilityFor(line.materialId),
    });
  }

  const materialShortfalls = resolveTransferMaterialShortfalls({
    lines: lines.map((line) => ({
      materialId: line.materialId,
      quantity: line.quantity,
    })),
    availability: lines.flatMap((line) =>
      availabilityFor(line.materialId),
    ),
    sourceId,
    materialUnits: Object.fromEntries(
      Object.values(materialCache).map((material) => [
        material.id,
        material.unit,
      ]),
    ),
  });

  function lineIsBlocked(line: WizardLine): boolean {
    if (!lineAvailabilityReady(line)) return true;
    const preview = previewFor(line);
    return preview.blocked || Boolean(materialShortfalls[line.materialId]);
  }

  const hasBlockedLines = lines.some((line) => lineIsBlocked(line));
  const summaryTotals = formatUnitQuantities(
    lines.flatMap((line) => {
      const parsed = parseStockQuantity(line.quantity);
      if (!parsed.ok) return [];
      const material = materialCache[line.materialId];
      return [{ quantity: parsed.value, unit: material?.unit ?? "units" }];
    }),
  );

  function addMaterialLine(material: MaterialMaster) {
    markEdited();
    setMaterialCache((current) =>
      current[material.id] ? current : { ...current, [material.id]: material },
    );
    const nextIndex = lines.length;
    const key = `line-${lineCounterRef.current++}-${material.id}`;
    setLines((previous) => [
      ...previous,
      {
        key,
        materialId: material.id,
        quantity: "1",
        condition: "new",
        serials: "",
      },
    ]);
    setMaterialQuery("");
    setMaterialResults(null);
    setScanError(null);
    void loadAvailability(material.id);
    window.setTimeout(() => {
      document.getElementById(`transfer-line-${nextIndex}-qty`)?.focus();
    }, 0);
  }

  async function runMaterialSearch(autoAdd: boolean) {
    if (materialSearching) return;
    const query = materialQuery.trim();
    if (!query) {
      setScanError("Enter a barcode, material code, name or part number.");
      materialInputRef.current?.focus();
      return;
    }
    setScanError(null);
    setMaterialSearching(true);
    setMaterialResults(null);
    try {
      const result = await searchTransferMaterialsAction(query);
      if (result.error) {
        setScanError(result.error);
        setMaterialResults([]);
        return;
      }
      if (result.items.length === 0) {
        setScanError(
          `No active material matches "${query}". Check the barcode or search by code, name or part number.`,
        );
        setMaterialResults([]);
        return;
      }
      const exact = exactTransferMaterialMatch(result.items, query);
      if (autoAdd && exact) {
        addMaterialLine(exact);
        return;
      }
      setMaterialResults(result.items);
    } catch {
      setScanError("Material search failed. Check your connection and try again.");
      setMaterialResults([]);
    } finally {
      setMaterialSearching(false);
    }
  }

  function updateLine(index: number, patch: Partial<WizardLine>) {
    markEdited();
    setLines((previous) =>
      previous.map((line, i) => (i === index ? { ...line, ...patch } : line)),
    );
    clearLocalError(
      `lines.${index}.material_id`,
      `lines.${index}.quantity`,
      `lines.${index}.condition`,
      `lines.${index}.serials`,
    );
  }

  function removeLine(index: number) {
    markEdited();
    setLines((previous) => previous.filter((_, i) => i !== index));
    setLocalErrors((current) => remapTransferLineErrors(current, index));
  }

  function focusField(key: string) {
    const direct: Record<string, string> = {
      source_location_id: "transfer-source",
      destination_location_id: "transfer-destination",
      reason: "transfer-reason",
      lines: "transfer-material-search",
    };
    let id = direct[key];
    if (!id) {
      const match = key.match(/^lines\.(\d+)\.(.*)$/);
      if (match) {
        const index = match[1];
        const field = match[2];
        id =
          field === "material_id"
            ? `transfer-line-${index}-material`
            : field === "serials"
              ? `transfer-line-${index}-serials`
              : field === "condition"
                ? `transfer-line-${index}-condition`
                : `transfer-line-${index}-qty`;
      }
    }
    const target = id ? document.getElementById(id) : null;
    target?.scrollIntoView?.({ block: "center" });
    target?.focus();
  }

  function openConfirm() {
    if (pending) return;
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
          materialCache[line.materialId]?.serialised,
        ),
      })),
    });
    if (validation.values === null) {
      setServerDismissed(true);
      setScanError(null);
      setLocalErrors(validation.errors);
      window.setTimeout(() => summaryRef.current?.focus(), 0);
      return;
    }
    if (lines.some((line) => lineIsBlocked(line))) {
      return;
    }
    setLocalErrors({});
    dialogRef.current?.showModal();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    openConfirm();
  }

  function confirmDispatch() {
    if (submittingRef.current || pending) return;
    submittingRef.current = true;
    const data = new FormData();
    data.set("sourceId", sourceId);
    data.set("destinationId", destinationId);
    data.set("reason", reason);
    data.set(
      "linesJson",
      JSON.stringify(
        lines.map((line) => ({
          materialId: line.materialId,
          quantity: line.quantity,
          condition: line.condition,
          serials: line.serials,
          materialSerialised: Boolean(
            materialCache[line.materialId]?.serialised,
          ),
        })),
      ),
    );
    data.set("idempotencyKey", idempotencyKey);
    startTransition(() => {
      formAction(data);
    });
  }

  const firstMaterialId = lines[0]?.materialId ?? null;
  const firstSerialisedIndex = lines.findIndex(
    (line) => materialCache[line.materialId]?.serialised,
  );

  return (
    <>
      <form
        onSubmit={handleSubmit}
        noValidate
        className="decision-form transfer-wizard-form"
      >
        {generalError ? (
          <div className="banner banner-error" role="alert">
            {generalError}
          </div>
        ) : null}
        {allowedActions.length > 0 ? (
          <TransferResolutionLinks
            actions={allowedActions}
            context={{
              sourceId,
              firstMaterialId,
              firstLineIndex: lines.length > 0 ? 0 : null,
              firstSerialisedIndex:
                firstSerialisedIndex >= 0 ? firstSerialisedIndex : null,
            }}
          />
        ) : null}
        {errorEntries.length > 0 ? (
          <div
            ref={summaryRef}
            tabIndex={-1}
            className="banner banner-error transfer-error-summary"
            role="alert"
            aria-label="Validation errors"
          >
            <strong>
              Fix {errorEntries.length} highlighted{" "}
              {errorEntries.length === 1 ? "field" : "fields"}:
            </strong>
            <ul>
              {errorEntries.map(([key, message]) => (
                <li key={key}>
                  <button
                    type="button"
                    className="inline-link report-clear-field"
                    onClick={() => focusField(key)}
                  >
                    {transferFieldLabel(key)}: {message}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <ol className="transfer-steps" aria-label="Transfer steps">
          <li>1. Source &amp; destination</li>
          <li>2. Transfer lines</li>
          <li>3. Reason &amp; dispatch</li>
        </ol>

        <div className="transfer-location-grid">
          <div className="field">
            <label htmlFor="transfer-source">Source location (required)</label>
            <select
              ref={sourceSelectRef}
              id="transfer-source"
              name="sourceId"
              value={sourceId}
              onChange={(event) => {
                setSourceId(event.target.value);
                markEdited();
                clearLocalError("source_location_id");
              }}
              aria-invalid={Boolean(effectiveErrors.source_location_id)}
              aria-describedby={
                effectiveErrors.source_location_id
                  ? "transfer-source-error"
                  : undefined
              }
            >
              <option value="">Choose active source</option>
              {sourceLocationPicker.visible.map((location) => (
                <option key={location.id} value={location.id}>
                  {locationOptionLabel(location)}
                </option>
              ))}
            </select>
            <input
              id="transfer-source-search"
              type="search"
              value={sourceLocationQuery}
              onChange={(event) => setSourceLocationQuery(event.target.value)}
              placeholder="Search source code, name, kind, owner or warehouse"
              aria-label="Search source locations by code, name, kind, owner or warehouse"
              aria-controls="transfer-source"
              aria-describedby="transfer-source-search-status"
              autoComplete="off"
            />
            <span
              className="field-hint"
              id="transfer-source-search-status"
              role="status"
            >
              {locationSearchStatus(
                locations.length,
                sourceLocationPicker.matched.length,
                sourceLocationQuery,
                "source",
                Boolean(sourceId),
              )}
            </span>
            {effectiveErrors.source_location_id ? (
              <span
                className="field-error"
                id="transfer-source-error"
                role="alert"
              >
                {effectiveErrors.source_location_id}
              </span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="transfer-destination">
              Destination location (required)
            </label>
            <select
              id="transfer-destination"
              name="destinationId"
              value={destinationId}
              onChange={(event) => {
                setDestinationId(event.target.value);
                markEdited();
                clearLocalError("destination_location_id");
              }}
              aria-invalid={Boolean(effectiveErrors.destination_location_id)}
              aria-describedby={
                effectiveErrors.destination_location_id
                  ? "transfer-destination-error"
                  : undefined
              }
            >
              <option value="">Choose active destination</option>
              {destinationLocationPicker.visible.map((location) => (
                <option key={location.id} value={location.id}>
                  {locationOptionLabel(location)}
                </option>
              ))}
            </select>
            <input
              id="transfer-destination-search"
              type="search"
              value={destinationLocationQuery}
              onChange={(event) =>
                setDestinationLocationQuery(event.target.value)
              }
              placeholder="Search destination code, name, kind, owner or warehouse"
              aria-label="Search destination locations by code, name, kind, owner or warehouse"
              aria-controls="transfer-destination"
              aria-describedby="transfer-destination-search-status"
              autoComplete="off"
            />
            <span
              className="field-hint"
              id="transfer-destination-search-status"
              role="status"
            >
              {locationSearchStatus(
                locations.length,
                destinationLocationPicker.matched.length,
                destinationLocationQuery,
                "destination",
                Boolean(destinationId),
              )}
            </span>
            {effectiveErrors.destination_location_id ? (
              <span
                className="field-error"
                id="transfer-destination-error"
                role="alert"
              >
                {effectiveErrors.destination_location_id}
              </span>
            ) : null}
          </div>
        </div>

        <div className="callout">
          <strong>Transfer lines</strong>
          <p className="field-hint" id="transfer-material-search-hint">
            Scan a barcode or search by material code, name, part number or
            barcode. Any active material can be found through server search.
          </p>
          <div className="search transfer-material-search-row">
            <input
              ref={materialInputRef}
              id="transfer-material-search"
              type="search"
              value={materialQuery}
              onChange={(event) => {
                setMaterialQuery(event.target.value);
                setScanError(null);
                setMaterialResults(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void runMaterialSearch(true);
                }
              }}
              placeholder="Scan barcode or type code, name or part number"
              aria-label="Scan barcode or search material by code, name or part number"
              aria-describedby="transfer-material-search-hint"
              autoComplete="off"
            />
            <button
              className="btn"
              type="button"
              onClick={() => void runMaterialSearch(true)}
              disabled={materialSearching}
            >
              {materialSearching ? "Searching…" : "Add scanned line"}
            </button>
            <button
              className="btn"
              type="button"
              onClick={() => void runMaterialSearch(false)}
              disabled={materialSearching}
            >
              Search materials
            </button>
          </div>
          {scanError ? (
            <div className="banner banner-warn" role="alert">
              {scanError}
            </div>
          ) : null}
          {materialResults !== null ? (
            <div className="transfer-material-results" aria-live="polite">
              {materialResults.length === 0 ? (
                <p className="field-hint">No materials to add.</p>
              ) : (
                <ul
                  className="transfer-material-result-list"
                  aria-label="Material search results"
                >
                  {materialResults.map((material) => (
                    <li key={material.id}>
                      <button
                        type="button"
                        className="transfer-material-result"
                        onClick={() => addMaterialLine(material)}
                      >
                        <strong>{material.code}</strong> · {material.name}
                        <span className="queue-sub">
                          {material.unit}
                          {material.serialised ? " · serialised" : ""}
                          {material.part_number
                            ? ` · part ${material.part_number}`
                            : ""}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>

        {lines.length === 0 ? (
          <p className="muted">
            No lines yet. Scan a barcode or search for a material to add a line.
          </p>
        ) : (
          <>
            <p className="field-hint">
              Stock preview as of {previewAsOf}.
            </p>
            <div className="transfer-lines">
              {lines.map((line, index) => {
                const material = materialCache[line.materialId];
                const parsedQty = parseStockQuantity(line.quantity);
                const qty = parsedQty.ok ? parsedQty.value : 0;
                const loading = Boolean(availabilityLoading[line.materialId]);
                const availabilityError =
                  availabilityErrors[line.materialId] ?? null;
                const ready = lineAvailabilityReady(line);
                const preview = previewFor(line);
                const materialShortfall =
                  materialShortfalls[line.materialId] ?? null;
                const serials = parseSerialInput(line.serials);
                return (
                  <div className="callout transfer-line-card" key={line.key}>
                    <div className="transfer-line-grid">
                      <div
                        className="field"
                        id={`transfer-line-${index}-material`}
                        tabIndex={-1}
                      >
                        <span className="field-label">Material (required)</span>
                        <strong>
                          {material?.code ?? "Material"} ·{" "}
                          {material?.name ?? ""}
                        </strong>
                        <span className="queue-sub">
                          {material?.unit ?? ""}
                          {material?.serialised ? " · serialised" : ""}
                        </span>
                        {effectiveErrors[`lines.${index}.material_id`] ? (
                          <span className="field-error" role="alert">
                            {effectiveErrors[`lines.${index}.material_id`]}
                          </span>
                        ) : null}
                      </div>
                      <div className="field">
                        <label htmlFor={`transfer-line-${index}-qty`}>
                          Quantity (required){material ? ` (${material.unit})` : ""}
                        </label>
                        <input
                          id={`transfer-line-${index}-qty`}
                          inputMode="decimal"
                          value={line.quantity}
                          aria-invalid={Boolean(
                            effectiveErrors[`lines.${index}.quantity`],
                          )}
                          aria-describedby={
                            effectiveErrors[`lines.${index}.quantity`]
                              ? `transfer-line-${index}-qty-error`
                              : undefined
                          }
                          onChange={(event) =>
                            updateLine(index, { quantity: event.target.value })
                          }
                        />
                        {effectiveErrors[`lines.${index}.quantity`] ? (
                          <span
                            className="field-error"
                            id={`transfer-line-${index}-qty-error`}
                            role="alert"
                          >
                            {effectiveErrors[`lines.${index}.quantity`]}
                          </span>
                        ) : null}
                      </div>
                      <div className="field">
                        <label htmlFor={`transfer-line-${index}-condition`}>
                          Condition (required)
                        </label>
                        <select
                          id={`transfer-line-${index}-condition`}
                          value={line.condition}
                          aria-invalid={Boolean(
                            effectiveErrors[`lines.${index}.condition`],
                          )}
                          aria-describedby={
                            effectiveErrors[`lines.${index}.condition`]
                              ? `transfer-line-${index}-condition-error`
                              : undefined
                          }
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
                        {effectiveErrors[`lines.${index}.condition`] ? (
                          <span
                            className="field-error"
                            id={`transfer-line-${index}-condition-error`}
                            role="alert"
                          >
                            {effectiveErrors[`lines.${index}.condition`]}
                          </span>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className="btn btn-danger transfer-remove-line"
                        aria-label={`Remove line ${index + 1}${
                          material ? `: ${material.code}` : ""
                        }`}
                        onClick={() => removeLine(index)}
                      >
                        Remove line
                      </button>
                    </div>
                    {material?.serialised ? (
                      <div className="field">
                        <label htmlFor={`transfer-line-${index}-serials`}>
                          Part serials (required, one per unit, comma or space
                          separated)
                        </label>
                        <input
                          id={`transfer-line-${index}-serials`}
                          value={line.serials}
                          aria-invalid={Boolean(
                            effectiveErrors[`lines.${index}.serials`],
                          )}
                          aria-describedby={`${
                            effectiveErrors[`lines.${index}.serials`]
                              ? `transfer-line-${index}-serials-error `
                              : ""
                          }transfer-line-${index}-serials-hint`}
                          onChange={(event) =>
                            updateLine(index, { serials: event.target.value })
                          }
                          placeholder="Scan/enter serial numbers"
                        />
                        <span
                          className="field-hint"
                          id={`transfer-line-${index}-serials-hint`}
                        >
                          {serials.length} serial(s) entered; quantity{" "}
                          {qty > 0 ? qty : "—"}.
                        </span>
                        {effectiveErrors[`lines.${index}.serials`] ? (
                          <span
                            className="field-error"
                            id={`transfer-line-${index}-serials-error`}
                            role="alert"
                          >
                            {effectiveErrors[`lines.${index}.serials`]}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                    <div className="transfer-line-preview">
                      {loading ? (
                        <p
                          className="field-hint transfer-availability-status"
                          role="status"
                        >
                          Loading stock preview for {material?.code ?? "material"}…
                        </p>
                      ) : availabilityError ? (
                        <div className="banner banner-error" role="alert">
                          {availabilityError}{" "}
                          <button
                            type="button"
                            className="inline-link report-clear-field"
                            onClick={() =>
                              void loadAvailability(line.materialId, true)
                            }
                          >
                            Retry stock lookup
                          </button>
                        </div>
                      ) : ready ? (
                        <>
                          <p
                            className="field-hint"
                            aria-live="polite"
                            aria-atomic="true"
                          >
                            {preview.sourceSelected
                              ? preview.sourceHasRow
                                ? `Source ${preview.sourceLocationCode}: ${preview.condition} stock ${formatTransferQuantity(preview.sourceConditionOnHand)} ${preview.unit}, total available ${formatTransferQuantity(preview.sourceTotalAvailable)} ${preview.unit}.`
                                : `Source ${preview.sourceLocationCode}: no stock record — on hand 0 ${preview.unit}, ${preview.condition} stock 0 ${preview.unit}, total available 0 ${preview.unit}.`
                              : "Choose a source to preview."}{" "}
                            {preview.quantity !== null &&
                            !preview.blocked &&
                            !materialShortfall &&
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
                                    preview.destinationConditionAfterReceipt !==
                                    null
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
                                    preview.destinationConditionAfterReceipt !==
                                    null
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
                              {formatTransferQuantity(
                                materialShortfall.available,
                              )}{" "}
                              {materialShortfall.unit} available at source for
                              this material — Short by{" "}
                              {formatTransferQuantity(
                                materialShortfall.shortfall,
                              )}{" "}
                              {materialShortfall.unit}.
                            </p>
                          ) : preview.blocked ? (
                            <p className="field-error" role="alert">
                              Only{" "}
                              {formatTransferQuantity(
                                preview.sourceConditionAvailable,
                              )}{" "}
                              {preview.unit} available in {preview.condition}{" "}
                              condition at{" "}
                              {preview.sourceLocationCode ?? "source"} — Short
                              by {formatTransferQuantity(preview.shortfall)}{" "}
                              {preview.unit}.
                            </p>
                          ) : null}
                        </>
                      ) : (
                        <p className="field-hint" role="status">
                          Stock preview is not available yet. Retry the stock
                          lookup.
                        </p>
                      )}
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
            Reason (required, {TRANSFER_REASON_MIN}–{TRANSFER_REASON_MAX}{" "}
            characters)
          </label>
          <textarea
            id="transfer-reason"
            name="reason"
            rows={3}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              markEdited();
              clearLocalError("reason");
            }}
            aria-invalid={Boolean(effectiveErrors.reason)}
            aria-describedby={`transfer-reason-hint${
              effectiveErrors.reason ? " transfer-reason-error" : ""
            }`}
          />
          <span className="field-hint" id="transfer-reason-hint">
            {reason.trim().length}/{TRANSFER_REASON_MAX}. Internal stock
            transfer — no customer approval or release is needed.
          </span>
          {effectiveErrors.reason ? (
            <span
              className="field-error"
              id="transfer-reason-error"
              role="alert"
            >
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
            {lines.length} line{lines.length === 1 ? "" : "s"}.
          </p>
          <p className="field-hint">
            Dispatching removes stock from the source immediately and cannot be
            undone. The transfer stays in transit until the destination
            receives it, or until it is cancelled before receipt (a
            cancellation reason is required). After receipt, corrections use an
            adjustment or a transfer back.
          </p>
          {lines.length > 0 ? (
            <>
              <ul className="transfer-summary-lines">
                {lines.map((line) => {
                  const material = materialCache[line.materialId];
                  const parsed = parseStockQuantity(line.quantity);
                  const qtyText = parsed.ok
                    ? formatTransferQuantity(parsed.value)
                    : line.quantity.trim() || "—";
                  const serials = parseSerialInput(line.serials);
                  const preview = previewFor(line);
                  const ready = lineAvailabilityReady(line);
                  return (
                    <li key={line.key}>
                      {material?.code ?? "Material"} ·{" "}
                      {material?.name ?? ""} · {qtyText}{" "}
                      {material?.unit ?? ""} · {line.condition}
                      {serials.length > 0
                        ? ` · serials: ${serials.join(", ")}`
                        : ""}
                      {ready && preview.sourceSelected ? (
                        <span className="queue-sub">
                          Source {preview.sourceLocationCode ?? "source"}:{" "}
                          {preview.condition}{" "}
                          {formatTransferQuantity(
                            preview.sourceConditionOnHand,
                          )}{" "}
                          →{" "}
                          {preview.sourceAfterDispatch !== null
                            ? formatTransferQuantity(
                                preview.sourceAfterDispatch,
                              )
                            : "—"}{" "}
                          {preview.unit} after dispatch
                          {preview.destinationSelected
                            ? `; destination ${
                                preview.destinationLocationCode ?? "destination"
                              }: ${formatTransferQuantity(
                                preview.destinationOnHand,
                              )} → ${
                                preview.destinationAfterReceipt !== null
                                  ? formatTransferQuantity(
                                      preview.destinationAfterReceipt,
                                    )
                                  : "—"
                              } ${preview.unit} after receipt`
                            : ""}
                        </span>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              <p className="field-hint">Totals by unit: {summaryTotals}</p>
            </>
          ) : null}
        </div>

        <div className="decision-actions transfer-wizard-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={openConfirm}
            disabled={pending || hasBlockedLines}
          >
            {pending ? "Dispatching…" : "Dispatch transfer"}
          </button>
          <Link className="btn" href="/inventory/transfers">
            Cancel
          </Link>
        </div>

        <dialog
          ref={dialogRef}
          className="confirm-dialog"
          aria-labelledby="transfer-dispatch-confirm-title"
          onCancel={(event) => {
            if (pending) event.preventDefault();
          }}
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
              {lines.map((line) => {
                const preview = previewFor(line);
                const ready = lineAvailabilityReady(line);
                const serials = parseSerialInput(line.serials);
                return (
                  <li key={line.key}>
                    {materialCache[line.materialId]?.code ?? "Material"} ·{" "}
                    {line.quantity} {materialCache[line.materialId]?.unit ?? ""}{" "}
                    · {line.condition}
                    {serials.length > 0
                      ? ` · serials: ${serials.join(", ")}`
                      : ""}
                    {ready && preview.sourceSelected ? (
                      <span className="queue-sub">
                        {preview.sourceLocationCode ?? "source"}:{" "}
                        {preview.condition}{" "}
                        {formatTransferQuantity(preview.sourceConditionOnHand)}{" "}
                        →{" "}
                        {preview.sourceAfterDispatch !== null
                          ? formatTransferQuantity(preview.sourceAfterDispatch)
                          : "—"}{" "}
                        {preview.unit} after dispatch
                        {preview.destinationSelected
                          ? ` · ${
                              preview.destinationLocationCode ?? "destination"
                            }: ${formatTransferQuantity(
                              preview.destinationOnHand,
                            )} → ${
                              preview.destinationAfterReceipt !== null
                                ? formatTransferQuantity(
                                    preview.destinationAfterReceipt,
                                  )
                                : "—"
                            } ${preview.unit} after receipt`
                          : ""}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <p className="field-hint">Totals by unit: {summaryTotals}</p>
            <p>{reason.trim()}</p>
            <p className="callout callout-warn">
              Dispatch removes stock from the source immediately and cannot be
              undone. It stays in transit until the destination receives it or
              it is cancelled before receipt.
            </p>
          </div>
          <div className="decision-actions confirm-dialog-actions">
            <button
              type="button"
              className="btn"
              onClick={() => dialogRef.current?.close()}
              disabled={pending}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={confirmDispatch}
              disabled={pending || hasBlockedLines}
            >
              {pending ? "Dispatching…" : "Confirm dispatch"}
            </button>
          </div>
        </dialog>
      </form>
    </>
  );
}

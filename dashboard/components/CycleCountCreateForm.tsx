"use client";

import Link from "next/link";
import { useActionState, useEffect, useMemo, useState } from "react";

import {
  createCountAction,
  previewCountSetupAction,
} from "@/app/(app)/inventory/cycle-counts/actions";
import { EmptyState } from "@/components/ui/EmptyState";
import type {
  MaterialMaster,
  StockCountPreview,
  StockCountSession,
  StockLocation,
} from "@/domain/types";
import {
  INITIAL_CYCLE_COUNT_CREATE_STATE,
  countScopeLabel,
  countStatusLabel,
} from "@/lib/cycle-counts";

type ScopeType = "all" | "category" | "materials";

export function CycleCountCreateForm({
  locations,
  materials,
  previous = null,
  materialsError = null,
  canDisableBlind = false,
}: {
  locations: StockLocation[];
  materials: MaterialMaster[];
  previous?: StockCountSession | null;
  materialsError?: string | null;
  canDisableBlind?: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    createCountAction,
    INITIAL_CYCLE_COUNT_CREATE_STATE,
  );
  // MDA-243: one stable key per form mount; retries replay the same session
  // even if the browser resubmits after a slow/committed response.
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `count-${Date.now()}-${Math.random().toString(16).slice(2)}`,
  );
  const locked = previous !== null;
  // IU-101/IU-106: never preselect a location for a new count; the counter must
  // make an explicit choice (recounts are deliberately locked to the previous).
  const [locationId, setLocationId] = useState(previous?.location_id ?? "");
  const [scopeType, setScopeType] = useState<ScopeType>(
    previous?.scope.type ?? "all",
  );
  const categories = useMemo(
    () =>
      Array.from(
        new Set(
          materials
            .map((material) => (material.category ?? "").trim())
            .filter(Boolean),
        ),
      ).sort((left, right) => left.localeCompare(right)),
    [materials],
  );
  const [category, setCategory] = useState(previous?.scope.category ?? "");
  const [selectedIds, setSelectedIds] = useState<string[]>(
    previous?.scope.material_ids ?? [],
  );
  const [blindCount, setBlindCount] = useState(
    previous?.blind_count ?? true,
  );
  const [materialSearch, setMaterialSearch] = useState("");
  const [pickerNotice, setPickerNotice] = useState<string | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [preview, setPreview] = useState<StockCountPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewPending, setPreviewPending] = useState(false);
  const [previewNonce, setPreviewNonce] = useState(0);

  const selectedKey = selectedIds.join(",");
  useEffect(() => {
    if (!previous && !locationId) {
      setPreview(null);
      setPreviewError(null);
      setPreviewPending(false);
      return;
    }
    if (!previous && scopeType === "category" && !category) {
      setPreview(null);
      setPreviewError(null);
      setPreviewPending(false);
      return;
    }
    if (!previous && scopeType === "materials" && selectedIds.length === 0) {
      setPreview(null);
      setPreviewError(null);
      setPreviewPending(false);
      return;
    }
    let cancelled = false;
    setPreviewPending(true);
    setPreviewError(null);
    const input = previous
      ? { previousCountId: previous.id }
      : {
          locationId,
          scope: {
            type: scopeType,
            category: scopeType === "category" ? category : null,
            material_ids: scopeType === "materials" ? selectedIds : [],
          },
        };
    previewCountSetupAction(input)
      .then((result) => {
        if (cancelled) return;
        setPreviewPending(false);
        if (result.error || !result.preview) {
          setPreview(null);
          setPreviewError(
            result.error ??
              "The pre-flight review could not load. Retry before starting.",
          );
          return;
        }
        setPreview(result.preview);
      })
      .catch((caught: unknown) => {
        if (cancelled) return;
        setPreviewPending(false);
        setPreview(null);
        setPreviewError(
          caught instanceof Error && caught.message
            ? caught.message
            : "The pre-flight review could not load. Retry before starting.",
        );
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- selectedKey tracks selectedIds content
  }, [previous, locationId, scopeType, category, selectedKey, previewNonce]);

  const materialsById = useMemo(
    () => new Map(materials.map((material) => [material.id, material])),
    [materials],
  );

  const filteredMaterials = useMemo(() => {
    const term = materialSearch.trim().toLowerCase();
    if (!term) return materials;
    return materials.filter((material) =>
      [
        material.code,
        material.name,
        material.barcode,
        material.part_number,
        material.category,
      ].some((value) => (value ?? "").toLowerCase().includes(term)),
    );
  }, [materials, materialSearch]);

  function toggleMaterial(materialId: string) {
    if (locked) return;
    setSelectedIds((current) =>
      current.includes(materialId)
        ? current.filter((id) => id !== materialId)
        : [...current, materialId],
    );
    setPickerNotice(null);
  }

  function selectAllVisible() {
    if (locked) return;
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const material of filteredMaterials) next.add(material.id);
      return Array.from(next);
    });
    setPickerNotice(null);
  }

  function clearSelection() {
    if (locked) return;
    setSelectedIds([]);
    setPickerNotice(null);
  }

  function handleMaterialSearchKeyDown(
    event: React.KeyboardEvent<HTMLInputElement>,
  ) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (locked) return;
    const term = materialSearch.trim();
    if (!term) return;
    const lower = term.toLowerCase();
    const exact = materials.find((material) =>
      [material.barcode, material.part_number, material.code].some(
        (value) => (value ?? "").toLowerCase() === lower,
      ),
    );
    const target =
      exact ?? (filteredMaterials.length === 1 ? filteredMaterials[0] : null);
    if (target) {
      if (!selectedIds.includes(target.id)) {
        setSelectedIds((current) => [...current, target.id]);
      }
      setPickerNotice(`${target.code} added to this count.`);
      setMaterialSearch("");
      return;
    }
    setPickerNotice(
      `No exact barcode, part or code match for “${term}”.`,
    );
  }

  function retryPreview() {
    setPreviewNonce((value) => value + 1);
  }

  const selectedLocation = locations.find(
    (location) => location.id === locationId,
  );
  const scopeSummary = locked && previous
    ? countScopeLabel(previous.scope)
    : scopeType === "category"
      ? category
        ? `Category: ${category}`
        : "Choose a category"
      : scopeType === "materials"
        ? `${selectedIds.length} selected material${selectedIds.length === 1 ? "" : "s"}`
        : "All active materials assigned to or stocked at this location";

  const disabledReasons: string[] = [];
  if (!locked && locations.length === 0) {
    disabledReasons.push("No active stock locations are available.");
  }
  if (!locationId) disabledReasons.push("Choose a stock location.");
  if (scopeType === "category" && !category) {
    disabledReasons.push("Choose a material category.");
  }
  if (scopeType === "materials" && selectedIds.length === 0) {
    disabledReasons.push("Select at least one material.");
  }
  if (!canDisableBlind && !blindCount) {
    disabledReasons.push(
      "Only a system administrator can run a recount of a non-blind count. Start a blind count or ask a system administrator.",
    );
  }
  if (previewPending) {
    disabledReasons.push("Checking the setup review…");
  } else if (!preview || previewError) {
    disabledReasons.push(
      "The setup review must load successfully before starting.",
    );
  }
  if (!reviewed) {
    disabledReasons.push("Confirm the setup review before starting.");
  }
  const submitDisabled = pending || disabledReasons.length > 0;
  const materialsUnavailable = Boolean(materialsError) && materials.length === 0;

  return (
    <form
      action={formAction}
      className="cycle-count-form"
      onSubmit={(event) => {
        if (disabledReasons.length > 0) event.preventDefault();
      }}
    >
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {previous ? (
        <input
          type="hidden"
          name="previous_count_id"
          value={previous.id}
        />
      ) : null}
      {state.error ? (
        <div className="banner banner-error" role="alert">
          {state.error}
          {state.details.length > 0 ? (
            <ul className="plain-list">
              {state.details.map((detail, index) => (
                <li key={`${index}-${detail}`}>{detail}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {previous ? (
        <div className="callout">
          <strong>Recount of {previous.code} — locked scope</strong>
          <p>
            Location, scope and the blind setting are copied from the previous
            session ({countStatusLabel(previous.status)}) and cannot be
            changed. The previous session stays immutable.{" "}
            <Link
              className="inline-link"
              href={`/inventory/cycle-counts/${previous.id}`}
            >
              View previous count
            </Link>
          </p>
        </div>
      ) : null}

      {!locked && locations.length === 0 ? (
        <div className="callout callout-warn" role="status">
          <strong>No active stock locations.</strong>{" "}
          <Link className="inline-link" href="/inventory/locations">
            Create or activate a stock location
          </Link>{" "}
          before starting a cycle count.
        </div>
      ) : null}

      <div className="form-grid">
        <div className="field">
          <label htmlFor="count-location">Stock location (active only)</label>
          <select
            id="count-location"
            name="location_id"
            value={locationId}
            onChange={(event) => setLocationId(event.target.value)}
            disabled={locked}
            aria-describedby={locked ? "count-recount-locked-hint" : undefined}
            required
          >
            <option value="">Choose a location</option>
            {previous &&
            !locations.some((location) => location.id === previous.location_id) ? (
              <option value={previous.location_id}>
                {previous.location_code ?? previous.location_id}
                {previous.location_name ? ` · ${previous.location_name}` : ""}
              </option>
            ) : null}
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.code} · {location.name} ({location.kind})
              </option>
            ))}
          </select>
          <span
            className="field-hint"
            id={locked ? "count-recount-locked-hint" : undefined}
          >
            {locked
              ? "Locked to the previous count's location."
              : "One location per count. Choose the location explicitly; inactive locations are excluded."}
          </span>
        </div>

        <div className="field">
          <label htmlFor="count-scope">Scope</label>
          <select
            id="count-scope"
            name="scope_type"
            value={scopeType}
            onChange={(event) =>
              setScopeType(event.target.value as ScopeType)
            }
            disabled={locked}
          >
            <option value="all">
              All active materials assigned to or stocked at this location
            </option>
            <option value="category">Single material category</option>
            <option value="materials">Selected materials</option>
          </select>
          <span className="field-hint">
            {locked
              ? "Locked to the previous count's scope."
              : "Includes active materials assigned to the location or stocked there; lines are created for New and Used/collected conditions (2 lines per material)."}
          </span>
        </div>

        {scopeType === "category" ? (
          <div className="field">
            <label htmlFor="count-category">Category</label>
            <select
              id="count-category"
              name="category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              disabled={locked}
              required
            >
              <option value="">Choose a category</option>
              {previous?.scope.category &&
              !categories.includes(previous.scope.category) ? (
                <option value={previous.scope.category}>
                  {previous.scope.category}
                </option>
              ) : null}
              {categories.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            {categories.length === 0 ? (
              <span className="field-hint">
                No active materials have categories yet.
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {scopeType === "materials" ? (
        <div className="field">
          <label htmlFor="count-material-search">
            Search or scan materials
          </label>
          <input
            id="count-material-search"
            type="search"
            value={materialSearch}
            onChange={(event) => {
              setMaterialSearch(event.target.value);
              setPickerNotice(null);
            }}
            onKeyDown={handleMaterialSearchKeyDown}
            placeholder="Code, name, barcode or part number — press Enter to add an exact match"
            autoComplete="off"
            disabled={locked}
            aria-describedby="count-material-search-hint"
          />
          <span className="field-hint" id="count-material-search-hint">
            {selectedIds.length} selected · inactive materials are excluded.
            Press Enter to add an exact barcode, part or code match.
          </span>
          {pickerNotice ? (
            <p className="field-hint" role="status">
              {pickerNotice}
            </p>
          ) : null}
          {selectedIds.length > 0 ? (
            <ul
              className="count-selected-chips"
              aria-label="Selected materials"
            >
              {selectedIds.map((materialId) => {
                const material = materialsById.get(materialId);
                const label = material
                  ? `${material.code} · ${material.name}`
                  : `Selected material ${materialId.slice(0, 8)}`;
                return (
                  <li key={materialId} className="count-selected-chip">
                    <span>{label}</span>
                    {!locked ? (
                      <button
                        type="button"
                        className="btn count-chip-remove"
                        onClick={() => toggleMaterial(materialId)}
                        aria-label={`Remove ${label} from this count`}
                      >
                        Remove
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {!locked ? (
            <div className="decision-actions count-picker-actions">
              <button
                type="button"
                className="btn"
                onClick={selectAllVisible}
                disabled={filteredMaterials.length === 0}
              >
                Select all visible ({filteredMaterials.length})
              </button>
              <button
                type="button"
                className="btn"
                onClick={clearSelection}
                disabled={selectedIds.length === 0}
              >
                Clear selection
              </button>
            </div>
          ) : null}
          <div
            className="count-material-picker"
            role="group"
            aria-label="Select materials to count"
          >
            {materialsUnavailable ? (
              <div className="banner banner-error" role="alert">
                {materialsError}{" "}
                <Link
                  className="inline-link"
                  href={
                    previous
                      ? `/inventory/cycle-counts/new?previous=${encodeURIComponent(previous.id)}`
                      : "/inventory/cycle-counts/new"
                  }
                >
                  Retry loading materials
                </Link>
              </div>
            ) : filteredMaterials.length === 0 ? (
              <EmptyState
                title={
                  materials.length === 0
                    ? "No active materials available"
                    : "No active materials match"
                }
                body={
                  materials.length === 0
                    ? "Add active materials to the master before selecting materials."
                    : "Check the search or add materials to the master first."
                }
              />
            ) : (
              filteredMaterials.map((material) => (
                <label key={material.id} className="count-material-option">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(material.id)}
                    onChange={() => toggleMaterial(material.id)}
                    disabled={locked}
                  />
                  <span>
                    <strong>{material.code}</strong> · {material.name}
                    {material.category ? ` · ${material.category}` : ""}
                    {material.barcode ? ` · ${material.barcode}` : ""}
                  </span>
                </label>
              ))
            )}
          </div>
          {selectedIds.map((materialId) => (
            <input
              key={materialId}
              type="hidden"
              name="material_ids"
              value={materialId}
            />
          ))}
        </div>
      ) : null}

      <div className="field">
        <label htmlFor="count-note">Note (optional)</label>
        <textarea
          id="count-note"
          name="note"
          rows={2}
          maxLength={1000}
          defaultValue=""
          placeholder="Shift, reason or counter note"
        />
      </div>

      <div className="field field-check">
        {!locked && !canDisableBlind ? (
          <input type="hidden" name="blind_count" value="on" />
        ) : null}
        <input
          id="count-blind"
          name={!locked && canDisableBlind ? "blind_count" : undefined}
          type="checkbox"
          checked={blindCount}
          onChange={(event) => setBlindCount(event.target.checked)}
          disabled={locked || !canDisableBlind}
        />
        <label htmlFor="count-blind">
          Hide system stock from the counter (blind count) — expected quantities
          and variances are revealed after submit
        </label>
        <span className="field-hint">
          {locked
            ? "Locked to the previous count's blind setting."
            : !canDisableBlind
              ? "Blind count is required for your role. Only a system administrator can turn off blind count."
              : "Recommended. Unchecking shows expected stock and live variances during counting; only system administrators can turn blind count off, and the setting is recorded in the audit trail."}
        </span>
        {!canDisableBlind && !blindCount ? (
          <span className="field-error" role="alert">
            Only a system administrator can run a recount of a non-blind count.
          </span>
        ) : null}
      </div>

      <section className="count-review" aria-labelledby="count-review-title">
        <h3 id="count-review-title" className="count-review-title">
          Review before {locked ? "recount" : "start"}
        </h3>
        <dl className="kv two-col">
          <div>
            <dt>Location</dt>
            <dd>
              {selectedLocation
                ? `${selectedLocation.code} · ${selectedLocation.name}`
                : previous
                  ? `${previous.location_code ?? previous.location_id}${
                      previous.location_name ? ` · ${previous.location_name}` : ""
                    }`
                  : locationId
                    ? locationId
                    : "Not selected — choose a location"}
            </dd>
          </div>
          <div>
            <dt>Scope</dt>
            <dd>{scopeSummary}</dd>
          </div>
          <div>
            <dt>Counting mode</dt>
            <dd>
              {blindCount
                ? "Hide system stock from the counter (blind count) — revealed after submit"
                : "Expected stock visible — live variances shown while counting"}
            </dd>
          </div>
          <div>
            <dt>Lines to be created</dt>
            <dd>
              {previewPending
                ? "Checking…"
                : preview
                  ? `${preview.material_count} material${
                      preview.material_count === 1 ? "" : "s"
                    } · ${preview.line_count} line${
                      preview.line_count === 1 ? "" : "s"
                    } (New + Used/collected)`
                  : previewError
                    ? "Review unavailable"
                    : "Choose a location and scope"}
            </dd>
          </div>
        </dl>
        {previewError ? (
          <div className="banner banner-warn" role="alert">
            {previewError}{" "}
            <button
              type="button"
              className="btn"
              onClick={retryPreview}
            >
              Retry review
            </button>
          </div>
        ) : null}
        <div className="field field-check">
          <input
            id="count-confirm-review"
            type="checkbox"
            checked={reviewed}
            onChange={(event) => setReviewed(event.target.checked)}
          />
          <label htmlFor="count-confirm-review">
            I have reviewed the final location, scope, counting mode and line
            count before starting.
          </label>
        </div>
      </section>

      {disabledReasons.length > 0 ? (
        <p
          id="count-create-disable-reason"
          className="field-hint"
          role="status"
        >
          {disabledReasons[0]}
        </p>
      ) : null}
      <div className="decision-actions">
        <button
          type="submit"
          className="btn btn-primary"
          disabled={submitDisabled}
          aria-describedby={
            disabledReasons.length > 0 ? "count-create-disable-reason" : undefined
          }
        >
          {pending
            ? "Starting count…"
            : previous
              ? "Start recount"
              : "Start count"}
        </button>
        <Link className="btn" href="/inventory/cycle-counts">
          Cancel
        </Link>
      </div>
    </form>
  );
}

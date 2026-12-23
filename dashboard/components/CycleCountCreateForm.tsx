"use client";

import Link from "next/link";
import { useActionState, useMemo, useState } from "react";

import { createCountAction } from "@/app/(app)/inventory/cycle-counts/actions";
import { EmptyState } from "@/components/ui/EmptyState";
import type {
  MaterialMaster,
  StockCountSession,
  StockLocation,
} from "@/domain/types";
import {
  INITIAL_CYCLE_COUNT_CREATE_STATE,
  countStatusLabel,
} from "@/lib/cycle-counts";

type ScopeType = "all" | "category" | "materials";

export function CycleCountCreateForm({
  locations,
  materials,
  previous = null,
}: {
  locations: StockLocation[];
  materials: MaterialMaster[];
  previous?: StockCountSession | null;
}) {
  const [state, formAction, pending] = useActionState(
    createCountAction,
    INITIAL_CYCLE_COUNT_CREATE_STATE,
  );
  const [locationId, setLocationId] = useState(
    previous?.location_id ?? locations[0]?.id ?? "",
  );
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
  const [category, setCategory] = useState(
    previous?.scope.category ?? categories[0] ?? "",
  );
  const [selectedIds, setSelectedIds] = useState<string[]>(
    previous?.scope.material_ids ?? [],
  );
  const [blindCount, setBlindCount] = useState(
    previous?.blind_count ?? true,
  );
  const [materialSearch, setMaterialSearch] = useState("");
  const locked = previous !== null;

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
    setSelectedIds((current) =>
      current.includes(materialId)
        ? current.filter((id) => id !== materialId)
        : [...current, materialId],
    );
  }

  const submitDisabled =
    pending ||
    !locationId ||
    (scopeType === "category" && !category) ||
    (scopeType === "materials" && selectedIds.length === 0);

  return (
    <form action={formAction} className="cycle-count-form">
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
              : "MVP counts one location per session. Inactive locations are excluded."}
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
            <option value="all">All active materials at this location</option>
            <option value="category">Single material category</option>
            <option value="materials">Selected materials</option>
          </select>
          <span className="field-hint">
            {locked
              ? "Locked to the previous count's scope."
              : "Lines are created for both new and used conditions so found stock can be counted."}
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
            onChange={(event) => setMaterialSearch(event.target.value)}
            placeholder="Code, name, barcode or part number"
            autoComplete="off"
            disabled={locked}
          />
          <span className="field-hint">
            {selectedIds.length} selected · inactive materials are excluded.
          </span>
          <div className="count-material-picker" role="group" aria-label="Select materials to count">
            {filteredMaterials.length === 0 ? (
              <EmptyState
                title="No active materials match"
                body="Check the search or add materials to the master first."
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
          defaultValue={previous ? "" : ""}
          placeholder="Shift, reason or counter note"
        />
      </div>

      <div className="field field-check">
        <input
          id="count-blind"
          name="blind_count"
          type="checkbox"
          checked={blindCount}
          onChange={(event) => setBlindCount(event.target.checked)}
          disabled={locked}
        />
        <label htmlFor="count-blind">
          Blind count — hide expected quantities and variances until submit
        </label>
        <span className="field-hint">
          {locked
            ? "Locked to the previous count's blind setting."
            : "Recommended. Unchecking shows expected stock and live variances during counting; the setting is recorded in the audit trail."}
        </span>
      </div>

      <div className="decision-actions">
        <button
          type="submit"
          className="btn btn-primary"
          disabled={submitDisabled}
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

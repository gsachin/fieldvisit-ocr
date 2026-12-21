// MW-08: pure form helpers for the material global minimum + per-location
// minimum overrides (S2 Material form). Stock fields remain editable by
// INVENTORY_ROLES; backend remains the source of truth for validation and
// inactive-location rules.

import type { MaterialLocationMinimum, StockLocation } from "@/domain/types";

export const LOCATION_MINIMUM_FIELD_PREFIX = "location_min_";
export const MAX_LOCATION_MINIMUM = 1_000_000;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface LocationMinimumValue {
  locationId: string;
  minimumLevel: number | null;
}

export interface ParsedLocationMinimums {
  values: LocationMinimumValue[];
  error: string | null;
}

export interface LocationMinimumChange {
  locationId: string;
  minimumLevel: number | null;
}

export interface LocationMinimumTarget {
  location: StockLocation;
  override: number | null;
  inactiveOverride: boolean;
}

export function locationMinimumFieldName(locationId: string): string {
  return `${LOCATION_MINIMUM_FIELD_PREFIX}${locationId}`;
}

/** Parse the per-location inputs rendered by MaterialForm. Blank = clear. */
export function parseLocationMinimumEntries(
  entries: Iterable<[string, unknown]>,
): ParsedLocationMinimums {
  const seen = new Map<string, unknown>();
  for (const [key, value] of entries) {
    if (!key.startsWith(LOCATION_MINIMUM_FIELD_PREFIX)) continue;
    const locationId = key.slice(LOCATION_MINIMUM_FIELD_PREFIX.length);
    if (!UUID_PATTERN.test(locationId)) continue;
    if (seen.has(locationId)) {
      return {
        values: [],
        error: "Each location can have only one minimum threshold.",
      };
    }
    seen.set(locationId, value);
  }
  const values: LocationMinimumValue[] = [];
  for (const [locationId, raw] of seen) {
    const text = typeof raw === "string" ? raw.trim() : "";
    if (!text) {
      values.push({ locationId, minimumLevel: null });
      continue;
    }
    const parsed = Number(text);
    if (
      !Number.isFinite(parsed) ||
      parsed < 0 ||
      parsed > MAX_LOCATION_MINIMUM
    ) {
      return {
        values: [],
        error:
          "Each per-location minimum must be zero or a positive number up to 1,000,000.",
      };
    }
    values.push({ locationId, minimumLevel: parsed });
  }
  return { values, error: null };
}

/**
 * Diff submitted per-location values against the material's current overrides.
 * Unchanged values (including retained inactive overrides) are skipped so the
 * backend does not reject an unchanged inactive location; blanks on existing
 * overrides emit an explicit null clear.
 */
export function diffLocationMinimums(
  submitted: readonly LocationMinimumValue[],
  existing: Record<string, number | null | undefined>,
): LocationMinimumChange[] {
  const changes: LocationMinimumChange[] = [];
  for (const item of submitted) {
    const current = existing[item.locationId];
    if (item.minimumLevel === null) {
      if (current !== null && current !== undefined) {
        changes.push({ locationId: item.locationId, minimumLevel: null });
      }
      continue;
    }
    if (current === null || current === undefined) {
      changes.push({
        locationId: item.locationId,
        minimumLevel: item.minimumLevel,
      });
      continue;
    }
    if (Number(current) !== item.minimumLevel) {
      changes.push({
        locationId: item.locationId,
        minimumLevel: item.minimumLevel,
      });
    }
  }
  return changes;
}

/** Locations shown in the expandable per-location minimum list. */
export function locationMinimumTargets(
  locations: readonly StockLocation[],
  overrides: readonly MaterialLocationMinimum[],
): LocationMinimumTarget[] {
  const overrideById = new Map(
    overrides.map((item) => [item.location_id, item.minimum_level]),
  );
  const targets: LocationMinimumTarget[] = [];
  const byId = new Map(locations.map((location) => [location.id, location]));
  for (const location of locations) {
    if (!location.active) continue;
    const override = overrideById.get(location.id) ?? null;
    targets.push({ location, override, inactiveOverride: false });
  }
  for (const override of overrides) {
    const location = byId.get(override.location_id);
    if (!location || location.active) continue;
    targets.push({
      location,
      override: override.minimum_level,
      inactiveOverride: true,
    });
  }
  targets.sort((left, right) =>
    left.location.code.localeCompare(right.location.code),
  );
  return targets;
}

export function overrideMap(
  overrides: readonly MaterialLocationMinimum[],
): Record<string, number | null> {
  const result: Record<string, number | null> = {};
  for (const item of overrides) {
    result[item.location_id] = item.minimum_level;
  }
  return result;
}

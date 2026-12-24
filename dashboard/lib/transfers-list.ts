// G04 / IU-019 / IU-020: stock transfer list URL state, filter validation and
// option labels. The backend accepts status, source_location_id,
// destination_location_id and material_id plus a keyset cursor. URL params are
// user-editable, so only allowlisted statuses, well-formed UUIDs and valid
// backend cursors are forwarded; invalid values produce visible validation
// messages instead of being silently cleared.

import type { MaterialMaster, StockLocation } from "../domain/types";
import { isUuid } from "./location-form";

export const TRANSFER_STATUS_OPTIONS = [
  { value: "dispatched", label: "Dispatched / in transit" },
  { value: "received", label: "Received" },
  { value: "cancelled", label: "Cancelled" },
] as const;

export type TransferStatusFilter =
  | ""
  | (typeof TRANSFER_STATUS_OPTIONS)[number]["value"];

export interface TransferListFilters {
  status: TransferStatusFilter;
  sourceLocationId: string;
  destinationLocationId: string;
  materialId: string;
  cursor: string;
}

export const EMPTY_TRANSFER_LIST_FILTERS: TransferListFilters = {
  status: "",
  sourceLocationId: "",
  destinationLocationId: "",
  materialId: "",
  cursor: "",
};

export type TransferListFilterField =
  | "status"
  | "source_location_id"
  | "destination_location_id"
  | "material_id"
  | "cursor";

export interface TransferListValidationIssue {
  field: TransferListFilterField;
  message: string;
}

export interface TransferListParamInput {
  status?: string | string[];
  source_location_id?: string | string[];
  destination_location_id?: string | string[];
  material_id?: string | string[];
  cursor?: string | string[];
}

const CURSOR_MAX_LENGTH = 500;
const CURSOR_PATTERN = /^[A-Za-z0-9_=-]+$/;

function singleParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return (value[0] ?? "").trim();
  return typeof value === "string" ? value.trim() : "";
}

/** Match the backend cursor encoding: base64url(`<iso datetime>|<uuid>`). */
export function isTransferCursor(
  value: string | null | undefined,
): value is string {
  if (
    typeof value !== "string" ||
    !value ||
    value.length > CURSOR_MAX_LENGTH ||
    !CURSOR_PATTERN.test(value)
  ) {
    return false;
  }
  try {
    const raw = Buffer.from(value, "base64url").toString("utf8");
    const separator = raw.lastIndexOf("|");
    if (separator <= 0) return false;
    const createdAt = raw.slice(0, separator);
    const rowId = raw.slice(separator + 1);
    return Number.isFinite(Date.parse(createdAt)) && isUuid(rowId);
  } catch {
    return false;
  }
}

export function parseTransferListParams(
  input: TransferListParamInput = {},
): {
  filters: TransferListFilters;
  issues: TransferListValidationIssue[];
} {
  const issues: TransferListValidationIssue[] = [];

  const rawStatus = singleParam(input.status);
  const status = TRANSFER_STATUS_OPTIONS.some(
    (option) => option.value === rawStatus,
  )
    ? (rawStatus as TransferStatusFilter)
    : "";
  if (rawStatus && !status) {
    issues.push({
      field: "status",
      message: "Unknown status. Use dispatched, received or cancelled.",
    });
  }

  function filterId(
    field: "source_location_id" | "destination_location_id" | "material_id",
    raw: string,
    message: string,
  ): string {
    if (!raw) return "";
    if (!isUuid(raw)) {
      issues.push({ field, message });
      return "";
    }
    return raw;
  }

  const sourceLocationId = filterId(
    "source_location_id",
    singleParam(input.source_location_id),
    "Source location filter is invalid. Choose a source location from the list.",
  );
  const destinationLocationId = filterId(
    "destination_location_id",
    singleParam(input.destination_location_id),
    "Destination location filter is invalid. Choose a destination location from the list.",
  );
  const materialId = filterId(
    "material_id",
    singleParam(input.material_id),
    "Material filter is invalid. Choose a material from the list.",
  );

  const rawCursor = singleParam(input.cursor);
  let cursor = "";
  if (rawCursor) {
    if (isTransferCursor(rawCursor)) {
      cursor = rawCursor;
    } else {
      issues.push({
        field: "cursor",
        message: "Page link is invalid. Start from the first page.",
      });
    }
  }

  return {
    filters: {
      status,
      sourceLocationId,
      destinationLocationId,
      materialId,
      cursor,
    },
    issues,
  };
}

export function hasTransferListFilters(
  filters: Pick<
    TransferListFilters,
    "status" | "sourceLocationId" | "destinationLocationId" | "materialId"
  >,
): boolean {
  return Boolean(
    filters.status ||
      filters.sourceLocationId ||
      filters.destinationLocationId ||
      filters.materialId,
  );
}

export function buildTransferListQuery(
  filters: TransferListFilters,
  limit = 50,
): string {
  const query = new URLSearchParams({ limit: String(limit) });
  if (filters.status) query.set("status", filters.status);
  if (filters.sourceLocationId) {
    query.set("source_location_id", filters.sourceLocationId);
  }
  if (filters.destinationLocationId) {
    query.set("destination_location_id", filters.destinationLocationId);
  }
  if (filters.materialId) query.set("material_id", filters.materialId);
  if (filters.cursor) query.set("cursor", filters.cursor);
  return query.toString();
}

export function buildTransferListHref(
  filters: Partial<TransferListFilters> = {},
): string {
  const query = new URLSearchParams();
  if (filters.status) query.set("status", filters.status);
  if (filters.sourceLocationId) {
    query.set("source_location_id", filters.sourceLocationId);
  }
  if (filters.destinationLocationId) {
    query.set("destination_location_id", filters.destinationLocationId);
  }
  if (filters.materialId) query.set("material_id", filters.materialId);
  if (filters.cursor) query.set("cursor", filters.cursor);
  const search = query.toString();
  return search ? `/inventory/transfers?${search}` : "/inventory/transfers";
}

export interface TransferFilterOption {
  value: string;
  label: string;
}

function fallbackOption(
  value: string,
  label: string,
): TransferFilterOption | null {
  return value
    ? { value, label: `${label} (${value.slice(0, 8)}…)` }
    : null;
}

export function locationFilterOptions(
  locations: StockLocation[],
  selectedId: string,
): TransferFilterOption[] {
  const options = locations.map((location) => ({
    value: location.id,
    label: `${location.code} · ${location.name}${
      location.active ? "" : " (inactive)"
    }`,
  }));
  if (selectedId && !options.some((option) => option.value === selectedId)) {
    const fallback = fallbackOption(selectedId, "Selected location not loaded");
    if (fallback) options.unshift(fallback);
  }
  return options;
}

export function materialFilterOptions(
  materials: MaterialMaster[],
  selectedId: string,
): TransferFilterOption[] {
  const options = materials.map((material) => ({
    value: material.id,
    label: `${material.code} · ${material.name}${
      material.active ? "" : " (inactive)"
    }`,
  }));
  if (selectedId && !options.some((option) => option.value === selectedId)) {
    const fallback = fallbackOption(selectedId, "Selected material not loaded");
    if (fallback) options.unshift(fallback);
  }
  return options;
}

function errorCode(error: unknown): string | null {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
    ? (error as { code: string }).code
    : null;
}

/** Trusted transfer-detail load error copy; never render raw backend text. */
export function transferDetailLoadError(error: unknown): string {
  switch (errorCode(error)) {
    case "FORBIDDEN":
      return "Your role cannot view this transfer.";
    case "NOT_FOUND":
      return "This transfer could not be found.";
    case "SESSION_INVALID":
    case "ACTOR_REQUIRED":
    case "UNAUTHORIZED":
      return "Your session has expired or could not be verified. Sign in again to continue.";
    default:
      return "The transfer could not load. Check your connection and try again.";
  }
}

/** Trusted list-load error copy; never render raw backend or network text. */
export function transferListLoadError(error: unknown): string {
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code?: unknown }).code === "string"
      ? (error as { code: string }).code
      : null;
  switch (code) {
    case "VALIDATION_FAILED":
      return "Check the selected filters or page link and try again.";
    case "FORBIDDEN":
      return "Your role cannot view stock transfers.";
    case "SESSION_INVALID":
    case "ACTOR_REQUIRED":
    case "UNAUTHORIZED":
      return "Your session has expired or could not be verified. Sign in again to continue.";
    case "LOCATION_INACTIVE":
      return "A selected stock location is inactive. Choose another location filter.";
    default:
      return "Stock transfers could not load. Check your connection and try again.";
  }
}

/**
 * Pure helpers for the US-MM-10 inventory ledger filter controls.
 *
 * Search params are user-editable, so only allow-listed movement types and
 * well-formed UUIDs/dates are forwarded to INV; everything else is dropped.
 * An inverted date range is rejected before the request because the API
 * answers 422 for it. Dates expand to inclusive UTC day boundaries, matching
 * the backend, which treats naive ledger timestamps as UTC.
 */

import { isIsoDate } from "./finance-export";

export const LEDGER_TRANSACTION_TYPES = [
  "used",
  "damaged",
  "returned",
  "replaced",
  "adjustment",
  "opening",
  "received",
  "transfer_out",
  "transfer_in",
] as const;

export type LedgerTransactionType = (typeof LEDGER_TRANSACTION_TYPES)[number];

const LEDGER_PAGE_LIMIT = "50";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CURSOR_PATTERN = /^[A-Za-z0-9_=-]+$/;

export interface LedgerSearchParams {
  type?: string;
  location?: string;
  centre?: string;
  from?: string;
  to?: string;
  cursor?: string;
}

export interface LedgerFilters {
  type: LedgerTransactionType | "";
  location: string;
  centre: string;
  from: string;
  to: string;
}

export interface LedgerQuery {
  filters: LedgerFilters;
  /** Query string for `GET /v1/inventory/transactions`, without the `?`. */
  query: string;
  active: boolean;
  /** Set when the supplied range cannot be sent to the API. */
  error: string | null;
}

function normaliseType(value: string | undefined): LedgerTransactionType | "" {
  return (LEDGER_TRANSACTION_TYPES as readonly string[]).includes(value ?? "")
    ? (value as LedgerTransactionType)
    : "";
}

function normaliseUuid(value: string | undefined): string {
  return value && UUID_PATTERN.test(value) ? value : "";
}

function normaliseDate(value: string | undefined): string {
  return isIsoDate(value) ? value : "";
}

function baseParams(filters: LedgerFilters): URLSearchParams {
  const params = new URLSearchParams();
  params.set("limit", LEDGER_PAGE_LIMIT);
  if (filters.type) params.set("transaction_type", filters.type);
  if (filters.location) params.set("location_id", filters.location);
  if (filters.centre) params.set("centre_id", filters.centre);
  if (filters.from) params.set("date_from", `${filters.from}T00:00:00Z`);
  if (filters.to) params.set("date_to", `${filters.to}T23:59:59Z`);
  return params;
}

/**
 * A cursor is opaque base64url of `created_at|uuid`. Only a value this
 * dashboard could have received is accepted, so hand-edited URLs cannot
 * make the API raise a 422.
 */
export function isLedgerCursor(
  value: string | null | undefined,
): value is string {
  if (!value || value.length > 200 || !CURSOR_PATTERN.test(value)) return false;
  let raw: string;
  try {
    raw = Buffer.from(value, "base64url").toString("utf8");
  } catch {
    return false;
  }
  const separator = raw.lastIndexOf("|");
  if (separator <= 0) return false;
  const createdAt = raw.slice(0, separator);
  const rowId = raw.slice(separator + 1);
  return (
    UUID_PATTERN.test(rowId) && !Number.isNaN(Date.parse(createdAt))
  );
}

export function parseLedgerFilters(
  input: LedgerSearchParams = {},
): LedgerQuery {
  const filters: LedgerFilters = {
    type: normaliseType(input.type),
    location: normaliseUuid(input.location),
    centre: normaliseUuid(input.centre),
    from: normaliseDate(input.from),
    to: normaliseDate(input.to),
  };
  const active = Boolean(
    filters.type ||
      filters.location ||
      filters.centre ||
      filters.from ||
      filters.to,
  );

  const params = baseParams(filters);
  let error: string | null = null;
  if (filters.from && filters.to && filters.from > filters.to) {
    error = "The date range is invalid: From must be on or before To.";
    params.delete("date_from");
    params.delete("date_to");
  }
  if (isLedgerCursor(input.cursor)) params.set("cursor", input.cursor);

  return { filters, query: params.toString(), active, error };
}

/** Keeps the active filters when paging to an older ledger page. */
export function buildLedgerHref(
  filters: LedgerFilters,
  cursor?: string | null,
): string {
  const params = baseParams(filters);
  if (isLedgerCursor(cursor)) params.set("cursor", cursor);
  return `/inventory?${params.toString()}`;
}

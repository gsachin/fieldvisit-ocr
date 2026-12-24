/**
 * MDA-161: recorded supplier-receipt list date filters.
 *
 * Date inputs select UTC calendar days and are labelled "(UTC)" on the page
 * (same contract as the inventory ledger). The list query sends a half-open
 * UTC range: `date_from` is inclusive and `date_to_exclusive` is the next
 * day's 00:00:00Z, so receipts in the final sub-second of the To day (for
 * example 23:59:59.500Z) are included exactly once while next-day midnight is
 * excluded.
 */

import { isIsoDate } from "./finance-export";
import { isLedgerCursor } from "./inventory-ledger";
import { RECEIPT_PAGE_LIMIT } from "./supplier-receipts";

export const RECEIPTS_PAGE_SIZE = Number(RECEIPT_PAGE_LIMIT);
export const RECEIPT_TRAIL_MAX = 20;

export interface ReceiptListFilters {
  supplier: string;
  materialId: string;
  reference: string;
  locationId: string;
  from: string;
  to: string;
}

export interface ReceiptDateValidation {
  /** Valid YYYY-MM-DD values that may be sent to the API ("" when absent). */
  from: string;
  to: string;
  /** Raw typed values, preserved for the inputs when invalid. */
  rawFrom: string;
  rawTo: string;
  fromError: string | null;
  toError: string | null;
  rangeError: string | null;
}

export function validateReceiptDates(
  fromRaw: string | undefined,
  toRaw: string | undefined,
): ReceiptDateValidation {
  const rawFrom = (fromRaw ?? "").trim();
  const rawTo = (toRaw ?? "").trim();
  const fromValid = !rawFrom || isIsoDate(rawFrom);
  const toValid = !rawTo || isIsoDate(rawTo);
  const fromError =
    rawFrom && !fromValid ? "Enter a valid From date (YYYY-MM-DD)." : null;
  const toError =
    rawTo && !toValid ? "Enter a valid To date (YYYY-MM-DD)." : null;
  const rangeError =
    fromValid && toValid && rawFrom && rawTo && rawFrom > rawTo
      ? "From must be on or before To."
      : null;
  return {
    from: fromValid ? rawFrom : "",
    to: toValid ? rawTo : "",
    rawFrom,
    rawTo,
    fromError,
    toError,
    rangeError,
  };
}

/** Inclusive UTC start instant for a YYYY-MM-DD calendar day. */
export function receiptUtcDayStart(value: string): string | null {
  return isIsoDate(value) ? `${value}T00:00:00Z` : null;
}

/** Exclusive UTC end instant (next day 00:00:00Z) for a YYYY-MM-DD day. */
export function receiptUtcNextDayStart(value: string): string | null {
  if (!isIsoDate(value)) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  const next = new Date(parsed.getTime() + 24 * 60 * 60 * 1000);
  return `${next.toISOString().slice(0, 10)}T00:00:00Z`;
}

/** Query string (without `?`) for `GET /v1/inventory/receipts`. */
export function buildReceiptListViewQuery(input: {
  supplier?: string;
  materialId?: string;
  locationId?: string;
  reference?: string;
  from?: string;
  to?: string;
  cursor?: string | null;
}): string {
  const params = new URLSearchParams({ limit: RECEIPT_PAGE_LIMIT });
  if (input.supplier) params.set("supplier", input.supplier);
  if (input.materialId) params.set("material_id", input.materialId);
  if (input.locationId) params.set("location_id", input.locationId);
  if (input.reference) params.set("q", input.reference);
  const from = input.from ? receiptUtcDayStart(input.from) : null;
  const toExclusive = input.to ? receiptUtcNextDayStart(input.to) : null;
  if (from) params.set("date_from", from);
  if (toExclusive) params.set("date_to_exclusive", toExclusive);
  if (input.cursor && isLedgerCursor(input.cursor)) {
    params.set("cursor", input.cursor);
  }
  return params.toString();
}

/** Recorded-list filter URL parameters (`filter_*`) for the active filters. */
export function receiptFilterParams(
  filters: ReceiptListFilters,
): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.supplier) params.set("filter_supplier", filters.supplier);
  if (filters.materialId) {
    params.set("filter_material_id", filters.materialId);
  }
  if (filters.reference) params.set("filter_q", filters.reference);
  if (filters.locationId) {
    params.set("filter_location_id", filters.locationId);
  }
  if (filters.from) params.set("filter_from", filters.from);
  if (filters.to) params.set("filter_to", filters.to);
  return params;
}

function encodeTrail(cursors: string[]): string {
  const bytes = new TextEncoder().encode(JSON.stringify(cursors));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}

export function decodeReceiptTrail(
  raw: string | undefined | null,
): string[] {
  if (!raw || raw.length > 4096) return [];
  try {
    const normalized = raw.replaceAll("-", "+").replaceAll("_", "/");
    const padded =
      normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is string =>
          typeof item === "string" && isLedgerCursor(item),
      )
      .slice(0, RECEIPT_TRAIL_MAX);
  } catch {
    return [];
  }
}

/**
 * Cursor trail for Previous/First paging. `trail` is the encoded cursor
 * stack; legacy `?cursor=` URLs from the old one-way pager become a
 * single-entry trail.
 */
export function parseReceiptTrail(params: {
  trail?: string;
  cursor?: string;
}): string[] {
  const trail = decodeReceiptTrail(params.trail);
  if (trail.length > 0) return trail;
  const rawCursor = (params.cursor ?? "").trim();
  return isLedgerCursor(rawCursor) ? [rawCursor] : [];
}

/** Builds a /inventory/receipts href preserving filters and the cursor trail. */
export function buildReceiptsHref(
  filters: ReceiptListFilters,
  trail: string[] = [],
): string {
  const params = receiptFilterParams(filters);
  const validTrail = trail
    .filter((cursor) => isLedgerCursor(cursor))
    .slice(0, RECEIPT_TRAIL_MAX);
  if (validTrail.length > 0) params.set("trail", encodeTrail(validTrail));
  const query = params.toString();
  return query ? `/inventory/receipts?${query}` : "/inventory/receipts";
}

/** Pager summary: "Page X of Y · showing A–B of N receipts". */
export function receiptsPageSummary(
  page: number,
  itemCount: number,
  totalCount: number | null | undefined,
): string {
  if (typeof totalCount === "number" && totalCount === 0) return "0 receipts";
  const start = (page - 1) * RECEIPTS_PAGE_SIZE + 1;
  if (itemCount === 0) return `Page ${page} · no receipts on this page`;
  const end =
    typeof totalCount === "number"
      ? Math.min(start + itemCount - 1, totalCount)
      : start + itemCount - 1;
  if (typeof totalCount !== "number") {
    return `Page ${page} · showing ${start}–${end} receipts`;
  }
  const totalPages = Math.max(1, Math.ceil(totalCount / RECEIPTS_PAGE_SIZE));
  return `Page ${page} of ${totalPages} · showing ${start}–${end} of ${totalCount} receipts`;
}

/** Map backend date-range 422 fields onto the inline From/To fields. */
export function mapReceiptDateFieldErrors(
  fields: { field: string; message: string }[] | undefined,
): { from: string | null; to: string | null } {
  let from: string | null = null;
  let to: string | null = null;
  for (const field of fields ?? []) {
    const message = (field.message ?? "").replace(/^Value error,\s*/i, "");
    if (field.field === "date_from" && !from) from = message;
    if (
      (field.field === "date_to" || field.field === "date_to_exclusive") &&
      !to
    ) {
      to = message;
    }
  }
  return { from, to };
}

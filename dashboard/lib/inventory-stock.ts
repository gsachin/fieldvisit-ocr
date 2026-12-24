// MW-01.3/MW-08: pure helpers for the Inventory stock-on-hand read model
// controls (availability cursor/filters/status thresholds), pending summary
// labels and nav badge text.

import { isLedgerCursor } from "./inventory-ledger";
import { stockStatusLabel } from "./format";

export const STOCK_PAGE_LIMIT = 50;

export const STOCK_VIEW_OPTIONS = [
  { value: "", label: "All stock" },
  { value: "new_for_replacement", label: "New for replacement" },
  { value: "used_collected", label: "Used collected" },
] as const;

export type StockView = "" | "new_for_replacement" | "used_collected";

// MW-08/DEC-03 status filter allow-list. "low" mirrors the backend alias for
// out_of_stock | below_minimum used by the Inventory summary card link.
export const STOCK_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "low", label: "Needs replenishment" },
  { value: "out_of_stock", label: "Out of stock" },
  { value: "below_minimum", label: "Below minimum" },
  { value: "in_stock", label: "In stock" },
  { value: "no_minimum_set", label: "No minimum set" },
] as const;

export type StockStatusFilter =
  | ""
  | "low"
  | "out_of_stock"
  | "below_minimum"
  | "in_stock"
  | "no_minimum_set";

export const LOW_STOCK_STATUSES = ["out_of_stock", "below_minimum"] as const;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PART_MAX_LENGTH = 120;

export interface StockSearchParams {
  stock_location?: string;
  stock_view?: string;
  stock_status?: string;
  stock_part?: string;
  stock_cursor?: string;
}

export interface StockFilters {
  location: string;
  view: StockView;
  status: StockStatusFilter;
  part: string;
  cursor: string;
}

export interface StockQuery {
  filters: StockFilters;
  /** Query string for GET /v1/inventory/availability without the leading ?. */
  query: string;
  active: boolean;
}

function normaliseView(value: string | undefined): StockView {
  return (STOCK_VIEW_OPTIONS as readonly { value: string }[]).some(
    (option) => option.value === (value ?? ""),
  )
    ? ((value ?? "") as StockView)
    : "";
}

function normaliseStatus(value: string | undefined): StockStatusFilter {
  return (STOCK_STATUS_OPTIONS as readonly { value: string }[]).some(
    (option) => option.value === (value ?? ""),
  )
    ? ((value ?? "") as StockStatusFilter)
    : "";
}

function normalisePart(value: string | undefined): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed || trimmed.length > PART_MAX_LENGTH) return "";
  return trimmed;
}

export function parseStockFilters(input: StockSearchParams = {}): StockQuery {
  const location =
    input.stock_location && UUID_PATTERN.test(input.stock_location)
      ? input.stock_location
      : "";
  const view = normaliseView(input.stock_view);
  const status = normaliseStatus(input.stock_status);
  const part = normalisePart(input.stock_part);
  const cursor = isLedgerCursor(input.stock_cursor) ? input.stock_cursor : "";
  const params = new URLSearchParams({
    limit: String(STOCK_PAGE_LIMIT),
    include_inactive: "false",
  });
  if (location) params.set("location_id", location);
  if (view) params.set("view", view);
  if (status) params.set("stock_status", status);
  if (part) params.set("part", part);
  if (cursor) params.set("cursor", cursor);
  return {
    filters: { location, view, status, part, cursor },
    query: params.toString(),
    active: Boolean(location || view || status || part),
  };
}

export function stockViewLabel(view: string | null | undefined): string {
  return (
    STOCK_VIEW_OPTIONS.find((option) => option.value === (view ?? ""))?.label ??
    "All stock"
  );
}

export function stockStatusFilterLabel(
  status: string | null | undefined,
): string {
  return (
    STOCK_STATUS_OPTIONS.find((option) => option.value === (status ?? ""))
      ?.label ?? "All statuses"
  );
}

/** Compact age text for the Inventory pending summary link/panel aside. */
export function pendingSummaryAgeLabel(
  minutes: number | null | undefined,
): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) {
    return "—";
  }
  const total = Math.max(0, Math.floor(minutes));
  if (total < 1) return "just now";
  if (total < 60) return `${total}m`;
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (hours < 24) return mins ? `${hours}h ${mins}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  const remHours = hours % 24;
  return remHours ? `${days}d ${remHours}h` : `${days}d`;
}

/** MW-10 nav badge text: hidden for zero, exact count for queues >100. */
export function formatPendingBadge(count: number | null | undefined): string {
  if (!count || count <= 0) return "";
  return String(Math.floor(count));
}

/** MW-10: system notice when a proposal had no other eligible approver. */
export const APPROVER_ASSIGNMENT_HREF = "/admin/users#new-staff-account";

export interface NoApproverGuidance {
  detail: string;
  actionHref: string | null;
  actionLabel: string | null;
}

/** IU-007: actionable next step when no other eligible approver exists. */
export function noApproverGuidance(input: {
  canManageUsers: boolean;
  isSubmitter: boolean;
}): NoApproverGuidance {
  if (input.canManageUsers) {
    return {
      detail:
        "Assign another inventory approver from Users & roles. Existing movements marked no-approver are notified automatically once another eligible approver is active.",
      actionHref: APPROVER_ASSIGNMENT_HREF,
      actionLabel: "Assign another approver",
    };
  }
  if (input.isSubmitter) {
    return {
      detail:
        "Ask a system administrator to assign another inventory approver, or withdraw this proposal with a reason and resubmit once another approver is available.",
      actionHref: "#inventory-decision",
      actionLabel: "Go to withdraw form",
    };
  }
  return {
    detail:
      "Ask a system administrator to assign another inventory approver. An inventory approver can reject or withdraw this proposal with a reason.",
    actionHref: "#inventory-decision",
    actionLabel: "Review decision options",
  };
}

export function pendingNoApproverNotice(
  summary: { no_approver_pending_count?: number | null } | null | undefined,
): string | null {
  const count = summary?.no_approver_pending_count ?? 0;
  if (count <= 0) return null;
  return `No other approver available for ${count} pending movement${
    count === 1 ? "" : "s"
  } — assign another inventory approver.`;
}

/** S4 row-age highlight: pending items older than 24h are flagged. */
export function isPendingAged(
  createdAt: string,
  thresholdHours = 24,
  nowMs: number = Date.now(),
): boolean {
  const created = Date.parse(createdAt);
  if (Number.isNaN(created)) return false;
  return nowMs - created > thresholdHours * 60 * 60 * 1000;
}

/** MW-07: negative on-hand flags the audited exception status in stock views. */
export function effectiveStockStatus(row: {
  negative_exception?: boolean;
  stock_status: string;
}): string {
  return row.negative_exception ? "negative_exception" : row.stock_status;
}

/** MW-08: effective minimum source label shown beside the threshold. */
export function minimumSourceLabel(
  source: string | null | undefined,
): string {
  switch (source) {
    case "location":
      return "Location override";
    case "material":
      return "Global minimum";
    case "none":
      return "No minimum set";
    default:
      return "—";
  }
}

/** MW-08: row-level reorder text; zero shortfall renders an em dash. */
export function stockReorderLabel(
  quantity: number | null | undefined,
): string {
  if (quantity === null || quantity === undefined) return "—";
  return quantity > 0 ? `Reorder ${quantity}` : "—";
}

export interface MaterialStockSummary {
  hasRows: boolean;
  status: string;
  belowCount: number;
  outCount: number;
  lowCount: number;
  lowLocations: number;
  totalOnHand: number;
  totalAvailable: number;
  hasActivity: boolean;
  negativeException: boolean;
}

/**
 * MW-08 materials-list aggregate across availability rows. A material is only
 * low when a location row is below_minimum/out_of_stock; no_minimum_set rows
 * are excluded from low counts by the backend contract.
 */
export function summarizeMaterialStock(
  rows: Array<{
    location_id?: string | null;
    location_code: string;
    on_hand: number;
    proposed: number;
    available: number;
    stock_status: string;
    last_activity_at?: string | null;
    negative_exception?: boolean;
  }>,
): MaterialStockSummary {
  const belowCount = rows.filter(
    (row) => row.stock_status === "below_minimum",
  ).length;
  const outCount = rows.filter(
    (row) => row.stock_status === "out_of_stock",
  ).length;
  const lowRows = rows.filter(
    (row) =>
      row.stock_status === "below_minimum" ||
      row.stock_status === "out_of_stock",
  );
  const lowLocations = new Set(
    lowRows.map((row) => row.location_id ?? row.location_code),
  ).size;
  const negativeException = rows.some((row) => row.negative_exception);
  let status = "no_minimum_set";
  if (negativeException) status = "negative_exception";
  else if (outCount > 0) status = "out_of_stock";
  else if (belowCount > 0) status = "below_minimum";
  else if (rows.some((row) => row.stock_status === "in_stock")) {
    status = "in_stock";
  } else if (
    rows.some((row) => row.stock_status === "no_minimum_set")
  ) {
    status = "no_minimum_set";
  }
  return {
    hasRows: rows.length > 0,
    status,
    belowCount,
    outCount,
    lowCount: belowCount + outCount,
    lowLocations,
    totalOnHand: rows.reduce((sum, row) => sum + row.on_hand, 0),
    totalAvailable: rows.reduce((sum, row) => sum + row.available, 0),
    hasActivity: rows.some((row) => Boolean(row.last_activity_at)),
    negativeException,
  };
}

/** MW-08 materials-list availability headline (e.g. "2 below minimum at 1 location"). */
export function materialStockHeadline(
  summary: MaterialStockSummary,
  unit: string,
): string {
  if (!summary.hasRows) return "No stock row in availability";
  const availableText = `Available ${summary.totalAvailable} ${unit} of ${summary.totalOnHand} on hand`;
  if (summary.lowCount > 0) {
    const parts: string[] = [];
    if (summary.belowCount > 0) {
      parts.push(`${summary.belowCount} below minimum`);
    }
    if (summary.outCount > 0) {
      parts.push(`${summary.outCount} out of stock`);
    }
    const locationText = `${summary.lowLocations} location${
      summary.lowLocations === 1 ? "" : "s"
    }`;
    return `${parts.join(" · ")} at ${locationText} · ${availableText}`;
  }
  if (summary.negativeException) {
    return `Negative stock exception · ${availableText}`;
  }
  return `${stockStatusLabel(summary.status)} · ${availableText}`;
}

/**
 * MW-08 materials-list "Record stock" prefill: prefer a low/zero location so
 * the user lands on the location that needs replenishment.
 */
export function replenishmentLocationId(
  rows: Array<{
    location_id?: string | null;
    location_code: string;
    on_hand: number;
    proposed: number;
    stock_status: string;
    last_activity_at?: string | null;
    negative_exception?: boolean;
  }>,
  fallback?: string | null,
): string {
  const target = rows.find(
    (row) =>
      row.negative_exception ||
      row.stock_status === "out_of_stock" ||
      row.stock_status === "below_minimum" ||
      (row.on_hand === 0 && row.proposed === 0 && !row.last_activity_at),
  );
  if (target?.location_id) return target.location_id;
  return fallback ?? "";
}

// MW-08 materials-list filter chips: "Below minimum" (status below_minimum)
// and "No stock" (status out_of_stock). Availability rows are the source.
export const MATERIAL_STOCK_FILTER_OPTIONS = [
  { value: "", label: "All materials" },
  { value: "below", label: "Below minimum" },
  { value: "out", label: "No stock" },
] as const;

export type MaterialStockFilter = "" | "below" | "out";

export function parseMaterialStockFilter(
  value: string | undefined,
): MaterialStockFilter {
  return (MATERIAL_STOCK_FILTER_OPTIONS as readonly { value: string }[]).some(
    (option) => option.value === (value ?? ""),
  )
    ? ((value ?? "") as MaterialStockFilter)
    : "";
}

export function materialMatchesStockFilter(
  rows: Array<{ stock_status: string }>,
  filter: MaterialStockFilter,
): boolean {
  if (!filter) return true;
  if (filter === "below") {
    return rows.some((row) => row.stock_status === "below_minimum");
  }
  return rows.some((row) => row.stock_status === "out_of_stock");
}

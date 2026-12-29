// G12 / MDA-119..122: commercial register filter parsing/URL state, applied
// filter chips, quote identifier/version labels, KPI formatting and empty-state
// decisions.

import type {
  CommercialRegisterItem,
  CommercialRegisterSummary,
} from "../domain/types";
import { isIsoDate } from "./finance-export";
import { formatInrFromPaise } from "./format";
import { isLedgerCursor } from "./inventory-ledger";

export const QUOTE_STATUS_OPTIONS = [
  { value: "", label: "All quote statuses" },
  { value: "draft", label: "Draft" },
  { value: "pending_approval", label: "Pending approval" },
  // T14: approval and inventory gates before formal issuance.
  { value: "commercial_approved", label: "Commercial approved" },
  { value: "inventory_verified", label: "Inventory verified" },
  { value: "issued", label: "Issued" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
  { value: "expired", label: "Expired" },
] as const;

/** T14/D6: grand total = server total (taxable + GST) + contingency. */
export function quotationGrandTotalPaise(quote: {
  total_paise: number | null;
  contingency_paise?: number | null;
}): number | null {
  if (quote.total_paise === null) return null;
  if (quote.contingency_paise === null) return null;
  return quote.total_paise + (quote.contingency_paise ?? 0);
}

export const PO_STATUS_OPTIONS = [
  { value: "", label: "Any PO status" },
  { value: "none", label: "No PO yet" },
  { value: "draft", label: "PO draft" },
  { value: "pending_approval", label: "PO pending approval" },
  { value: "approved", label: "PO approved" },
  { value: "rejected", label: "PO rejected" },
] as const;

export const COMMERCIAL_REGISTER_LIMIT = 50;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CommercialRegisterFilters {
  q: string;
  status: string;
  po_status: string;
  centre_id: string;
  engineer_id: string;
  from_date: string;
  to_date: string;
  min_value: string;
  max_value: string;
  cursor: string;
}

export const EMPTY_COMMERCIAL_FILTERS: CommercialRegisterFilters = {
  q: "",
  status: "",
  po_status: "",
  centre_id: "",
  engineer_id: "",
  from_date: "",
  to_date: "",
  min_value: "",
  max_value: "",
  cursor: "",
};

export type CommercialFilterKey = Exclude<keyof CommercialRegisterFilters, "cursor">;

export interface CommercialFiltersParseResult {
  filters: CommercialRegisterFilters;
  query: string;
  summaryQuery: string;
  error: string | null;
}

function quoteStatusLabel(value: string): string {
  return (
    QUOTE_STATUS_OPTIONS.find((option) => option.value === value)?.label ?? value
  );
}

function poStatusLabel(value: string): string {
  return PO_STATUS_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

function parseRupees(raw: string): number | null | "invalid" {
  if (!raw) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return "invalid";
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return "invalid";
  return value;
}

function filterParams(
  filters: CommercialRegisterFilters,
): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);
  if (filters.po_status) params.set("po_status", filters.po_status);
  if (filters.centre_id) params.set("centre_id", filters.centre_id);
  if (filters.engineer_id) params.set("engineer_id", filters.engineer_id);
  if (filters.from_date) params.set("from_date", filters.from_date);
  if (filters.to_date) params.set("to_date", filters.to_date);
  if (filters.min_value) params.set("min_value", filters.min_value);
  if (filters.max_value) params.set("max_value", filters.max_value);
  return params;
}

export function parseCommercialRegisterFilters(input: {
  q?: string;
  status?: string;
  po_status?: string;
  centre_id?: string;
  engineer_id?: string;
  from_date?: string;
  to_date?: string;
  min_value?: string;
  max_value?: string;
  cursor?: string;
}): CommercialFiltersParseResult {
  const rawStatus = (input.status ?? "").trim();
  const status = rawStatus === "all" ? "" : rawStatus;
  const rawPoStatus = (input.po_status ?? "").trim();
  const poStatus = rawPoStatus === "all" ? "" : rawPoStatus;
  const filters: CommercialRegisterFilters = {
    q: (input.q ?? "").trim().slice(0, 200),
    status: QUOTE_STATUS_OPTIONS.some((option) => option.value === status)
      ? status
      : "",
    po_status: PO_STATUS_OPTIONS.some((option) => option.value === poStatus)
      ? poStatus
      : "",
    centre_id: (input.centre_id ?? "").trim(),
    engineer_id: (input.engineer_id ?? "").trim(),
    from_date: (input.from_date ?? "").trim(),
    to_date: (input.to_date ?? "").trim(),
    min_value: (input.min_value ?? "").trim(),
    max_value: (input.max_value ?? "").trim(),
    cursor: "",
  };

  let error: string | null = null;
  if (rawStatus && status && filters.status !== status) {
    error = "Choose a valid quotation status filter.";
  } else if (rawStatus && rawStatus !== "all" && !filters.status) {
    error = "Choose a valid quotation status filter.";
  }
  if (!error && rawPoStatus && rawPoStatus !== "all" && !filters.po_status) {
    error = "Choose a valid PO status filter.";
  }
  if (
    !error &&
    filters.centre_id &&
    !UUID_PATTERN.test(filters.centre_id)
  ) {
    error = "Centre filter is not a valid centre ID.";
  }
  if (
    !error &&
    filters.engineer_id &&
    !UUID_PATTERN.test(filters.engineer_id)
  ) {
    error = "Engineer filter must be a valid engineer ID (UUID).";
  }
  if (!error && filters.from_date && !isIsoDate(filters.from_date)) {
    error = "Enter a valid From date.";
  }
  if (!error && filters.to_date && !isIsoDate(filters.to_date)) {
    error = "Enter a valid To date.";
  }
  if (
    !error &&
    filters.from_date &&
    filters.to_date &&
    filters.from_date > filters.to_date
  ) {
    error = "From date must be on or before To date.";
  }
  const minPaise = parseRupees(filters.min_value);
  const maxPaise = parseRupees(filters.max_value);
  if (!error && minPaise === "invalid") {
    error = "Enter a valid minimum value in rupees.";
  }
  if (!error && maxPaise === "invalid") {
    error = "Enter a valid maximum value in rupees.";
  }
  if (
    !error &&
    typeof minPaise === "number" &&
    typeof maxPaise === "number" &&
    minPaise > maxPaise
  ) {
    error = "Minimum value must not exceed maximum value.";
  }

  const rawCursor = (input.cursor ?? "").trim();
  if (!error && rawCursor && !isLedgerCursor(rawCursor)) {
    error = "The page cursor is not valid. Start from the newest quotations.";
  }
  filters.cursor = rawCursor && isLedgerCursor(rawCursor) ? rawCursor : "";

  const api = filterParams(filters);
  if (typeof minPaise === "number") {
    api.set("min_value", String(Math.round(minPaise * 100)));
  }
  if (typeof maxPaise === "number") {
    api.set("max_value", String(Math.round(maxPaise * 100)));
  }
  const summaryQuery = api.toString();
  api.set("limit", String(COMMERCIAL_REGISTER_LIMIT));
  if (filters.cursor) api.set("cursor", filters.cursor);
  return {
    filters,
    query: api.toString(),
    summaryQuery,
    error,
  };
}

export function buildCommercialRegisterHref(
  filters: CommercialRegisterFilters,
  overrides: Partial<CommercialRegisterFilters> = {},
): string {
  const merged: CommercialRegisterFilters = {
    ...filters,
    ...overrides,
  };
  const changesFilter = Object.keys(overrides).some((key) => key !== "cursor");
  if ("cursor" in overrides) {
    merged.cursor = overrides.cursor ?? "";
  } else if (changesFilter) {
    merged.cursor = "";
  }
  const params = filterParams(merged);
  if (merged.cursor && isLedgerCursor(merged.cursor)) {
    params.set("cursor", merged.cursor);
  }
  const query = params.toString();
  return query ? `/commercial?${query}` : "/commercial";
}

export function removeCommercialFilterHref(
  filters: CommercialRegisterFilters,
  key: CommercialFilterKey,
): string {
  return buildCommercialRegisterHref(filters, { [key]: "" });
}

export interface CommercialFilterChip {
  key: CommercialFilterKey;
  label: string;
  value: string;
  href: string;
}

export function activeCommercialFilters(
  filters: CommercialRegisterFilters,
  options: { centreNames?: Record<string, string> } = {},
): CommercialFilterChip[] {
  const chips: CommercialFilterChip[] = [];
  const push = (key: CommercialFilterKey, label: string, value: string) => {
    if (!value) return;
    chips.push({
      key,
      label,
      value,
      href: removeCommercialFilterHref(filters, key),
    });
  };
  push("q", "Search", filters.q);
  if (filters.status) {
    push("status", "Quotation status", quoteStatusLabel(filters.status));
  }
  if (filters.po_status) {
    push("po_status", "PO status", poStatusLabel(filters.po_status));
  }
  if (filters.centre_id) {
    push(
      "centre_id",
      "Centre",
      options.centreNames?.[filters.centre_id] ?? filters.centre_id,
    );
  }
  if (filters.engineer_id) {
    push("engineer_id", "Engineer", filters.engineer_id);
  }
  if (filters.from_date) push("from_date", "From", filters.from_date);
  if (filters.to_date) push("to_date", "To", filters.to_date);
  if (filters.min_value) {
    push("min_value", "Min value", `₹${filters.min_value}`);
  }
  if (filters.max_value) {
    push("max_value", "Max value", `₹${filters.max_value}`);
  }
  return chips;
}

// --- Row labels / KPI formatting --------------------------------------------

export function quoteIdentifier(
  item: Pick<CommercialRegisterItem, "number" | "status" | "version">,
): string {
  if (item.number) return item.number;
  if (item.status === "pending_approval") {
    return "Pending approval · no number yet";
  }
  // T14: number is allocated only at send-for-acceptance (formal issuance).
  if (item.status === "commercial_approved") {
    return "Commercial approved · no number yet";
  }
  if (item.status === "inventory_verified") {
    return "Inventory verified · no number yet";
  }
  if (item.status === "draft" && item.version > 1) {
    return `Amended draft · no number yet`;
  }
  return "Draft · no number yet";
}

/** MDA-113: "Revised from <source number> (vN)" for amended drafts. */
export function quoteRevisionFromLabel(
  item: Pick<
    CommercialRegisterItem,
    "parent_quotation_id" | "parent_number" | "parent_version"
  >,
): string | null {
  if (!item.parent_quotation_id) return null;
  const source =
    item.parent_number ?? `quotation ${item.parent_quotation_id.slice(0, 8)}`;
  const version =
    item.parent_version !== null && item.parent_version !== undefined
      ? ` (v${item.parent_version})`
      : "";
  return `Revised from ${source}${version}`;
}

/** MDA-113: "Superseded by vN" marker for the retained source version. */
export function quoteSupersededByLabel(
  item: Pick<
    CommercialRegisterItem,
    "superseded_by_quotation_id" | "superseded_by_version"
  >,
): string | null {
  if (!item.superseded_by_quotation_id) return null;
  return item.superseded_by_version !== null &&
    item.superseded_by_version !== undefined
    ? `Superseded by v${item.superseded_by_version}`
    : "Superseded by a newer version";
}

export function quoteVersionLabel(version: number): string {
  return `v${version}`;
}

export function formatConversionPercent(bp: number | null): string {
  if (bp === null || bp === undefined || !Number.isFinite(bp)) return "—";
  return `${Math.round(bp / 100)}%`;
}

export function formatCommercialDate(
  value: string | null | undefined,
): string {
  if (!value) return "—";
  const text = value.trim();
  if (!text) return "—";
  const parsed = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(text) ? `${text}T00:00:00Z` : text,
  );
  if (Number.isNaN(parsed.getTime())) return text;
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(parsed);
}

export interface CommercialKpiCard {
  key: string;
  label: string;
  value: string;
  detail: string;
}

export function commercialKpiCards(
  summary: CommercialRegisterSummary,
): CommercialKpiCard[] {
  const acceptedDetail =
    summary.accepted_count === 1
      ? "1 accepted quotation"
      : `${summary.accepted_count} accepted quotations`;
  const poDetail =
    summary.po_approved_count === 1
      ? "1 with approved PO"
      : `${summary.po_approved_count} with approved PO`;
  const convertedDetail =
    summary.accepted_count > 0
      ? `${summary.accepted_with_po_count} of ${summary.accepted_count} accepted with an approved PO`
      : "No accepted quotations in this scope";
  const mismatchDetail =
    summary.mismatch_count > 0
      ? `${formatInrFromPaise(summary.mismatch_total_paise)} total difference`
      : "PO values match quotations";
  return [
    {
      key: "accepted",
      label: "Accepted",
      value: formatInrFromPaise(summary.accepted_value_paise),
      detail: acceptedDetail,
    },
    {
      key: "po-approved",
      label: "PO approved",
      value: formatInrFromPaise(summary.po_approved_value_paise),
      detail: poDetail,
    },
    {
      key: "converted",
      label: "Converted",
      value: formatConversionPercent(summary.converted_bp),
      detail: convertedDetail,
    },
    {
      key: "mismatches",
      label: "Mismatches",
      value: String(summary.mismatch_count),
      detail: mismatchDetail,
    },
    {
      key: "expiring",
      label: "Expiring in 7 days",
      value: String(summary.expiring_7d_count),
      detail: `As of ${summary.as_of_date}`,
    },
  ];
}

/** MDA-125: direction-aware PO mismatch wording (shared register/detail/inbox). */
export function mismatchLabel(
  mismatchPaise: number | null | undefined,
): string | null {
  if (mismatchPaise === null || mismatchPaise === undefined) return null;
  if (mismatchPaise === 0) return "Matches quotation";
  const amount = formatInrFromPaise(Math.abs(mismatchPaise));
  return mismatchPaise > 0
    ? `PO higher by ${amount}`
    : `PO lower by ${amount}`;
}

export interface QuoteValidityLabel {
  label: string;
  overdue: boolean;
  expiring: boolean;
}

/** MDA-110/RM-025: validity countdown/overdue label from valid_until. */
export function quoteValidityLabel(
  validUntil: string | null | undefined,
  status: string,
  now: Date = new Date(),
): QuoteValidityLabel | null {
  const raw = (validUntil ?? "").trim();
  if (!raw) return null;
  const dateText = raw.slice(0, 10);
  const parsed = new Date(
    /^\d{4}-\d{2}-\d{2}$/.test(dateText)
      ? `${dateText}T00:00:00Z`
      : raw,
  );
  if (Number.isNaN(parsed.getTime())) {
    return { label: `Valid until ${raw}`, overdue: false, expiring: false };
  }
  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  const days = Math.ceil((parsed.getTime() - todayUtc) / 86_400_000);
  const dateLabel = formatCommercialDate(dateText);
  if (status === "expired" || days < 0) {
    return { label: `Expired ${dateLabel}`, overdue: true, expiring: false };
  }
  if (days === 0) {
    return {
      label: `Expires today (${dateLabel})`,
      overdue: false,
      expiring: true,
    };
  }
  if (days <= 7) {
    return {
      label: `Expires in ${days} day${days === 1 ? "" : "s"} (${dateLabel})`,
      overdue: false,
      expiring: true,
    };
  }
  return { label: `Valid until ${dateLabel}`, overdue: false, expiring: false };
}

/** MDA-110/RM-025: quote age anchored on issued_at (fallback created_at). */
export function quoteAgeLabel(
  item: { issued_at: string | null; created_at: string },
  now: Date = new Date(),
): string {
  const base = item.issued_at || item.created_at;
  const prefix = item.issued_at ? "Issued" : "Created";
  const parsed = new Date(base);
  if (Number.isNaN(parsed.getTime())) return prefix;
  const days = Math.max(
    0,
    Math.floor((now.getTime() - parsed.getTime()) / 86_400_000),
  );
  const age =
    days === 0 ? "today" : days === 1 ? "1 day old" : `${days} days old`;
  return `${prefix} ${formatCommercialDate(base)} · ${age}`;
}

export function pdfStatusLabel(status: string): string {
  return `PDF ${status.replaceAll("_", " ")}`;
}

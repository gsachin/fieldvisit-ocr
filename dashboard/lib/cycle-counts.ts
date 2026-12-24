// MW-20 / DEC-01: pure helpers for cycle-count list, setup and count sheet.
// Backend enforces lifecycle, variance math, stale checks, roles and
// second-person approval; helpers format labels and parse/build URLs.

import type {
  StockCountLine,
  StockCountPreview,
  StockCountSession,
} from "../domain/types";
import { isLedgerCursor } from "./inventory-ledger";

const COUNT_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** MDA-240: only forward a well-formed count session UUID as a filter. */
export function parseCountSessionFilter(
  value: string | null | undefined,
): string {
  const cleaned = (value ?? "").trim();
  return cleaned && COUNT_UUID_PATTERN.test(cleaned) ? cleaned : "";
}

export const COUNT_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "draft", label: "Draft" },
  { value: "in_progress", label: "Counting" },
  { value: "submitted", label: "Awaiting approval" },
  { value: "closed", label: "Closed" },
  { value: "closed_with_rejections", label: "Closed with rejections" },
  { value: "cancelled", label: "Cancelled" },
] as const;

export const COUNT_STATUS_LABELS: Record<string, string> = {
  draft: "Draft",
  in_progress: "Counting",
  submitted: "Awaiting approval",
  closed: "Closed",
  closed_with_rejections: "Closed with rejections",
  cancelled: "Cancelled",
};

export const COUNT_CONDITION_LABELS: Record<string, string> = {
  new: "New",
  used: "Used / collected",
};

export const COUNT_LINE_STATUS_LABELS: Record<string, string> = {
  not_counted: "Not counted",
  counted: "Counted",
  match: "Match",
  variance: "Variance",
};

export function countStatusLabel(status: string | null | undefined): string {
  return COUNT_STATUS_LABELS[status ?? ""] ?? status ?? "—";
}

export function conditionLabel(condition: string): string {
  return COUNT_CONDITION_LABELS[condition] ?? condition;
}

export function lineStatusLabel(status: string): string {
  return COUNT_LINE_STATUS_LABELS[status] ?? status;
}

export function formatCountQuantity(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
}

export function formatCountVariance(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return "—";
  }
  const quantity = formatCountQuantity(value);
  return value > 0 ? `+${quantity}` : quantity;
}

export function countProgressLabel(session: Pick<StockCountSession, "line_count" | "counted_line_count">): string {
  return `${session.counted_line_count}/${session.line_count} lines counted`;
}

export function countCanSubmit(
  session: Pick<StockCountSession, "status" | "counted_line_count">,
): boolean {
  return session.status === "in_progress" && session.counted_line_count > 0;
}

export function countIsEditable(
  session: Pick<StockCountSession, "status">,
): boolean {
  return session.status === "in_progress";
}

export function countCanCancel(
  session: Pick<StockCountSession, "status">,
): boolean {
  return session.status === "draft" || session.status === "in_progress";
}

// G06/MDA-250: only a system administrator may close a submitted count stuck
// without an eligible second approver.
export function countCanAdminClose(
  session: Pick<StockCountSession, "status">,
): boolean {
  return session.status === "submitted";
}

// G06/MDA-250/MDA-248: turning blind count off is restricted to system admin.
export function canDisableBlindCount(roles: string[]): boolean {
  return roles.includes("system_admin");
}

export function validateAdminCloseReason(raw: string): string | null {
  const value = raw.trim();
  if (value.length < 10) {
    return "Add an administrative close reason of at least 10 characters.";
  }
  if (value.length > 500) {
    return "Administrative close reason must be 500 characters or fewer.";
  }
  return null;
}

export function countCanRecount(
  session: Pick<StockCountSession, "status">,
): boolean {
  return (
    session.status === "closed" || session.status === "closed_with_rejections"
  );
}

export function countScopeLabel(
  scope: StockCountSession["scope"],
  materialNames: Record<string, string> = {},
): string {
  if (scope.type === "category") {
    return `Category: ${scope.category ?? "—"}`;
  }
  if (scope.type === "materials") {
    const names = scope.material_ids
      .map((id) => materialNames[id])
      .filter((value): value is string => Boolean(value));
    if (names.length > 0 && names.length <= 3) {
      return `Materials: ${names.join(", ")}`;
    }
    return `${scope.material_ids.length} selected material${
      scope.material_ids.length === 1 ? "" : "s"
    }`;
  }
  return "All active materials at location";
}

/** Whether expected quantities, variances and match counts are visible. */
export function countRevealsExpected(
  session: Pick<StockCountSession, "blind_count" | "status">,
): boolean {
  return (
    !session.blind_count ||
    ["submitted", "closed", "closed_with_rejections"].includes(session.status)
  );
}

export function countVisibleVarianceCount(
  session: Pick<StockCountSession, "lines" | "blind_count" | "status">,
): number {
  if (!countRevealsExpected(session)) return 0;
  return session.lines.filter(
    (line) => line.counted && line.expected_quantity !== null &&
      line.counted_quantity !== null &&
      Number(line.counted_quantity) !== Number(line.expected_quantity),
  ).length;
}

// MDA-233 / MDA-204 / IU-100: the list row must never render the real
// match_count for a blind draft/in-progress session (the API returns 0 for
// that state, so "0 match" would mislead the user).
export function countListVarianceLabel(
  session: Pick<StockCountSession, "blind_count" | "status" | "variance_count">,
): string {
  if (
    (session.status === "draft" || session.status === "in_progress") &&
    session.blind_count
  ) {
    return "Hidden (blind)";
  }
  return String(session.variance_count);
}

export function countListMatchLabel(
  session: Pick<StockCountSession, "blind_count" | "status" | "match_count">,
): string {
  if (!countRevealsExpected(session)) return "Matches hidden until submit";
  return `${session.match_count} match`;
}

// MDA-218: condition is a prominent badge in the line heading rather than
// muted meta text, so new vs used cards are distinct at a glance.
export function conditionBadgeClass(condition: string): string {
  return condition === "used" ? "count-condition-used" : "count-condition-new";
}

// MDA-219: the line status pill reflects both state and the user's counted
// value (blind-safe: only the counted value, never expected/variance).
export function linePillLabel(
  line: Pick<StockCountLine, "status" | "counted_quantity">,
): string {
  const base = lineStatusLabel(line.status);
  if (line.counted_quantity === null || line.counted_quantity === undefined) {
    return base;
  }
  return `${base} · ${formatCountQuantity(line.counted_quantity)}`;
}

// MDA-210/217/232: keyboard-wedge detection for quantity inputs. A scanner
// emits a burst of characters within a few milliseconds of each other; a
// human typing at a quantity field never reaches this rate for 6+ keys.
export const WEDGE_SCAN_MAX_KEY_GAP_MS = 45;
export const WEDGE_SCAN_MIN_CHARS = 6;

export function isWedgeScanBurst(
  charCount: number,
  maxGapMs: number,
): boolean {
  return charCount >= WEDGE_SCAN_MIN_CHARS && maxGapMs <= WEDGE_SCAN_MAX_KEY_GAP_MS;
}

export function isQuantityKeyAllowed(key: string): boolean {
  return key.length === 1 && /[0-9.]/.test(key);
}

export const COUNT_MOVEMENT_LABELS: Record<string, string> = {
  received: "Supplier receipt",
  opening: "Opening stock",
  adjustment: "Stock adjustment",
  transfer_in: "Transfer in",
  transfer_out: "Transfer out",
  used: "Used issue",
  damaged: "Damaged write-off",
  returned: "Return",
  replaced: "Replacement",
};

export function countMovementLabel(type: string): string {
  return COUNT_MOVEMENT_LABELS[type] ?? type;
}

// MDA-222: structured stale details returned with COUNT_STOCK_CHANGED and by
// the refresh-preview endpoint.
export interface CountStaleLine {
  line_id: string;
  material_id: string;
  material_code: string | null;
  material_name: string | null;
  condition: string;
  unit: string | null;
  snapshot_expected: number;
  current_expected: number;
  counted: boolean;
  counted_quantity: number | null;
}

export interface CountStaleMovement {
  id: string;
  material_id: string;
  material_code: string | null;
  material_name: string | null;
  transaction_type: string;
  condition: string;
  quantity: number;
  approved_at: string | null;
  created_at: string | null;
}

export interface CountRefreshPreview {
  snapshot_at: string | null;
  stale_lines: CountStaleLine[];
  movements: CountStaleMovement[];
  cleared_counted_line_count: number;
  cleared_counted_line_ids: string[];
}

export interface CountRefreshPreviewResult {
  preview: CountRefreshPreview | null;
  error: string | null;
  code: string | null;
  details: string[];
}

export interface CountSetupPreviewResult {
  preview: StockCountPreview | null;
  error: string | null;
  code: string | null;
  details: string[];
}

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function nullableString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function finiteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function parseCountRefreshPreview(
  value: unknown,
): CountRefreshPreview | null {
  const payload = record(value);
  if (!payload) return null;
  if (!Array.isArray(payload.stale_lines)) return null;
  const staleLines: CountStaleLine[] = [];
  for (const item of payload.stale_lines) {
    const row = record(item);
    if (!row || typeof row.line_id !== "string") continue;
    staleLines.push({
      line_id: row.line_id,
      material_id: nullableString(row.material_id) ?? "",
      material_code: nullableString(row.material_code),
      material_name: nullableString(row.material_name),
      condition: nullableString(row.condition) ?? "",
      unit: nullableString(row.unit),
      snapshot_expected: finiteNumber(row.snapshot_expected) ?? 0,
      current_expected: finiteNumber(row.current_expected) ?? 0,
      counted: Boolean(row.counted),
      counted_quantity: finiteNumber(row.counted_quantity),
    });
  }
  const movements: CountStaleMovement[] = [];
  if (Array.isArray(payload.movements)) {
    for (const item of payload.movements) {
      const row = record(item);
      if (!row || typeof row.id !== "string") continue;
      movements.push({
        id: row.id,
        material_id: nullableString(row.material_id) ?? "",
        material_code: nullableString(row.material_code),
        material_name: nullableString(row.material_name),
        transaction_type: nullableString(row.transaction_type) ?? "",
        condition: nullableString(row.condition) ?? "",
        quantity: finiteNumber(row.quantity) ?? 0,
        approved_at: nullableString(row.approved_at),
        created_at: nullableString(row.created_at),
      });
    }
  }
  const countedIds = staleLines
    .filter((line) => line.counted)
    .map((line) => line.line_id);
  const rawCount = finiteNumber(payload.cleared_counted_line_count);
  return {
    snapshot_at: nullableString(payload.snapshot_at),
    stale_lines: staleLines,
    movements,
    cleared_counted_line_count:
      rawCount !== null ? rawCount : countedIds.length,
    cleared_counted_line_ids: Array.isArray(payload.cleared_counted_line_ids)
      ? payload.cleared_counted_line_ids.filter(
          (id): id is string => typeof id === "string",
        )
      : countedIds,
  };
}

export function clearedCountedLines(
  preview: Pick<CountRefreshPreview, "stale_lines">,
): CountStaleLine[] {
  return preview.stale_lines.filter((line) => line.counted);
}

export function refreshConfirmLabel(
  preview: Pick<CountRefreshPreview, "cleared_counted_line_count" | "stale_lines">,
): string {
  const count =
    preview.cleared_counted_line_count ||
    clearedCountedLines(preview).length;
  if (count <= 0) return "Refresh snapshot";
  return `Refresh & recount ${count} line${count === 1 ? "" : "s"}`;
}

export function countLineMatchesSearch(
  line: Pick<
    StockCountLine,
    "material_code" | "material_name" | "material_barcode" | "material_part_number"
  >,
  query: string,
): boolean {
  const term = query.trim().toLowerCase();
  if (!term) return true;
  return [
    line.material_code,
    line.material_name,
    line.material_barcode,
    line.material_part_number,
  ].some((value) => (value ?? "").toLowerCase().includes(term));
}

export function parseCountedInput(raw: string): {
  ok: boolean;
  value: number | null;
  error: string | null;
} {
  // MDA-227/MDA-244: strict decimal parsing (no exponent, hex, NaN or silent
  // >3-decimal rounding), while keeping count semantics: blank = not counted,
  // 0 = counted zero, comma-grouped digits allowed, max 1,000,000.
  const text = raw.trim();
  if (!text) return { ok: true, value: null, error: null };
  const cleaned = text.replace(/,/g, "");
  if (cleaned.startsWith("-")) {
    return {
      ok: false,
      value: null,
      error: "Enter a counted quantity of 0 or more, or leave blank if not counted.",
    };
  }
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    return {
      ok: false,
      value: null,
      error:
        "Enter a valid counted quantity using digits, or leave blank if not counted.",
    };
  }
  const fraction = cleaned.split(".")[1] ?? "";
  if (fraction.length > 3) {
    return {
      ok: false,
      value: null,
      error: "Enter a counted quantity with at most 3 decimal places.",
    };
  }
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return {
      ok: false,
      value: null,
      error: "Enter a counted quantity of 0 or more, or leave blank if not counted.",
    };
  }
  if (parsed > 1_000_000) {
    return { ok: false, value: null, error: "Quantity must be 1,000,000 or fewer." };
  }
  return { ok: true, value: parsed, error: null };
}

export function validateCancelReason(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "Add a reason for cancelling the count.";
  if (value.length > 500) return "Cancellation reason must be 500 characters or fewer.";
  return null;
}

export interface CycleCountActionResult {
  session: StockCountSession | null;
  error: string | null;
  code: string | null;
  stale: boolean;
  details: string[];
  staleDetails?: CountRefreshPreview | null;
}

export interface CycleCountCreateState {
  error: string | null;
  code: string | null;
  details: string[];
}

export const INITIAL_CYCLE_COUNT_CREATE_STATE: CycleCountCreateState = {
  error: null,
  code: null,
  details: [],
};

export interface CountErrorMapping {
  message: string;
  code: string;
  stale: boolean;
  details: string[];
  staleDetails?: CountRefreshPreview | null;
}

export function countErrorMapping(input: {
  code: string;
  message: string;
  fields?: { field: string; message: string }[];
}): CountErrorMapping {
  const details = (input.fields ?? [])
    .map((field) => field.message)
    .filter((value): value is string => Boolean(value));
  switch (input.code) {
    case "COUNT_STOCK_CHANGED":
      return {
        code: input.code,
        stale: true,
        message:
          "Stock changed since this count started. Refresh the affected lines and re-count them before submitting.",
        details,
      };
    case "COUNT_NOT_IN_PROGRESS":
      return {
        code: input.code,
        stale: false,
        message:
          "This count is not in progress. Reload the session to see its current status.",
        details,
      };
    case "COUNT_NOT_DRAFT":
      return {
        code: input.code,
        stale: false,
        message: "This count has already been started or is no longer a draft.",
        details,
      };
    case "COUNT_NOT_SUBMITTED":
      return {
        code: input.code,
        stale: false,
        message:
          "Only a submitted count awaiting approval can be closed by an administrator. Reload to see its current status.",
        details,
      };
    case "COUNT_NO_PENDING_ADJUSTMENTS":
      return {
        code: input.code,
        stale: false,
        message:
          "This count has no pending adjustments to close. Reload the count to see its latest status.",
        details,
      };
    case "BLIND_COUNT_FORBIDDEN":
      return {
        code: input.code,
        stale: false,
        message:
          "Only a system administrator can turn off blind count. Keep blind count on or ask a system administrator to create a non-blind count.",
        details,
      };
    case "COUNT_NOT_CANCELLABLE":
      return {
        code: input.code,
        stale: false,
        message:
          "Only draft or in-progress counts can be cancelled. Submitted counts await approval decisions.",
        details,
      };
    case "NO_COUNTED_LINES":
      return {
        code: input.code,
        stale: false,
        message:
          "Count at least one line before submitting (enter 0 for a counted-zero line).",
        details,
      };
    case "SELF_APPROVAL_FORBIDDEN":
      return {
        code: input.code,
        stale: false,
        message:
          "The count submitter cannot approve their own variance adjustments; a different inventory approver must decide them.",
        details,
      };
    case "LOCATION_INACTIVE":
      return {
        code: input.code,
        stale: false,
        message: "That stock location is inactive. Choose an active location.",
        details,
      };
    case "MATERIAL_INACTIVE":
      return {
        code: input.code,
        stale: false,
        message:
          "A counted material is inactive and cannot be adjusted. Reject or reactivate it before submitting.",
        details,
      };
    case "VALIDATION_FAILED":
      return {
        code: input.code,
        stale: false,
        message:
          details[0] ??
          input.message ??
          "Check the count fields and try again.",
        details,
      };
    case "FORBIDDEN":
      return {
        code: input.code,
        stale: false,
        message: "Your role cannot manage cycle counts.",
        details,
      };
    case "ACTOR_REQUIRED":
    case "SESSION_INVALID":
    case "UNAUTHORIZED":
      return {
        code: input.code,
        stale: false,
        message:
          "Your session actor could not be resolved. Sign in again to continue.",
        details,
      };
    default:
      return {
        code: input.code || "UNKNOWN",
        stale: false,
        message:
          input.message || "The cycle count request could not be completed.",
        details,
      };
  }
}

export interface CountListFilters {
  status: string;
  location_id: string;
  q: string;
  date_from: string;
  date_to: string;
  cursor: string;
}

const COUNT_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function validIsoDate(value: string): boolean {
  if (!COUNT_DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export function countListHasFilters(
  filters: Pick<CountListFilters, "status" | "location_id" | "q" | "date_from" | "date_to">,
): boolean {
  return Boolean(
    filters.status ||
      filters.location_id ||
      filters.q ||
      filters.date_from ||
      filters.date_to,
  );
}

export function parseCountListFilters(input: {
  status?: string;
  location_id?: string;
  q?: string;
  date_from?: string;
  date_to?: string;
  cursor?: string;
}): {
  filters: CountListFilters;
  query: string;
  pageQuery: string;
  error: string | null;
} {
  const rawStatus = (input.status ?? "").trim();
  const status = COUNT_STATUS_OPTIONS.some(
    (option) => option.value === rawStatus,
  )
    ? rawStatus
    : "";
  const rawLocation = (input.location_id ?? "").trim();
  const locationId =
    rawLocation && COUNT_UUID_PATTERN.test(rawLocation) ? rawLocation : "";
  const q = (input.q ?? "").trim();
  const rawFrom = (input.date_from ?? "").trim();
  const rawTo = (input.date_to ?? "").trim();
  const dateFrom = rawFrom && validIsoDate(rawFrom) ? rawFrom : "";
  const dateTo = rawTo && validIsoDate(rawTo) ? rawTo : "";
  const rawCursor = (input.cursor ?? "").trim();
  const cursor = rawCursor && isLedgerCursor(rawCursor) ? rawCursor : "";
  let error: string | null = null;
  if (rawStatus && !status) {
    error = "Choose a valid count status filter.";
  } else if (rawLocation && !locationId) {
    error = "Location filter must be a valid location ID.";
  } else if (q.length > 100) {
    error = "Search must be 100 characters or fewer.";
  } else if (rawFrom && !dateFrom) {
    error = "From date must be a valid date (YYYY-MM-DD).";
  } else if (rawTo && !dateTo) {
    error = "To date must be a valid date (YYYY-MM-DD).";
  } else if (dateFrom && dateTo && dateFrom > dateTo) {
    error = "From date must be on or before To date.";
  } else if (rawCursor && !cursor) {
    error = "The page cursor is not valid. Start from the newest counts.";
  }
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (locationId) params.set("location_id", locationId);
  if (q && q.length <= 100) params.set("q", q);
  if (dateFrom) params.set("date_from", `${dateFrom}T00:00:00.000Z`);
  if (dateTo) params.set("date_to", `${dateTo}T23:59:59.999Z`);
  if (cursor) params.set("cursor", cursor);
  params.set("limit", "50");
  const pageParams = new URLSearchParams();
  if (status) pageParams.set("status", status);
  if (locationId) pageParams.set("location_id", locationId);
  if (q && q.length <= 100) pageParams.set("q", q);
  if (dateFrom) pageParams.set("date_from", dateFrom);
  if (dateTo) pageParams.set("date_to", dateTo);
  if (cursor) pageParams.set("cursor", cursor);
  return {
    filters: {
      status,
      location_id: locationId,
      q: q.length <= 100 ? q : "",
      date_from: dateFrom,
      date_to: dateTo,
      cursor,
    },
    query: params.toString(),
    pageQuery: pageParams.toString(),
    error,
  };
}

export function buildCountsHref(input: {
  status?: string;
  locationId?: string;
  q?: string;
  dateFrom?: string;
  dateTo?: string;
  cursor?: string | null;
}): string {
  const params = new URLSearchParams();
  if (input.status) params.set("status", input.status);
  if (input.locationId) params.set("location_id", input.locationId);
  if (input.q) params.set("q", input.q);
  if (input.dateFrom) params.set("date_from", input.dateFrom);
  if (input.dateTo) params.set("date_to", input.dateTo);
  if (input.cursor && isLedgerCursor(input.cursor)) {
    params.set("cursor", input.cursor);
  }
  const query = params.toString();
  return query ? `/inventory/cycle-counts?${query}` : "/inventory/cycle-counts";
}

export function countLinePendingLabel(line: Pick<StockCountLine, "counted">): string {
  return line.counted ? "Edit count" : "Count line";
}

// MW-20 / MDA-211, MDA-220, MDA-234: per-line autosave state.
// "queued" = local edit accepted and waiting behind another line's save;
// "failed"/"invalid" = local value not saved and needs retry/fix.
export type CountLineSaveStatus =
  | "idle"
  | "queued"
  | "saving"
  | "saved"
  | "failed"
  | "invalid";

export interface CountLineSaveState {
  status: CountLineSaveStatus;
  savedAt?: string;
  message?: string;
  code?: string;
  stale?: boolean;
}

/** Canonical text for the server's counted quantity (what the input should show). */
export function lineServerValue(
  line: Pick<StockCountLine, "counted_quantity">,
): string {
  return line.counted_quantity === null
    ? ""
    : formatCountQuantity(line.counted_quantity);
}

/**
 * True when a line has a local value or save state the server has not
 * confirmed yet, so Submit must stay blocked. A line is dirty when the typed
 * text differs from the server quantity (even before blur) or a queued /
 * saving / failed / invalid save is pending.
 */
export function lineHasUnsavedChanges(
  line: Pick<StockCountLine, "counted_quantity">,
  rawValue: string | undefined,
  state?: CountLineSaveState,
): boolean {
  const raw = rawValue ?? lineServerValue(line);
  if (raw.trim() !== lineServerValue(line)) return true;
  return (
    state !== undefined &&
    ["queued", "saving", "failed", "invalid"].includes(state.status)
  );
}

export function countHasUnsavedLines(
  session: Pick<StockCountSession, "lines">,
  lineValues: Record<string, string>,
  lineStates: Record<string, CountLineSaveState>,
): boolean {
  return session.lines.some((line) =>
    lineHasUnsavedChanges(line, lineValues[line.id], lineStates[line.id]),
  );
}

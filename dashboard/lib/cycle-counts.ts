// MW-20 / DEC-01: pure helpers for cycle-count list, setup and count sheet.
// Backend enforces lifecycle, variance math, stale checks, roles and
// second-person approval; helpers format labels and parse/build URLs.

import type { StockCountLine, StockCountSession } from "../domain/types";
import { isLedgerCursor } from "./inventory-ledger";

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

export function countVisibleVarianceCount(
  session: Pick<StockCountSession, "lines" | "blind_count" | "status">,
): number {
  const reveal =
    !session.blind_count ||
    ["submitted", "closed", "closed_with_rejections"].includes(session.status);
  if (!reveal) return 0;
  return session.lines.filter(
    (line) => line.counted && line.expected_quantity !== null &&
      line.counted_quantity !== null &&
      Number(line.counted_quantity) !== Number(line.expected_quantity),
  ).length;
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
  const text = raw.trim();
  if (!text) return { ok: true, value: null, error: null };
  const parsed = Number(text);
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
  cursor: string;
}

export function parseCountListFilters(input: {
  status?: string;
  location_id?: string;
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
  const locationId = (input.location_id ?? "").trim();
  const rawCursor = (input.cursor ?? "").trim();
  const cursor = rawCursor && isLedgerCursor(rawCursor) ? rawCursor : "";
  let error: string | null = null;
  if (rawStatus && !status) {
    error = "Choose a valid count status filter.";
  } else if (rawCursor && !cursor) {
    error = "The page cursor is not valid. Start from the newest counts.";
  }
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (locationId) params.set("location_id", locationId);
  if (cursor) params.set("cursor", cursor);
  params.set("limit", "50");
  const pageParams = new URLSearchParams();
  if (status) pageParams.set("status", status);
  if (locationId) pageParams.set("location_id", locationId);
  if (cursor) pageParams.set("cursor", cursor);
  return {
    filters: { status, location_id: locationId, cursor },
    query: params.toString(),
    pageQuery: pageParams.toString(),
    error,
  };
}

export function buildCountsHref(input: {
  status?: string;
  locationId?: string;
  cursor?: string | null;
}): string {
  const params = new URLSearchParams();
  if (input.status) params.set("status", input.status);
  if (input.locationId) params.set("location_id", input.locationId);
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

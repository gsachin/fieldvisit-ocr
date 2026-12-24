// MW-19 / DEC-01: pure validation, serial parsing and error mapping for the
// S9 stock transfer wizard/detail.

import type {
  Availability,
  MaterialMaster,
  StockTransfer,
  StockTransferLine,
} from "../domain/types";
import { parseStockQuantity } from "./stock-movement";

export const TRANSFER_REASON_MIN = 10;
export const TRANSFER_REASON_MAX = 500;
export const TRANSFER_CANCEL_REASON_MAX = 500;

export interface TransferLineInput {
  materialId: string;
  quantity: string;
  condition: "new" | "used";
  serials: string;
  materialSerialised: boolean;
}

export interface TransferLineValues {
  material_id: string;
  quantity: number;
  condition: "new" | "used";
  part_serials: string[];
}

export interface TransferDraftInput {
  sourceId: string;
  destinationId: string;
  reason: string;
  lines: TransferLineInput[];
}

export interface TransferDraftValues {
  source_location_id: string;
  destination_location_id: string;
  reason: string;
  lines: TransferLineValues[];
}

export interface TransferValidation {
  errors: Record<string, string>;
  values: TransferDraftValues | null;
}

export function parseSerialInput(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .map((serial) => serial.trim())
    .filter(Boolean);
}

export function validateTransferDraft(
  input: TransferDraftInput,
): TransferValidation {
  const errors: Record<string, string> = {};
  if (!input.sourceId) {
    errors.source_location_id = "Choose an active source location.";
  }
  if (!input.destinationId) {
    errors.destination_location_id = "Choose an active destination location.";
  } else if (input.sourceId && input.sourceId === input.destinationId) {
    errors.destination_location_id =
      "Choose a destination different from the source.";
  }
  const reason = input.reason.trim();
  if (reason.length < TRANSFER_REASON_MIN) {
    errors.reason = `Reason must be at least ${TRANSFER_REASON_MIN} characters.`;
  } else if (reason.length > TRANSFER_REASON_MAX) {
    errors.reason = `Reason must be ${TRANSFER_REASON_MAX} characters or fewer.`;
  }
  if (input.lines.length === 0) {
    errors.lines = "Add at least one material line.";
  }
  const seen = new Set<string>();
  const valuesLines: TransferLineValues[] = [];
  input.lines.forEach((line, index) => {
    if (!line.materialId) {
      errors[`lines.${index}.material_id`] = "Choose an active material.";
    } else {
      const key = `${line.materialId}:${line.condition}`;
      if (seen.has(key)) {
        errors[`lines.${index}.material_id`] =
          "Duplicate material and condition; merge the lines.";
      }
      seen.add(key);
    }
    const parsed = parseStockQuantity(line.quantity);
    if (!parsed.ok) {
      errors[`lines.${index}.quantity`] = parsed.error;
    }
    const serials = parseSerialInput(line.serials);
    if (line.materialSerialised) {
      const qty = parsed.ok ? parsed.value : 0;
      if (qty > 0 && (qty !== Math.trunc(qty) || serials.length !== qty)) {
        errors[`lines.${index}.serials`] = `Provide exactly ${qty} serial number(s), one per unit.`;
      }
      const lower = serials.map((serial) => serial.toLowerCase());
      if (new Set(lower).size !== lower.length) {
        errors[`lines.${index}.serials`] = "Serial numbers must be unique.";
      }
    } else if (serials.length > 0) {
      errors[`lines.${index}.serials`] =
        "Only serialised materials accept serial numbers.";
    }
    valuesLines.push({
      material_id: line.materialId,
      quantity: parsed.ok ? parsed.value : 0,
      condition: line.condition,
      part_serials: serials,
    });
  });
  if (Object.keys(errors).length > 0) {
    return { errors, values: null };
  }
  return {
    errors,
    values: {
      source_location_id: input.sourceId,
      destination_location_id: input.destinationId,
      reason,
      lines: valuesLines,
    },
  };
}

export function cancelReasonValidation(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "Explain why the transfer is being cancelled.";
  if (value.length > TRANSFER_CANCEL_REASON_MAX) {
    return `Cancellation reason must be ${TRANSFER_CANCEL_REASON_MAX} characters or fewer.`;
  }
  return null;
}

export interface TransferErrorMapping {
  message: string;
  code: string;
  /** Backend fields mapped to wizard inline error keys. */
  fieldErrors: Record<string, string>;
  /** Backend recovery hints (allowed_actions) or code defaults. */
  allowedActions: string[];
}

const DEFAULT_ERROR_ACTIONS: Record<string, string[]> = {
  TRANSFER_SOURCE_INSUFFICIENT: [
    "reduce_quantity",
    "record_opening_stock",
    "adjust_stock",
  ],
  LOCATION_INACTIVE: ["activate_location", "choose_another_location"],
  SERIAL_NOT_AT_SOURCE: ["scan_another_serial", "view_location_stock"],
  SERIAL_IN_TRANSIT: ["view_transfers", "use_another_serial"],
  TRANSFER_ALREADY_RECEIVED: ["view_transfer"],
  TRANSFER_ALREADY_CANCELLED: ["view_transfer"],
  TRANSFER_NOT_DISPATCHED: ["view_transfer"],
};

/** Map FastAPI field paths (`lines[0].part_serials`) to wizard keys. */
export function normalizeTransferBackendField(field: string): string {
  const cleaned = field.trim();
  const direct: Record<string, string> = {
    source_location_id: "source_location_id",
    sourceLocationId: "source_location_id",
    destination_location_id: "destination_location_id",
    destinationLocationId: "destination_location_id",
    reason: "reason",
    lines: "lines",
  };
  if (direct[cleaned]) return direct[cleaned];
  const match = cleaned.match(
    /^lines(?:\[(\d+)\]|\.(\d+))\.(material_id|quantity|condition|part_serials|serials)$/,
  );
  if (match) {
    const index = match[1] ?? match[2];
    const fieldName =
      match[3] === "part_serials" ? "serials" : match[3];
    return `lines.${index}.${fieldName}`;
  }
  return cleaned;
}

export function transferBackendFieldErrors(
  fields?: { field: string; message: string }[] | null,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of fields ?? []) {
    const key = normalizeTransferBackendField(field.field ?? "");
    const message = (field.message ?? "").trim();
    if (!key || !message || errors[key]) continue;
    errors[key] = message.replace(/^Value error,\s*/i, "");
  }
  return errors;
}

export function transferErrorMapping({
  code,
  message,
  fields,
  allowedActions,
}: {
  code: string | null | undefined;
  message?: string | null;
  fields?: { field: string; message: string }[];
  allowedActions?: string[] | null;
}): TransferErrorMapping {
  const normalized = code ?? "UNKNOWN";
  const fieldErrors = transferBackendFieldErrors(fields);
  const hints =
    allowedActions && allowedActions.length > 0
      ? [...allowedActions]
      : DEFAULT_ERROR_ACTIONS[normalized] ?? [];
  let mapped: string;
  switch (normalized) {
    case "TRANSFER_SOURCE_INSUFFICIENT":
      mapped =
        message ??
        "Not enough available stock at the source location. Reduce the transfer quantity or record opening stock.";
      break;
    case "SERIAL_NOT_AT_SOURCE":
      mapped =
        message ??
        "A serial number is not available at the source location. Check the serials and source stock.";
      break;
    case "SERIAL_IN_TRANSIT":
      mapped =
        message ?? "A serial number is already in transit on another transfer.";
      break;
    case "TRANSFER_ALREADY_RECEIVED":
      mapped =
        message ?? "This transfer has already been received and cannot be changed.";
      break;
    case "TRANSFER_ALREADY_CANCELLED":
      mapped = message ?? "This transfer was already cancelled.";
      break;
    case "TRANSFER_NOT_DISPATCHED":
      mapped = message ?? "This transfer is not in a dispatched state.";
      break;
    case "LOCATION_INACTIVE":
      mapped =
        message ??
        "A selected stock location is inactive. Choose an active location.";
      break;
    case "VALIDATION_FAILED": {
      const detail =
        fields?.[0]?.message ?? message ?? "Check the transfer fields.";
      mapped = detail.replace(/^Value error,\s*/i, "");
      break;
    }
    case "FORBIDDEN":
      mapped =
        message ??
        "Your role cannot dispatch, receive or cancel stock transfers. Ask an inventory user or system admin.";
      break;
    case "SESSION_INVALID":
    case "ACTOR_REQUIRED":
    case "UNAUTHORIZED":
      mapped =
        "Your session has expired or could not be verified. Sign in again to continue.";
      break;
    default:
      mapped = message ?? "The stock transfer could not be saved.";
  }
  return {
    message: mapped,
    code: normalized,
    fieldErrors,
    allowedActions: hints,
  };
}

export interface TransferActionState {
  error: string | null;
  code: string | null;
  errors: Record<string, string>;
  allowedActions: string[];
}

export const INITIAL_TRANSFER_ACTION_STATE: TransferActionState = {
  error: null,
  code: null,
  errors: {},
  allowedActions: [],
};

export interface TransferCancelActionState {
  error: string | null;
  code: string | null;
  allowedActions: string[];
}

export const INITIAL_TRANSFER_CANCEL_STATE: TransferCancelActionState = {
  error: null,
  code: null,
  allowedActions: [],
};

// --- G04 transfer preview and mixed-unit totals (IU-015/IU-023/IU-028/ ------
// IU-035/IU-041/MDA-192). ------------------------------------------------

export type TransferCondition = "new" | "used";

export interface TransferAvailabilityRow {
  material_id: string;
  location_id: string | null;
  location_code: string;
  unit: string;
  on_hand: number;
  available: number;
  new_quantity: number;
  used_collected_quantity: number;
}

export function formatTransferQuantity(value: number): string {
  return String(Number(value.toFixed(3)));
}

export interface UnitQuantityTotal {
  unit: string;
  quantity: number;
}

/** Sum quantities per unit instead of adding different units together. */
export function groupQuantitiesByUnit(
  entries: { quantity: number; unit: string }[],
): UnitQuantityTotal[] {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    const unit = entry.unit || "units";
    totals.set(unit, (totals.get(unit) ?? 0) + entry.quantity);
  }
  return Array.from(totals.entries())
    .map(([unit, quantity]) => ({
      unit,
      quantity: Number(quantity.toFixed(3)),
    }))
    .sort((left, right) => left.unit.localeCompare(right.unit));
}

export function formatUnitQuantities(
  entries: { quantity: number; unit: string }[],
): string {
  const totals = groupQuantitiesByUnit(entries);
  if (totals.length === 0) return "—";
  return totals
    .map((total) => `${formatTransferQuantity(total.quantity)} ${total.unit}`)
    .join(" · ");
}

export interface TransferLinePreview {
  materialId: string;
  condition: TransferCondition;
  quantity: number | null;
  unit: string;
  sourceSelected: boolean;
  sourceLocationCode: string | null;
  sourceHasRow: boolean;
  sourceOnHand: number;
  sourceConditionOnHand: number;
  sourceTotalAvailable: number;
  sourceConditionAvailable: number;
  sourceAfterDispatch: number | null;
  destinationSelected: boolean;
  destinationLocationCode: string | null;
  destinationHasRow: boolean;
  destinationOnHand: number;
  destinationConditionOnHand: number;
  destinationAfterReceipt: number | null;
  destinationConditionAfterReceipt: number | null;
  shortfall: number;
  blocked: boolean;
}

function conditionBucket(
  row: TransferAvailabilityRow | null,
  condition: TransferCondition,
): number {
  if (row === null) return 0;
  const raw =
    condition === "new" ? row.new_quantity : row.used_collected_quantity;
  return Math.max(0, Number(raw ?? 0));
}

/**
 * Selected-location, condition-aware transfer preview for one line.
 * Missing availability rows are treated as 0 at the selected location (never
 * hidden and never borrowed from another location). The projected figures are
 * not clamped: a shortfall is returned and the caller shows "Short by N".
 */
export function resolveTransferLinePreview(input: {
  materialId: string;
  condition: TransferCondition;
  quantity: string;
  sourceId: string;
  destinationId: string;
  sourceCode?: string | null;
  destinationCode?: string | null;
  materialUnit?: string | null;
  availability: TransferAvailabilityRow[];
}): TransferLinePreview {
  const parsed = parseStockQuantity(input.quantity);
  const quantity = parsed.ok ? parsed.value : null;
  const sourceRow = input.sourceId
    ? (input.availability.find(
        (row) =>
          row.material_id === input.materialId &&
          row.location_id === input.sourceId,
      ) ?? null)
    : null;
  const destinationRow = input.destinationId
    ? (input.availability.find(
        (row) =>
          row.material_id === input.materialId &&
          row.location_id === input.destinationId,
      ) ?? null)
    : null;
  const sourceOnHand = sourceRow ? Math.max(0, Number(sourceRow.on_hand)) : 0;
  const sourceTotalAvailable = sourceRow
    ? Math.max(0, Number(sourceRow.available))
    : 0;
  const sourceConditionOnHand = conditionBucket(sourceRow, input.condition);
  const sourceConditionAvailable = sourceRow
    ? Math.max(0, Math.min(sourceConditionOnHand, sourceTotalAvailable))
    : 0;
  const destinationOnHand = destinationRow
    ? Math.max(0, Number(destinationRow.on_hand))
    : 0;
  const destinationConditionOnHand = conditionBucket(
    destinationRow,
    input.condition,
  );
  const shortfall =
    input.sourceId && quantity !== null && quantity > sourceConditionAvailable
      ? Number((quantity - sourceConditionAvailable).toFixed(3))
      : 0;
  return {
    materialId: input.materialId,
    condition: input.condition,
    quantity,
    unit: sourceRow?.unit ?? input.materialUnit ?? "units",
    sourceSelected: Boolean(input.sourceId),
    sourceLocationCode: sourceRow?.location_code ?? input.sourceCode ?? null,
    sourceHasRow: sourceRow !== null,
    sourceOnHand,
    sourceConditionOnHand,
    sourceTotalAvailable,
    sourceConditionAvailable,
    sourceAfterDispatch:
      quantity === null
        ? null
        : Number((sourceConditionOnHand - quantity).toFixed(3)),
    destinationSelected: Boolean(input.destinationId),
    destinationLocationCode:
      destinationRow?.location_code ?? input.destinationCode ?? null,
    destinationHasRow: destinationRow !== null,
    destinationOnHand,
    destinationConditionOnHand,
    destinationAfterReceipt:
      quantity === null ? null : Number((destinationOnHand + quantity).toFixed(3)),
    destinationConditionAfterReceipt:
      quantity === null
        ? null
        : Number((destinationConditionOnHand + quantity).toFixed(3)),
    shortfall,
    blocked: shortfall > 0,
  };
}

export interface TransferMaterialShortfall {
  materialId: string;
  available: number;
  requested: number;
  shortfall: number;
  unit: string;
}

/**
 * Aggregate total-available check per material across lines (the backend
 * checks requested-by-material total, not only each condition bucket).
 */
export function resolveTransferMaterialShortfalls(input: {
  lines: { materialId: string; quantity: string }[];
  availability: Availability[] | TransferAvailabilityRow[];
  sourceId: string;
  materialUnits?: Record<string, string>;
}): Record<string, TransferMaterialShortfall> {
  if (!input.sourceId) return {};
  const requested = new Map<string, number>();
  for (const line of input.lines) {
    const parsed = parseStockQuantity(line.quantity);
    if (!parsed.ok) continue;
    requested.set(
      line.materialId,
      (requested.get(line.materialId) ?? 0) + parsed.value,
    );
  }
  const result: Record<string, TransferMaterialShortfall> = {};
  for (const [materialId, totalRequested] of requested) {
    const row =
      input.sourceId
        ? (input.availability.find(
            (item) =>
              item.material_id === materialId &&
              item.location_id === input.sourceId,
          ) ?? null)
        : null;
    const available = row ? Math.max(0, Number(row.available)) : 0;
    if (totalRequested > available) {
      result[materialId] = {
        materialId,
        available,
        requested: Number(totalRequested.toFixed(3)),
        shortfall: Number((totalRequested - available).toFixed(3)),
        unit:
          row?.unit ??
          input.materialUnits?.[materialId] ??
          "units",
      };
    }
  }
  return result;
}


// --- G04 P1 state/error/lookup/picker helpers ------------------------------

/** Shift line-indexed errors after one line row is removed. */
export function remapTransferLineErrors(
  errors: Record<string, string>,
  removedIndex: number,
): Record<string, string> {
  const next: Record<string, string> = {};
  for (const [key, message] of Object.entries(errors)) {
    if (key === "lines") {
      next[key] = message;
      continue;
    }
    const match = key.match(/^lines\.(\d+)(\.(.*))?$/);
    if (!match) {
      next[key] = message;
      continue;
    }
    const index = Number(match[1]);
    if (index === removedIndex) continue;
    const shifted = index > removedIndex ? index - 1 : index;
    next[`lines.${shifted}${match[2] ?? ""}`] = message;
  }
  return next;
}

export function normalizeTransferBarcode(raw: string): string {
  return raw.replace(/[\s-]+/g, "").trim().toUpperCase();
}

/**
 * Return the obvious exact material for a scan/search: exact code, barcode or
 * part number match, or the only result returned by the server search.
 */
export function exactTransferMaterialMatch(
  materials: MaterialMaster[],
  rawQuery: string,
): MaterialMaster | null {
  const query = rawQuery.trim();
  if (!query) return null;
  const lower = query.toLowerCase();
  const canonical = normalizeTransferBarcode(query);
  const exact = materials.filter(
    (material) =>
      material.code.trim().toLowerCase() === lower ||
      (material.barcode !== null &&
        material.barcode !== undefined &&
        normalizeTransferBarcode(material.barcode) === canonical) ||
      (material.part_number !== null &&
        material.part_number !== undefined &&
        material.part_number.trim().toLowerCase() === lower),
  );
  if (exact.length === 1) return exact[0];
  if (materials.length === 1) return materials[0];
  return null;
}

export function transferFieldLabel(key: string): string {
  const labels: Record<string, string> = {
    source_location_id: "Source location",
    destination_location_id: "Destination location",
    reason: "Reason",
    lines: "Lines",
  };
  if (labels[key]) return labels[key];
  const match = key.match(/^lines\.(\d+)\.(.*)$/);
  if (match) {
    const fieldLabels: Record<string, string> = {
      material_id: "material",
      quantity: "quantity",
      condition: "condition",
      serials: "serials",
    };
    return `Line ${Number(match[1]) + 1} ${fieldLabels[match[2]] ?? match[2]}`;
  }
  return key.replaceAll("_", " ");
}

export interface TransferResolutionContext {
  transferId?: string | null;
  sourceId?: string | null;
  firstMaterialId?: string | null;
  firstLineIndex?: number | null;
  firstSerialisedIndex?: number | null;
}

export interface TransferResolutionItem {
  action: string;
  label: string;
  href: string | null;
  focusId: string | null;
}

const TRANSFER_ACTION_LABELS: Record<string, string> = {
  reduce_quantity: "Reduce the transfer quantity",
  record_opening_stock: "Record opening stock",
  adjust_stock: "Propose a stock adjustment",
  activate_location: "Manage / activate stock locations",
  choose_another_location: "Choose another location",
  view_location_stock: "View stock at locations",
  scan_another_serial: "Scan another serial",
  use_another_serial: "Use another serial",
  view_transfers: "View transfers",
  view_transfer: "View transfer",
  cancel_transfer: "Cancel this transfer",
  create_adjustment: "Create a stock adjustment",
};

function movementHref(
  kind: "opening" | "adjustment_increase",
  context: TransferResolutionContext,
): string {
  const params = new URLSearchParams({ kind });
  if (context.firstMaterialId) {
    params.set("material_id", context.firstMaterialId);
  }
  if (context.sourceId) params.set("location_id", context.sourceId);
  return `/inventory/new?${params.toString()}`;
}

/** Map backend `allowed_actions` to working links or focus actions. */
export function transferResolutionActions(
  actions: string[] | null | undefined,
  context: TransferResolutionContext = {},
): TransferResolutionItem[] {
  const seen = new Set<string>();
  const items: TransferResolutionItem[] = [];
  for (const action of actions ?? []) {
    if (!action || seen.has(action)) continue;
    seen.add(action);
    const label =
      TRANSFER_ACTION_LABELS[action] ??
      action.replaceAll("_", " ").replace(/^./, (char) => char.toUpperCase());
    let href: string | null = null;
    let focusId: string | null = null;
    switch (action) {
      case "record_opening_stock":
        href = movementHref("opening", context);
        break;
      case "adjust_stock":
      case "create_adjustment":
        href = movementHref("adjustment_increase", context);
        break;
      case "activate_location":
      case "view_location_stock":
        href = "/inventory/locations";
        break;
      case "view_transfers":
        href = "/inventory/transfers";
        break;
      case "view_transfer":
        href = context.transferId
          ? `/inventory/transfers/${encodeURIComponent(context.transferId)}`
          : "/inventory/transfers";
        break;
      case "cancel_transfer":
        href = context.transferId
          ? `/inventory/transfers/${encodeURIComponent(context.transferId)}#transfer-cancel`
          : "/inventory/transfers";
        break;
      case "reduce_quantity":
        focusId =
          context.firstLineIndex !== null &&
          context.firstLineIndex !== undefined
            ? `transfer-line-${context.firstLineIndex}-qty`
            : "transfer-material-search";
        break;
      case "choose_another_location":
        focusId = "transfer-source";
        break;
      case "scan_another_serial":
      case "use_another_serial":
        focusId =
          context.firstSerialisedIndex !== null &&
          context.firstSerialisedIndex !== undefined
            ? `transfer-line-${context.firstSerialisedIndex}-serials`
            : "transfer-material-search";
        break;
      default:
        focusId = "transfer-material-search";
    }
    items.push({ action, label, href, focusId });
  }
  return items;
}

export interface TransferTimelineEntry {
  key: "created" | "dispatched" | "received" | "cancelled";
  label: string;
  actorName: string | null;
  at: string | null;
  detail: string | null;
}

/** Chronological S9 lifecycle timeline for a stock transfer detail page. */
export function transferStatusTimeline(
  transfer: Pick<
    StockTransfer,
    | "created_at"
    | "created_by_name"
    | "dispatched_at"
    | "dispatched_by_name"
    | "received_at"
    | "received_by_name"
    | "cancelled_at"
    | "cancelled_by_name"
    | "cancel_reason"
  >,
): TransferTimelineEntry[] {
  const entries: TransferTimelineEntry[] = [
    {
      key: "created",
      label: "Created",
      actorName: transfer.created_by_name,
      at: transfer.created_at,
      detail: null,
    },
  ];
  if (transfer.dispatched_at) {
    entries.push({
      key: "dispatched",
      label: "Dispatched",
      actorName: transfer.dispatched_by_name,
      at: transfer.dispatched_at,
      detail: "Stock left the source location and entered transit.",
    });
  }
  if (transfer.received_at) {
    entries.push({
      key: "received",
      label: "Received",
      actorName: transfer.received_by_name,
      at: transfer.received_at,
      detail: "Stock was added at the destination location.",
    });
  }
  if (transfer.cancelled_at) {
    entries.push({
      key: "cancelled",
      label: "Cancelled",
      actorName: transfer.cancelled_by_name,
      at: transfer.cancelled_at,
      detail: transfer.cancel_reason
        ? `Reason: ${transfer.cancel_reason}`
        : "Stock and serials returned to the source location.",
    });
  }
  return entries;
}

const TRANSFER_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isTransferId(
  value: string | null | undefined,
): value is string {
  return typeof value === "string" && TRANSFER_ID_PATTERN.test(value.trim());
}

// IU-026: URL state is untrusted. Only these server/action codes may render
// a transfer error banner; arbitrary ?error= / ?error_code= text is ignored.
const TRANSFER_QUERY_ERROR_MESSAGES: Record<string, string> = {
  TRANSFER_NOT_SPECIFIED: "The transfer was not specified.",
  TRANSFER_RECEIVE_FAILED: "The transfer could not be received.",
  TRANSFER_SOURCE_INSUFFICIENT:
    "Not enough available stock at the source location. Reduce the transfer quantity or record opening stock.",
  SERIAL_NOT_AT_SOURCE:
    "A serial number is not available at the source location. Check the serials and source stock.",
  SERIAL_IN_TRANSIT:
    "A serial number is already in transit on another transfer.",
  TRANSFER_ALREADY_RECEIVED:
    "This transfer has already been received and cannot be changed.",
  TRANSFER_ALREADY_CANCELLED: "This transfer was cancelled and cannot be received.",
  TRANSFER_NOT_DISPATCHED: "This transfer is not in a dispatched state.",
  LOCATION_INACTIVE:
    "A selected stock location is inactive. Choose an active location.",
  VALIDATION_FAILED: "Check the transfer fields.",
  FORBIDDEN:
    "Your role cannot dispatch, receive or cancel stock transfers. Ask an inventory user or system admin.",
  SESSION_INVALID:
    "Your session has expired or could not be verified. Sign in again to continue.",
  ACTOR_REQUIRED:
    "Your session has expired or could not be verified. Sign in again to continue.",
  UNAUTHORIZED:
    "Your session has expired or could not be verified. Sign in again to continue.",
  UNKNOWN: "The stock transfer could not be saved.",
};

export function transferQueryError(
  code: string | null | undefined,
): string | null {
  const key = typeof code === "string" ? code.trim() : "";
  if (!key || key.length > 80) return null;
  return TRANSFER_QUERY_ERROR_MESSAGES[key] ?? null;
}

export function transferQueryErrorCode(code: string | null | undefined): string {
  const key = typeof code === "string" ? code.trim() : "";
  return key && TRANSFER_QUERY_ERROR_MESSAGES[key] ? key : "UNKNOWN";
}

export interface TransferLedgerLinkRow {
  serial: string;
  outTransactionId: string | null;
  inTransactionId: string | null;
}

/**
 * IU-022: expand a line into one ledger link row per serial (or one row for a
 * non-serial line), matching out/in transactions by part_serial with legacy
 * single-id fallback.
 */
export function transferLineLedgerLinks(
  line: Pick<
    StockTransferLine,
    | "part_serials"
    | "out_transaction_id"
    | "in_transaction_id"
    | "out_transactions"
    | "in_transactions"
  >,
): TransferLedgerLinkRow[] {
  const outs =
    line.out_transactions && line.out_transactions.length > 0
      ? line.out_transactions
      : line.out_transaction_id
        ? [{ transaction_id: line.out_transaction_id, part_serial: null }]
        : [];
  const ins =
    line.in_transactions && line.in_transactions.length > 0
      ? line.in_transactions
      : line.in_transaction_id
        ? [{ transaction_id: line.in_transaction_id, part_serial: null }]
        : [];
  const serials = line.part_serials ?? [];
  if (serials.length === 0) {
    return [
      {
        serial: "",
        outTransactionId: outs[0]?.transaction_id ?? null,
        inTransactionId: ins[0]?.transaction_id ?? null,
      },
    ];
  }
  return serials.map((serial, index) => {
    const out =
      outs.find((entry) => entry.part_serial === serial) ??
      (outs.length === serials.length ? outs[index] : undefined) ??
      (outs.length === 1 && outs[0].part_serial === null ? outs[0] : undefined);
    const inn =
      ins.find((entry) => entry.part_serial === serial) ??
      (ins.length === serials.length ? ins[index] : undefined) ??
      (ins.length === 1 && ins[0].part_serial === null ? ins[0] : undefined);
    return {
      serial,
      outTransactionId: out?.transaction_id ?? null,
      inTransactionId: inn?.transaction_id ?? null,
    };
  });
}

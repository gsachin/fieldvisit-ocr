// MW-19 / DEC-01: pure validation, serial parsing and error mapping for the
// S9 stock transfer wizard/detail.

import type { Availability } from "../domain/types";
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
}

export function transferErrorMapping({
  code,
  message,
  fields,
}: {
  code: string | null | undefined;
  message?: string | null;
  fields?: { field: string; message: string }[];
}): TransferErrorMapping {
  const normalized = code ?? "UNKNOWN";
  switch (normalized) {
    case "TRANSFER_SOURCE_INSUFFICIENT":
      return {
        message:
          message ??
          "Not enough available stock at the source location. Reduce the transfer quantity or record opening stock.",
        code: normalized,
      };
    case "SERIAL_NOT_AT_SOURCE":
      return {
        message:
          message ??
          "A serial number is not available at the source location. Check the serials and source stock.",
        code: normalized,
      };
    case "SERIAL_IN_TRANSIT":
      return {
        message:
          message ?? "A serial number is already in transit on another transfer.",
        code: normalized,
      };
    case "TRANSFER_ALREADY_RECEIVED":
      return {
        message:
          message ?? "This transfer has already been received and cannot be changed.",
        code: normalized,
      };
    case "TRANSFER_ALREADY_CANCELLED":
      return {
        message: message ?? "This transfer was already cancelled.",
        code: normalized,
      };
    case "TRANSFER_NOT_DISPATCHED":
      return {
        message: message ?? "This transfer is not in a dispatched state.",
        code: normalized,
      };
    case "LOCATION_INACTIVE":
      return {
        message:
          message ??
          "A selected stock location is inactive. Choose an active location.",
        code: normalized,
      };
    case "VALIDATION_FAILED": {
      const detail = fields?.[0]?.message ?? message ?? "Check the transfer fields.";
      return {
        message: detail.replace(/^Value error,\s*/i, ""),
        code: normalized,
      };
    }
    case "FORBIDDEN":
      return {
        message:
          message ??
          "Your role cannot dispatch, receive or cancel stock transfers. Ask an inventory user or system admin.",
        code: normalized,
      };
    case "SESSION_INVALID":
    case "ACTOR_REQUIRED":
    case "UNAUTHORIZED":
      return {
        message:
          "Your session has expired or could not be verified. Sign in again to continue.",
        code: normalized,
      };
    default:
      return {
        message: message ?? "The stock transfer could not be saved.",
        code: normalized,
      };
  }
}

export interface TransferActionState {
  error: string | null;
  code: string | null;
  errors: Record<string, string>;
}

export const INITIAL_TRANSFER_ACTION_STATE: TransferActionState = {
  error: null,
  code: null,
  errors: {},
};

export interface TransferCancelActionState {
  error: string | null;
  code: string | null;
}

export const INITIAL_TRANSFER_CANCEL_STATE: TransferCancelActionState = {
  error: null,
  code: null,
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

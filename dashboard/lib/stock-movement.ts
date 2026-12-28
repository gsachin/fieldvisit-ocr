// MW-01.1/MW-01.2: pure validation/shared types for the S5 stock-movement form.
// Mirrors backend OpeningStockCreate/AdjustmentCreate rules so inline
// validation rejects bad input before any request; the server action and API
// validate again.

import { statusLabel } from "./format";
import { parseRupeesToPaise } from "./material-pricing";

export const STOCK_REASON_MIN = 10;
export const STOCK_REASON_MAX = 500;
export const STOCK_QUANTITY_MAX = 1_000_000;

// Backwards-compatible openings aliases (MW-01.1 tests/docs).
export const OPENING_REASON_MIN = STOCK_REASON_MIN;
export const OPENING_REASON_MAX = STOCK_REASON_MAX;
export const OPENING_QUANTITY_MAX = STOCK_QUANTITY_MAX;

export const OPENING_REASON_PRESETS = [
  "Opening stock at go-live",
  "Initial physical stock count",
  "Stock migration opening entry",
] as const;

export const ADJUSTMENT_REASON_PRESETS = [
  "Physical count correction",
  "Damaged or lost stock",
  "Stock return correction",
  "Entry error correction",
] as const;

export type MovementKind =
  | "opening"
  | "adjustment_increase"
  | "adjustment_decrease";

export const MOVEMENT_KINDS: readonly MovementKind[] = [
  "opening",
  "adjustment_increase",
  "adjustment_decrease",
];

export function isMovementKind(value: unknown): value is MovementKind {
  return (
    typeof value === "string" &&
    (MOVEMENT_KINDS as readonly string[]).includes(value)
  );
}

export function movementKindLabel(kind: MovementKind): string {
  switch (kind) {
    case "opening":
      return "Opening stock";
    case "adjustment_increase":
      return "Adjustment — increase";
    case "adjustment_decrease":
      return "Adjustment — decrease";
  }
}

export function adjustmentDirection(
  kind: MovementKind,
): "increase" | "decrease" | null {
  if (kind === "adjustment_increase") return "increase";
  if (kind === "adjustment_decrease") return "decrease";
  return null;
}

export function signedMovementQuantity(
  kind: MovementKind,
  quantity: number,
): number {
  return kind === "adjustment_decrease" ? -quantity : quantity;
}

/** Signed ledger quantity for a transaction row read from the API. */
export function signedTransactionQuantity(
  transactionType: string,
  quantity: number,
): number {
  switch (transactionType) {
    case "used":
    case "damaged":
    case "replaced":
    case "issued":
      return -Math.abs(quantity);
    case "returned":
    case "opening":
    case "received":
    case "issue_reversed":
      return Math.abs(quantity);
    default:
      // adjustment rows already store their signed quantity.
      return quantity;
  }
}

/** Human movement label including adjustment direction. */
export function movementTypeLabel(
  transactionType: string,
  quantity: number,
): string {
  if (transactionType === "adjustment") {
    return quantity < 0 ? "Adjustment decrease" : "Adjustment increase";
  }
  if (transactionType === "opening") return "Opening stock";
  if (transactionType === "received") return "Supplier receipt";
  if (transactionType === "transfer_out") return "Transfer out";
  if (transactionType === "transfer_in") return "Transfer in";
  if (transactionType === "issued") return "Parts issue";
  if (transactionType === "issue_reversed") return "Issue reversal";
  if (transactionType === "returned") return "Field return";
  return statusLabel(transactionType);
}

// --- MDA-163/MDA-164/MDA-187: direct-post detail presentation ------------

/** Movements posted immediately without an approval decision. */
export function isDirectPostMovement(transactionType: string): boolean {
  return (
    transactionType === "received" ||
    transactionType === "opening" ||
    transactionType === "issued" ||
    transactionType === "issue_reversed"
  );
}

/** Direct-posted approved rows read "Posted"; other rows keep statusLabel. */
export function movementStatusLabel(
  transactionType: string,
  status: string,
): string {
  if (isDirectPostMovement(transactionType) && status === "approved") {
    return "Posted";
  }
  return statusLabel(status);
}

/** Supplier + GRN/invoice reference summary for receipt headers. */
export function receiptReferenceSummary(item: {
  supplier_name?: string | null;
  grn_reference?: string | null;
  invoice_reference?: string | null;
  grn_line_no?: string | null;
}): string {
  const parts: string[] = [];
  if (item.supplier_name) parts.push(item.supplier_name);
  if (item.grn_reference) {
    parts.push(
      `GRN ${item.grn_reference}${
        item.grn_line_no ? ` line ${item.grn_line_no}` : ""
      }`,
    );
  }
  if (item.invoice_reference) {
    parts.push(`Invoice ${item.invoice_reference}`);
  }
  return parts.join(" · ");
}

/** Preset reason for a correction adjustment linked from a posted row. */
export function correctionReasonFor(item: {
  transaction_type: string;
  grn_reference?: string | null;
  invoice_reference?: string | null;
}): string {
  if (item.grn_reference) return `Receipt correction — GRN ${item.grn_reference}`;
  if (item.invoice_reference) {
    return `Receipt correction — invoice ${item.invoice_reference}`;
  }
  return item.transaction_type === "received"
    ? "Receipt correction"
    : "Opening stock correction";
}

/** Builds `/inventory/new` links with optional correction prefill values. */
export function stockMovementHref(input: {
  materialId: string;
  locationId?: string | null;
  kind: MovementKind;
  reason?: string | null;
  quantity?: number | string | null;
  partSerial?: string | null;
}): string {
  const params = new URLSearchParams();
  params.set("material_id", input.materialId);
  if (input.locationId) params.set("location_id", input.locationId);
  params.set("kind", input.kind);
  if (input.reason) params.set("reason", input.reason);
  if (
    input.quantity !== null &&
    input.quantity !== undefined &&
    String(input.quantity).trim() !== ""
  ) {
    params.set("quantity", String(input.quantity));
  }
  if (input.partSerial) params.set("part_serial", input.partSerial);
  return `/inventory/new?${params.toString()}`;
}

export function projectedStockOnHand(
  onHand: number,
  signedQuantity: number,
): number {
  return Number((onHand + signedQuantity).toFixed(3));
}

/** Example: "Adjustment decrease 2 pcs", "Opening stock 10 pcs". */
export function movementQuantitySummary(
  transactionType: string,
  quantity: number,
  unit: string,
): string {
  return `${movementTypeLabel(transactionType, quantity)} ${Math.abs(quantity)} ${unit}`;
}

export type StockMovementField =
  | "material_id"
  | "location_id"
  | "quantity"
  | "condition"
  | "reason"
  | "part_serial"
  | "received_cost_price_minor";

export type OpeningStockField = StockMovementField;
export type StockMovementErrors = Partial<Record<StockMovementField, string>>;
export type OpeningStockErrors = StockMovementErrors;

export interface StockMovementActionState {
  error: string | null;
  code: string | null;
  kind: MovementKind | null;
}

export type OpeningStockActionState = StockMovementActionState;

export const INITIAL_STOCK_MOVEMENT_STATE: StockMovementActionState = {
  error: null,
  code: null,
  kind: null,
};

export const INITIAL_OPENING_STOCK_STATE: OpeningStockActionState =
  INITIAL_STOCK_MOVEMENT_STATE;

export type QuantityResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

export function parseStockQuantity(raw: string): QuantityResult {
  const cleaned = raw.trim().replace(/,/g, "");
  if (!cleaned) return { ok: false, error: "Enter a quantity." };
  if (cleaned.startsWith("-")) {
    return { ok: false, error: "Quantity must be greater than 0." };
  }
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    return { ok: false, error: "Enter a valid quantity using digits." };
  }
  const fraction = cleaned.split(".")[1] ?? "";
  if (fraction.length > 3) {
    return {
      ok: false,
      error: "Enter a quantity with at most 3 decimal places.",
    };
  }
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) {
    return { ok: false, error: "Quantity must be greater than 0." };
  }
  if (value > STOCK_QUANTITY_MAX) {
    return {
      ok: false,
      error: "Quantity cannot exceed 1,000,000.",
    };
  }
  return { ok: true, value };
}

export const parseOpeningQuantity = parseStockQuantity;

function validateReason(reason: string, errors: StockMovementErrors): string {
  const cleaned = reason.trim();
  if (cleaned.length < STOCK_REASON_MIN) {
    errors.reason = "Reason must be at least 10 characters.";
  } else if (cleaned.length > STOCK_REASON_MAX) {
    errors.reason = "Reason must be 500 characters or fewer.";
  }
  return cleaned;
}

export interface OpeningStockInput {
  materialId: string;
  locationId: string;
  quantity: string;
  condition: string;
  reason: string;
  partSerial: string;
  costPrice: string;
  materialSerialised: boolean;
  includeCost: boolean;
}

export interface OpeningStockValues {
  material_id: string;
  location_id: string;
  quantity: number;
  condition: "new" | "used";
  reason: string;
  part_serial: string | null;
  received_cost_price_minor?: number | null;
}

export interface OpeningStockValidation {
  errors: OpeningStockErrors;
  values: OpeningStockValues | null;
}

export function validateOpeningStock(
  input: OpeningStockInput,
): OpeningStockValidation {
  const errors: StockMovementErrors = {};

  if (!input.materialId) {
    errors.material_id = "Choose an active material.";
  }
  if (!input.locationId) {
    errors.location_id = "Choose an active stock location.";
  }

  const quantity = parseStockQuantity(input.quantity);
  if (!quantity.ok) {
    errors.quantity = quantity.error;
  }

  const condition =
    input.condition === "used" ? "used" : input.condition === "new" ? "new" : null;
  if (!condition) {
    errors.condition = "Choose new or used condition.";
  }

  const reason = validateReason(input.reason, errors);

  const partSerial = input.partSerial.trim();
  if (input.materialSerialised && !partSerial) {
    errors.part_serial = "Scan or enter the part serial.";
  } else if (partSerial.length > 120) {
    errors.part_serial = "Serial must be 120 characters or fewer.";
  }

  let costPriceMinor: number | null | undefined;
  if (input.includeCost) {
    const cost = parseRupeesToPaise(input.costPrice);
    if (!cost.ok) {
      errors.received_cost_price_minor = cost.error;
    } else {
      costPriceMinor = cost.value;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { errors, values: null };
  }

  return {
    errors: {},
    values: {
      material_id: input.materialId,
      location_id: input.locationId,
      quantity: quantity.ok ? quantity.value : 0,
      condition: condition ?? "new",
      reason,
      part_serial: partSerial || null,
      ...(input.includeCost
        ? { received_cost_price_minor: costPriceMinor ?? null }
        : {}),
    },
  };
}

export interface AdjustmentInput {
  materialId: string;
  locationId: string;
  direction: "increase" | "decrease";
  quantity: string;
  condition: string;
  reason: string;
  partSerial: string;
}

export interface AdjustmentValues {
  material_id: string;
  location_id: string;
  direction: "increase" | "decrease";
  quantity: number;
  condition: "new" | "used";
  reason: string;
  part_serial: string | null;
}

export interface AdjustmentValidation {
  errors: StockMovementErrors;
  values: AdjustmentValues | null;
}

export function validateAdjustment(
  input: AdjustmentInput,
): AdjustmentValidation {
  const errors: StockMovementErrors = {};

  if (!input.materialId) {
    errors.material_id = "Choose an active material.";
  }
  if (!input.locationId) {
    errors.location_id = "Choose an active stock location.";
  }
  if (input.direction !== "increase" && input.direction !== "decrease") {
    errors.quantity = "Choose adjustment increase or decrease.";
  }

  const quantity = parseStockQuantity(input.quantity);
  if (!quantity.ok) {
    errors.quantity = quantity.error;
  }

  const condition =
    input.condition === "used" ? "used" : input.condition === "new" ? "new" : null;
  if (!condition) {
    errors.condition = "Choose new or used condition.";
  }

  const reason = validateReason(input.reason, errors);

  // Adjustments allow a bulk movement without a serial (existing ledger
  // rule); the optional serial is capped when supplied.
  const partSerial = input.partSerial.trim();
  if (partSerial.length > 120) {
    errors.part_serial = "Serial must be 120 characters or fewer.";
  }

  if (Object.keys(errors).length > 0) {
    return { errors, values: null };
  }

  return {
    errors: {},
    values: {
      material_id: input.materialId,
      location_id: input.locationId,
      direction: input.direction,
      quantity: quantity.ok ? quantity.value : 0,
      condition: condition ?? "new",
      reason,
      part_serial: partSerial || null,
    },
  };
}

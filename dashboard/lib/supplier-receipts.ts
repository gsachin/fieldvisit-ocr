// MW-18 / DEC-01: pure validation and error mapping for the S10 supplier
// receipt / GRN form. Mirrors backend SupplierReceiptCreate rules.

import type { Availability } from "../domain/types";
import { isIsoDate } from "./finance-export";
import { parseRupeesToPaise } from "./material-pricing";
import {
  parseStockQuantity,
  projectedStockOnHand,
} from "./stock-movement";

export const RECEIPT_PAGE_LIMIT = "50";
export const SUPPLIER_MAX = 120;
export const REFERENCE_MAX = 80;
export const GRN_LINE_MAX = 40;
export const RECEIPT_NOTE_MAX = 500;

/** MDA-162/MDA-186: recorded-list filter params preserved across the new-receipt flow. */
export const RECEIPT_FILTER_PARAM_KEYS = [
  "filter_supplier",
  "filter_material_id",
  "filter_q",
  "filter_location_id",
  "filter_from",
  "filter_to",
] as const;

export interface ReceiptFieldErrors {
  material_id?: string;
  location_id?: string;
  quantity?: string;
  supplier_name?: string;
  grn_reference?: string;
  invoice_reference?: string;
  invoice_date?: string;
  grn_line_no?: string;
  part_serial?: string;
  reason?: string;
  received_cost_price_minor?: string;
}

export interface SupplierReceiptInput {
  materialId: string;
  locationId: string;
  quantity: string;
  supplierName: string;
  grnReference: string;
  invoiceReference: string;
  invoiceDate: string;
  grnLineNo: string;
  partSerial: string;
  reason: string;
  costPrice: string;
  materialSerialised: boolean;
  includeCost: boolean;
}

export interface SupplierReceiptValues {
  material_id: string;
  location_id: string;
  quantity: number;
  condition: "new";
  supplier_name: string;
  grn_reference: string | null;
  invoice_reference: string | null;
  invoice_date: string | null;
  grn_line_no: string | null;
  part_serial: string | null;
  reason: string | null;
  received_cost_price_minor?: number | null;
}

export interface SupplierReceiptValidation {
  errors: ReceiptFieldErrors;
  values: SupplierReceiptValues | null;
}

export function validateSupplierReceipt(
  input: SupplierReceiptInput,
): SupplierReceiptValidation {
  const errors: ReceiptFieldErrors = {};
  if (!input.materialId) errors.material_id = "Choose an active material.";
  if (!input.locationId) errors.location_id = "Choose an active stock location.";

  const quantity = parseStockQuantity(input.quantity);
  if (!quantity.ok) {
    errors.quantity = quantity.error;
  } else if (input.materialSerialised && quantity.value !== 1) {
    errors.quantity =
      "Serialised parts must be received one per line with quantity 1.";
  }

  const supplier = input.supplierName.trim();
  if (!supplier) {
    errors.supplier_name = "Enter the supplier name.";
  } else if (supplier.length > SUPPLIER_MAX) {
    errors.supplier_name = `Supplier name must be ${SUPPLIER_MAX} characters or fewer.`;
  }

  const grn = input.grnReference.trim();
  const invoice = input.invoiceReference.trim();
  if (!grn && !invoice) {
    errors.grn_reference = "Enter a GRN reference or an invoice reference.";
  } else {
    if (grn.length > REFERENCE_MAX) {
      errors.grn_reference = `GRN reference must be ${REFERENCE_MAX} characters or fewer.`;
    }
    if (invoice.length > REFERENCE_MAX) {
      errors.invoice_reference = `Invoice reference must be ${REFERENCE_MAX} characters or fewer.`;
    }
  }

  const invoiceDate = input.invoiceDate.trim();
  if (invoiceDate && !isIsoDate(invoiceDate)) {
    errors.invoice_date = "Enter a valid invoice date.";
  }

  const lineNo = input.grnLineNo.trim();
  if (lineNo.length > GRN_LINE_MAX) {
    errors.grn_line_no = `GRN line number must be ${GRN_LINE_MAX} characters or fewer.`;
  }

  const partSerial = input.partSerial.trim();
  if (input.materialSerialised && !partSerial) {
    errors.part_serial = "Scan or enter the part serial.";
  } else if (partSerial.length > 120) {
    errors.part_serial = "Serial must be 120 characters or fewer.";
  }

  const reason = input.reason.trim();
  if (reason.length > RECEIPT_NOTE_MAX) {
    errors.reason = `Note must be ${RECEIPT_NOTE_MAX} characters or fewer.`;
  }

  let costMinor: number | null | undefined;
  if (input.includeCost) {
    const parsed = parseRupeesToPaise(input.costPrice);
    if (!parsed.ok) {
      errors.received_cost_price_minor = parsed.error;
    } else {
      costMinor = parsed.value;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { errors, values: null };
  }
  const values: SupplierReceiptValues = {
    material_id: input.materialId,
    location_id: input.locationId,
    quantity: quantity.ok ? quantity.value : 0,
    condition: "new",
    supplier_name: supplier,
    grn_reference: grn || null,
    invoice_reference: invoice || null,
    invoice_date: invoiceDate || null,
    grn_line_no: lineNo || null,
    part_serial: partSerial || null,
    reason: reason || null,
  };
  if (input.includeCost) {
    values.received_cost_price_minor = costMinor ?? null;
  }
  return { errors, values };
}

export interface ReceiptErrorResult {
  message: string;
  code: string;
  existingReceiptId: string | null;
  fieldErrors: ReceiptFieldErrors;
}

const RECEIPT_FIELD_KEYS: (keyof ReceiptFieldErrors)[] = [
  "material_id",
  "location_id",
  "quantity",
  "supplier_name",
  "grn_reference",
  "invoice_reference",
  "invoice_date",
  "grn_line_no",
  "part_serial",
  "reason",
  "received_cost_price_minor",
];

function receiptFieldErrors(
  fields?: { field: string; message: string }[],
): ReceiptFieldErrors {
  const errors: ReceiptFieldErrors = {};
  for (const field of fields ?? []) {
    const key = field.field as keyof ReceiptFieldErrors;
    const message = (field.message ?? "").trim().replace(/^Value error,\s*/i, "");
    if (!RECEIPT_FIELD_KEYS.includes(key) || !message || errors[key]) continue;
    errors[key] = message;
  }
  return errors;
}

export function receiptErrorMapping({
  code,
  message,
  fields,
}: {
  code: string | null | undefined;
  message?: string | null;
  fields?: { field: string; message: string }[];
}): ReceiptErrorResult {
  const normalized = code ?? "UNKNOWN";
  const fieldErrors = receiptFieldErrors(fields);
  const fieldMessage = fields?.[0]?.message?.replace(/^Value error,\s*/i, "");
  const existingReceiptId =
    fields?.find((field) => field.field === "existing_receipt_id")?.message ??
    null;
  switch (normalized) {
    case "RECEIPT_DUPLICATE":
      return {
        message:
          message ??
          "A supplier receipt with this supplier/GRN reference already exists for this material.",
        code: normalized,
        existingReceiptId,
        fieldErrors,
      };
    case "SERIAL_ALREADY_RECEIVED":
      return {
        message:
          message ??
          "That serial number has already been received. Use another serial or view the existing receipt.",
        code: normalized,
        existingReceiptId,
        fieldErrors,
      };
    case "COMMERCIAL_FIELD_FORBIDDEN":
      return {
        message:
          "Only master-data or system admins can enter a received cost price.",
        code: normalized,
        existingReceiptId: null,
        fieldErrors: {},
      };
    case "LOCATION_INACTIVE":
      return {
        message:
          "That stock location is inactive. Choose an active location.",
        code: normalized,
        existingReceiptId: null,
        fieldErrors: {},
      };
    case "LOCATION_UNKNOWN":
      return {
        message: "That stock location was not found. Choose a location from the list.",
        code: normalized,
        existingReceiptId: null,
        fieldErrors: {},
      };
    case "VALIDATION_FAILED":
      return {
        message:
          fieldMessage ??
          message ??
          "Check the receipt fields and submit again.",
        code: normalized,
        existingReceiptId: null,
        fieldErrors,
      };
    case "FORBIDDEN":
      return {
        message:
          "Your role cannot record supplier receipts. Ask an inventory user or system admin.",
        code: normalized,
        existingReceiptId: null,
        fieldErrors: {},
      };
    case "SESSION_INVALID":
    case "ACTOR_REQUIRED":
    case "UNAUTHORIZED":
      return {
        message:
          "Your session has expired or could not be verified. Sign in again to continue.",
        code: normalized,
        existingReceiptId: null,
        fieldErrors: {},
      };
    default:
      return {
        message: message ?? "The supplier receipt could not be recorded.",
        code: normalized,
        existingReceiptId,
        fieldErrors,
      };
  }
}

export interface SupplierReceiptActionState {
  error: string | null;
  code: string | null;
  existingReceiptId: string | null;
  fieldErrors: ReceiptFieldErrors;
}

export const INITIAL_SUPPLIER_RECEIPT_STATE: SupplierReceiptActionState = {
  error: null,
  code: null,
  existingReceiptId: null,
  fieldErrors: {},
};

// --- G05 supplier receipt picker draft helpers (MDA-152/MDA-183) ----------

export interface ReceiptDraft {
  supplier?: string | null;
  grn?: string | null;
  invoiceReference?: string | null;
  invoiceDate?: string | null;
  grnLineNo?: string | null;
  locationId?: string | null;
  /** MDA-162/MDA-186: recorded-list filters preserved through the picker. */
  filters?: Record<string, string>;
}

/**
 * Query for the receipt picker preserving typed header values. The
 * "Choose another material" link builds this from live form state so
 * supplier/GRN/invoice/date/line/location (and recorded-list filters) survive
 * the picker round-trip.
 */
export function buildReceiptDraftQuery(draft: ReceiptDraft): string {
  const params = new URLSearchParams();
  if (draft.supplier && draft.supplier.trim()) {
    params.set("supplier", draft.supplier);
  }
  if (draft.grn && draft.grn.trim()) params.set("grn", draft.grn);
  if (draft.invoiceReference && draft.invoiceReference.trim()) {
    params.set("invoice_reference", draft.invoiceReference);
  }
  if (draft.invoiceDate && draft.invoiceDate.trim()) {
    params.set("invoice_date", draft.invoiceDate);
  }
  if (draft.grnLineNo && draft.grnLineNo.trim()) {
    params.set("grn_line_no", draft.grnLineNo);
  }
  if (draft.locationId && draft.locationId.trim()) {
    params.set("location_id", draft.locationId);
  }
  const filters = draft.filters ?? {};
  for (const key of RECEIPT_FILTER_PARAM_KEYS) {
    const value = filters[key]?.trim();
    if (value) params.set(key, value);
  }
  return params.toString();
}

export function receiptPickerHref(draft: ReceiptDraft = {}): string {
  const query = buildReceiptDraftQuery(draft);
  return query ? `/inventory/receipts?${query}` : "/inventory/receipts";
}

export function receiptMaterialHref(
  materialId: string,
  draft: ReceiptDraft = {},
): string {
  const params = new URLSearchParams(buildReceiptDraftQuery(draft));
  params.set("material_id", materialId);
  return `/inventory/receipts?${params.toString()}`;
}

// --- G05 receipt stock preview (IU-055/IU-059/MDA-151/MDA-182) -------------

export interface ReceiptStockPreview {
  /** True when a location has been chosen; false shows a "choose" prompt. */
  locationSelected: boolean;
  locationCode: string;
  hasStockRow: boolean;
  onHand: number;
  available: number | null;
  projected: number | null;
}

/**
 * Derive the stock-impact preview for the *selected* location only.
 * Never falls back to the material default location or another availability
 * row: a location with no projection row yet shows on-hand 0 and a projected
 * on-hand equal to the receipt quantity.
 */
export function resolveReceiptStockPreview(input: {
  availability: Pick<
    Availability,
    "location_id" | "location_code" | "on_hand" | "available"
  >[];
  locationId: string;
  selectedLocationCode?: string | null;
  quantity: string;
}): ReceiptStockPreview {
  const parsed = parseStockQuantity(input.quantity);
  const quantity = parsed.ok ? parsed.value : null;
  if (!input.locationId) {
    return {
      locationSelected: false,
      locationCode: input.selectedLocationCode ?? "",
      hasStockRow: false,
      onHand: 0,
      available: null,
      projected: null,
    };
  }
  const row =
    input.availability.find((item) => item.location_id === input.locationId) ??
    null;
  const locationCode =
    row?.location_code ??
    input.selectedLocationCode ??
    "Selected location";
  if (row === null) {
    return {
      locationSelected: true,
      locationCode,
      hasStockRow: false,
      onHand: 0,
      available: null,
      projected: quantity,
    };
  }
  return {
    locationSelected: true,
    locationCode,
    hasStockRow: true,
    onHand: row.on_hand,
    available: row.available,
    projected:
      quantity === null ? null : projectedStockOnHand(row.on_hand, quantity),
  };
}

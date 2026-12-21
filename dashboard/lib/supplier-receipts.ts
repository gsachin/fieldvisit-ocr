// MW-18 / DEC-01: pure validation and error mapping for the S10 supplier
// receipt / GRN form. Mirrors backend SupplierReceiptCreate rules.

import { isIsoDate } from "./finance-export";
import { parseRupeesToPaise } from "./material-pricing";
import { parseStockQuantity } from "./stock-movement";

export const RECEIPT_PAGE_LIMIT = "50";
export const SUPPLIER_MAX = 120;
export const REFERENCE_MAX = 80;
export const GRN_LINE_MAX = 40;
export const RECEIPT_NOTE_MAX = 500;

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
  if (!quantity.ok) errors.quantity = quantity.error;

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
  const fieldMessage = fields?.[0]?.message?.replace(/^Value error,\s*/i, "");
  switch (normalized) {
    case "RECEIPT_DUPLICATE":
      return {
        message:
          message ??
          "A supplier receipt with this supplier/GRN reference already exists for this material.",
        code: normalized,
        existingReceiptId:
          fields?.find((field) => field.field === "existing_receipt_id")
            ?.message ?? null,
      };
    case "SERIAL_ALREADY_RECEIVED":
      return {
        message:
          message ??
          "That serial number has already been received. Use another serial or view the existing receipt.",
        code: normalized,
        existingReceiptId: null,
      };
    case "COMMERCIAL_FIELD_FORBIDDEN":
      return {
        message:
          "Only master-data or system admins can enter a received cost price.",
        code: normalized,
        existingReceiptId: null,
      };
    case "LOCATION_INACTIVE":
      return {
        message:
          "That stock location is inactive. Choose an active location.",
        code: normalized,
        existingReceiptId: null,
      };
    case "LOCATION_UNKNOWN":
      return {
        message: "That stock location was not found. Choose a location from the list.",
        code: normalized,
        existingReceiptId: null,
      };
    case "VALIDATION_FAILED":
      return {
        message:
          fieldMessage ??
          message ??
          "Check the receipt fields and submit again.",
        code: normalized,
        existingReceiptId: null,
      };
    case "FORBIDDEN":
      return {
        message:
          "Your role cannot record supplier receipts. Ask an inventory user or system admin.",
        code: normalized,
        existingReceiptId: null,
      };
    case "SESSION_INVALID":
    case "ACTOR_REQUIRED":
    case "UNAUTHORIZED":
      return {
        message:
          "Your session has expired or could not be verified. Sign in again to continue.",
        code: normalized,
        existingReceiptId: null,
      };
    default:
      return {
        message: message ?? "The supplier receipt could not be recorded.",
        code: normalized,
        existingReceiptId: null,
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

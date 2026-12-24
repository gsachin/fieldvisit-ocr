// G12 / RM-040, RM-041: shared state and payload parsers for the quotation
// workspace server actions (lifecycle, PDF/send, PO capture/approve, releases).

export interface CommercialActionState {
  error: string | null;
  success: string | null;
  fieldErrors: Record<string, string>;
  code: string | null;
  requestId?: string | null;
}

export const INITIAL_COMMERCIAL_ACTION_STATE: CommercialActionState = {
  error: null,
  success: null,
  fieldErrors: {},
  code: null,
  requestId: null,
};

export interface PurchaseOrderLinePayload {
  description: string;
  hsn_sac: string | null;
  quantity: number;
  rate_paise: number;
  discount_paise: number;
  gst_rate_bp: number;
}

export interface ReleaseLinePayload {
  line_no: number;
  quantity: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

export function parsePurchaseOrderLinesJson(
  raw: string,
): { lines: PurchaseOrderLinePayload[] } | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Add at least one valid purchase-order line." };
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return { error: "Add at least one purchase-order line." };
  }
  const lines: PurchaseOrderLinePayload[] = [];
  for (const [index, entry] of parsed.entries()) {
    if (!isRecord(entry)) {
      return { error: `Line ${index + 1} is not valid.` };
    }
    const description = String(entry.description ?? "").trim();
    if (!description) {
      return { error: `Line ${index + 1} needs a description.` };
    }
    const quantity = Number(entry.quantity);
    const ratePaise = Number(entry.rate_paise);
    const discountPaise = Number(entry.discount_paise ?? 0);
    const gstBp = Number(entry.gst_rate_bp ?? 0);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { error: `Line ${index + 1} needs a quantity greater than 0.` };
    }
    if (!Number.isFinite(ratePaise) || ratePaise < 0) {
      return { error: `Line ${index + 1} needs a valid rate.` };
    }
    if (!Number.isFinite(discountPaise) || discountPaise < 0) {
      return { error: `Line ${index + 1} has an invalid discount.` };
    }
    if (!Number.isFinite(gstBp) || gstBp < 0 || gstBp > 10000) {
      return { error: `Line ${index + 1} has an invalid GST rate.` };
    }
    lines.push({
      description,
      hsn_sac: String(entry.hsn_sac ?? "").trim() || null,
      quantity,
      rate_paise: Math.round(ratePaise),
      discount_paise: Math.round(discountPaise),
      gst_rate_bp: Math.round(gstBp),
    });
  }
  return { lines };
}

export function parseReleaseLinesJson(
  raw: string,
): { lines: ReleaseLinePayload[] } | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Enter a valid release quantity." };
  }
  if (!Array.isArray(parsed)) {
    return { error: "Enter a valid release quantity." };
  }
  const lines: ReleaseLinePayload[] = [];
  for (const entry of parsed) {
    if (!isRecord(entry)) continue;
    const lineNo = Number(entry.line_no);
    const quantity = Number(entry.quantity);
    if (!Number.isInteger(lineNo) || lineNo <= 0) continue;
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { error: `Line ${lineNo} needs a quantity greater than 0.` };
    }
    lines.push({ line_no: lineNo, quantity });
  }
  if (lines.length === 0) {
    return { error: "Enter a quantity for at least one part line." };
  }
  return { lines };
}

/** Parse a user-entered rupee value to integer paise, or null when invalid. */
export function rupeesToPaise(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.round(value * 100);
}

export interface PurchaseOrderFormLine {
  description: string;
  hsn_sac: string;
  quantity: string;
  rate: string;
  discount: string;
  gst: string;
}

export interface PurchaseOrderFormValues {
  poNumber: string;
  poDate: string;
  billingAddress: string;
  deliveryAddress: string;
  pan: string;
  gstin: string;
  contact: string;
  terms: string;
  documentAttachmentId: string;
  lines: PurchaseOrderFormLine[];
}

export function emptyPurchaseOrderLine(): PurchaseOrderFormLine {
  return {
    description: "",
    hsn_sac: "",
    quantity: "1",
    rate: "0.00",
    discount: "0.00",
    gst: "18",
  };
}

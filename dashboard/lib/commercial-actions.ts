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

// --- T14 web quotation preparation -----------------------------------------

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Convert a user-entered GST percentage to basis points, or null when invalid. */
export function percentToBasisPoints(raw: string): number | null {
  const trimmed = raw.trim() || "0";
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0 || value > 100) return null;
  return Math.round(value * 100);
}

export interface QuotationLinePayload {
  kind: "part" | "service";
  material_id: string | null;
  service_id: string | null;
  description: string;
  hsn_sac: string | null;
  quantity: number;
  unit: string | null;
  // CQW/Q01 + D-CQW-03: money is optional; absent keys mean "unset", not 0.
  rate_paise?: number;
  discount_paise?: number;
  gst_rate_bp?: number;
}

export function parseQuotationLinesJson(
  raw: string,
): { lines: QuotationLinePayload[] } | { error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { error: "Add at least one valid quotation line." };
  }
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return { error: "Add at least one quotation line." };
  }
  const lines: QuotationLinePayload[] = [];
  for (const [index, entry] of parsed.entries()) {
    if (!isRecord(entry)) {
      return { error: `Line ${index + 1} is not valid.` };
    }
    const kind = entry.kind === "service" ? "service" : entry.kind === "part" ? "part" : null;
    if (!kind) {
      return { error: `Line ${index + 1} must be a part or service line.` };
    }
    const description = String(entry.description ?? "").trim();
    if (!description) {
      return { error: `Line ${index + 1} needs a description.` };
    }
    const quantity = Number(entry.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { error: `Line ${index + 1} needs a quantity greater than 0.` };
    }
    const moneyPresent = (key: string): boolean => {
      const value = entry[key];
      return (
        value !== undefined &&
        value !== null &&
        !(typeof value === "string" && value.trim() === "")
      );
    };
    let ratePaise: number | undefined;
    if (moneyPresent("rate_paise")) {
      const parsedRate = Number(entry.rate_paise);
      if (!Number.isFinite(parsedRate) || parsedRate < 0) {
        return { error: `Line ${index + 1} needs a valid rate.` };
      }
      ratePaise = Math.round(parsedRate);
    }
    let discountPaise: number | undefined;
    if (moneyPresent("discount_paise")) {
      const parsedDiscount = Number(entry.discount_paise);
      if (!Number.isFinite(parsedDiscount) || parsedDiscount < 0) {
        return { error: `Line ${index + 1} has an invalid discount.` };
      }
      discountPaise = Math.round(parsedDiscount);
    }
    let gstBp: number | undefined;
    if (moneyPresent("gst_rate_bp")) {
      const parsedGst = Number(entry.gst_rate_bp);
      if (!Number.isFinite(parsedGst) || parsedGst < 0 || parsedGst > 10000) {
        return { error: `Line ${index + 1} has an invalid GST rate.` };
      }
      gstBp = Math.round(parsedGst);
    }
    const materialId = String(entry.material_id ?? "").trim();
    const serviceId = String(entry.service_id ?? "").trim();
    if (kind === "part") {
      if (!UUID_PATTERN.test(materialId)) {
        return { error: `Line ${index + 1} needs a material for a part line.` };
      }
      if (serviceId) {
        return { error: `Line ${index + 1}: only service lines can reference a service.` };
      }
    } else {
      if (materialId) {
        return { error: `Line ${index + 1}: service lines cannot reference a material.` };
      }
      if (serviceId && !UUID_PATTERN.test(serviceId)) {
        return { error: `Line ${index + 1} has an invalid service reference.` };
      }
    }
    const line: QuotationLinePayload = {
      kind,
      material_id: kind === "part" ? materialId : null,
      service_id: kind === "service" && serviceId ? serviceId : null,
      description,
      hsn_sac: String(entry.hsn_sac ?? "").trim() || null,
      quantity,
      unit: String(entry.unit ?? "").trim() || null,
    };
    if (ratePaise !== undefined) line.rate_paise = ratePaise;
    if (discountPaise !== undefined) line.discount_paise = discountPaise;
    if (gstBp !== undefined) line.gst_rate_bp = gstBp;
    lines.push(line);
  }
  return { lines };
}

export interface QuotationFormLine {
  kind: "part" | "service";
  material_id: string;
  service_id: string;
  description: string;
  hsn_sac: string;
  quantity: string;
  unit: string;
  rate: string;
  discount: string;
  gst: string;
}

export interface QuotationFormValues {
  ticketId: string;
  customerGstin: string;
  validUntil: string;
  terms: string;
  description: string;
  contingency: string;
  lines: QuotationFormLine[];
}

export function emptyQuotationLine(
  kind: "part" | "service" = "part",
): QuotationFormLine {
  return {
    kind,
    material_id: "",
    service_id: "",
    description: "",
    hsn_sac: "",
    quantity: "1",
    unit: kind === "part" ? "pcs" : "job",
    rate: "",
    discount: "",
    gst: "",
  };
}

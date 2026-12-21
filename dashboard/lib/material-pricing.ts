// MW-04 / DEC-10: exact rupee/GST parsing and inline validation for the
// Materials form. Money is stored in paise and GST in basis points; parsing
// uses integer math so no float rounding can silently change a value.

export const MAX_MATERIAL_PRICE_PAISE = 100_000_000;

export type ParseResult =
  | { ok: true; value: number | null }
  | { ok: false; error: string };

export type MaterialPricingField =
  | "sale_price"
  | "cost_price"
  | "gst_rate_percent"
  | "hsn_sac";

export type MaterialPricingErrors = Partial<
  Record<MaterialPricingField, string>
>;

export interface MaterialPricingInput {
  chargeable: boolean;
  salePrice: string;
  costPrice: string;
  gstPercent: string;
  hsnSac: string;
  includeCost: boolean;
}

export interface MaterialPricingValues {
  chargeable: boolean;
  unit_price_minor: number;
  cost_price_minor?: number | null;
  gst_rate_bp: number | null;
  hsn_sac: string | null;
}

export interface MaterialPricingValidation {
  errors: MaterialPricingErrors;
  values: MaterialPricingValues | null;
}

function cleanAmount(raw: string): string {
  return raw.trim().replace(/[₹,\s]/g, "");
}

/** Parse a rupee text field into exact paise (at most 2 decimals). */
export function parseRupeesToPaise(raw: string): ParseResult {
  const cleaned = cleanAmount(raw);
  if (cleaned === "") return { ok: true, value: null };
  if (cleaned.startsWith("-")) {
    return { ok: false, error: "Amount cannot be negative." };
  }
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    return {
      ok: false,
      error: "Enter a valid amount using digits and a decimal point.",
    };
  }
  const [wholePart, fractionPart = ""] = cleaned.split(".");
  if (fractionPart.length > 2) {
    return {
      ok: false,
      error: "Enter an amount with at most 2 decimal places.",
    };
  }
  const whole = Number.parseInt(wholePart, 10);
  if (!Number.isSafeInteger(whole)) {
    return { ok: false, error: "Enter a valid amount." };
  }
  const paise = whole * 100 + Number.parseInt(fractionPart.padEnd(2, "0") || "0", 10);
  if (!Number.isSafeInteger(paise)) {
    return { ok: false, error: "Enter a valid amount." };
  }
  return { ok: true, value: paise };
}

/** Format paise for a text input without grouping/currency symbol. */
export function paiseToRupeeInput(value: number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (!Number.isFinite(value) || value < 0) return "";
  const paise = Math.round(value);
  const whole = Math.floor(paise / 100);
  const fraction = String(paise % 100).padStart(2, "0");
  return `${whole}.${fraction}`;
}

/** Parse a GST percentage (at most 2 decimals, 0–100) into basis points. */
export function parseGstPercentToBasisPoints(raw: string): ParseResult {
  const cleaned = raw.trim().replace(/[%,\s]/g, "");
  if (cleaned === "") return { ok: true, value: null };
  if (cleaned.startsWith("-")) {
    return { ok: false, error: "GST rate cannot be negative." };
  }
  if (!/^\d+(\.\d+)?$/.test(cleaned)) {
    return {
      ok: false,
      error: "Enter a valid GST rate using digits and a decimal point.",
    };
  }
  const [wholePart, fractionPart = ""] = cleaned.split(".");
  if (fractionPart.length > 2) {
    return {
      ok: false,
      error: "Enter a GST rate with at most 2 decimal places.",
    };
  }
  const whole = Number.parseInt(wholePart, 10);
  if (!Number.isSafeInteger(whole) || whole > 100) {
    return { ok: false, error: "GST rate must be between 0% and 100%." };
  }
  const basisPoints =
    whole * 100 + Number.parseInt(fractionPart.padEnd(2, "0") || "0", 10);
  if (basisPoints > 10_000) {
    return { ok: false, error: "GST rate must be between 0% and 100%." };
  }
  return { ok: true, value: basisPoints };
}

/** Format basis points for the GST percentage input (never raw bp). */
export function basisPointsToPercentInput(
  basisPoints: number | null | undefined,
): string {
  if (basisPoints === null || basisPoints === undefined) return "";
  if (!Number.isFinite(basisPoints) || basisPoints < 0) return "";
  const rounded = Math.round(basisPoints);
  const whole = Math.floor(rounded / 100);
  const fraction = rounded % 100;
  if (fraction === 0) return String(whole);
  return `${whole}.${String(fraction).padStart(2, "0").replace(/0+$/, "")}`;
}

/**
 * Validate the commercial block of the Materials form (DEC-02/MW-04).
 * Returns API-ready values only when every field is valid.
 */
export function validateMaterialPricing(
  input: MaterialPricingInput,
): MaterialPricingValidation {
  const errors: MaterialPricingErrors = {};

  const sale = parseRupeesToPaise(input.salePrice);
  let salePrice: number | null = null;
  if (!sale.ok) {
    errors.sale_price = sale.error;
  } else {
    // Blank means ₹0 for a non-chargeable part.
    salePrice = sale.value ?? (input.chargeable ? null : 0);
    if (salePrice !== null && salePrice > MAX_MATERIAL_PRICE_PAISE) {
      errors.sale_price = "Sale price cannot exceed ₹10,00,000.00.";
    } else if (input.chargeable && (salePrice === null || salePrice <= 0)) {
      errors.sale_price =
        "Enter a sale price above ₹0 or untick Chargeable part.";
    } else if (!input.chargeable && salePrice !== 0) {
      errors.sale_price =
        "Sale price must be ₹0 for a non-chargeable part.";
    }
  }

  let costPrice: number | null | undefined;
  if (input.includeCost) {
    const cost = parseRupeesToPaise(input.costPrice);
    if (!cost.ok) {
      errors.cost_price = cost.error;
    } else {
      costPrice = cost.value;
    }
  }

  const gst = parseGstPercentToBasisPoints(input.gstPercent);
  if (!gst.ok) {
    errors.gst_rate_percent = gst.error;
  }

  const hsnSac = input.hsnSac.trim();
  if (hsnSac.length > 20) {
    errors.hsn_sac = "HSN/SAC must be 20 characters or fewer.";
  }

  if (Object.keys(errors).length > 0) {
    return { errors, values: null };
  }

  return {
    errors: {},
    values: {
      chargeable: input.chargeable,
      unit_price_minor: salePrice ?? 0,
      ...(input.includeCost ? { cost_price_minor: costPrice ?? null } : {}),
      gst_rate_bp: gst.ok ? gst.value : null,
      hsn_sac: hsnSac || null,
    },
  };
}

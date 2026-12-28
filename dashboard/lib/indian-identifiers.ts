// Shared Indian identifier validation for dashboard forms. Mirrors the
// backend rules in backend/app/finance/gst.py and backend/app/address_fields.py
// so the client shows the same specific message the API would return.
//
// GSTIN (GSTN structure): 2-digit state code (01-38) + 10-character PAN +
// 13th entity/registration code (1-9, A-Z) + 14th 'Z' + 15th mod-36 check digit.
// PAN (Income Tax Department): five letters + four digits + one letter;
// 4th character holder type (A, B, C, F, G, H, J, L, P, T), digits 6-9
// not 0000, 10th letter check digit.
// PIN (India Post): exactly 6 numeric digits, first digit 1-9.

export const VALID_GST_STATE_CODES = new Set(
  Array.from({ length: 38 }, (_, index) => String(index + 1).padStart(2, "0")),
);

export const PAN_HOLDER_TYPE_CODES = "ABCFGHJLPT";
const GSTIN_ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function normalizeGstin(raw: string | null | undefined): string {
  return (raw ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

export function normalizePan(raw: string | null | undefined): string {
  return (raw ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

export function gstinChecksum(firstFourteen: string): string {
  let total = 0;
  for (let index = 0; index < firstFourteen.length; index += 1) {
    const value = GSTIN_ALPHABET.indexOf(firstFourteen[index]);
    const product = value * (index % 2 === 0 ? 1 : 2);
    total += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_ALPHABET[(36 - (total % 36)) % 36];
}

export function panValidationError(
  raw: string | null | undefined,
  options: { required?: boolean } = {},
): string | null {
  const normalized = normalizePan(raw);
  if (!normalized) {
    return options.required ? "PAN is required." : null;
  }
  if (normalized.length !== 10) {
    return `PAN must be exactly 10 characters (currently ${normalized.length}).`;
  }
  const letters = normalized.slice(0, 5);
  if (!/^[A-Z]{5}$/.test(letters)) {
    return "PAN characters 1-5 must be letters (A-Z).";
  }
  if (!PAN_HOLDER_TYPE_CODES.includes(normalized[3])) {
    return `PAN 4th character must be a valid holder type (A, B, C, F, G, H, J, L, P or T); got '${normalized[3]}'.`;
  }
  const digits = normalized.slice(5, 9);
  if (!/^[0-9]{4}$/.test(digits)) {
    return "PAN characters 6-9 must be digits (0-9).";
  }
  if (digits === "0000") {
    return "PAN characters 6-9 cannot be 0000.";
  }
  if (!/^[A-Z]$/.test(normalized[9])) {
    return "PAN character 10 must be a letter (A-Z).";
  }
  return null;
}

export function gstinValidationError(
  raw: string | null | undefined,
  options: { required?: boolean } = {},
): string | null {
  const normalized = normalizeGstin(raw);
  if (!normalized) {
    return options.required ? "GSTIN is required." : null;
  }
  if (normalized.length !== 15) {
    return `GSTIN must be exactly 15 characters (currently ${normalized.length}).`;
  }
  const stateCode = normalized.slice(0, 2);
  if (!/^[0-9]{2}$/.test(stateCode)) {
    return "GSTIN first 2 characters must be the numeric state code (e.g., 27 for Maharashtra).";
  }
  if (!VALID_GST_STATE_CODES.has(stateCode)) {
    return `GSTIN state code '${stateCode}' is not a valid GST state code.`;
  }
  const panError = panValidationError(normalized.slice(2, 12));
  if (panError) {
    return `GSTIN characters 3-12 are not a valid PAN: ${panError}`;
  }
  const entityCode = normalized[12];
  if (!/[1-9A-Z]/.test(entityCode)) {
    return "GSTIN 13th character must be the entity/registration code (1-9 or A-Z).";
  }
  if (normalized[13] !== "Z") {
    return "GSTIN 14th character must be 'Z'.";
  }
  const expected = gstinChecksum(normalized.slice(0, 14));
  if (normalized[14] !== expected) {
    return `GSTIN check digit (15th character) is invalid; expected '${expected}' for the first 14 characters.`;
  }
  return null;
}

export function pinValidationError(
  raw: string | null | undefined,
  options: { required?: boolean } = {},
): string | null {
  const pin = (raw ?? "").trim();
  if (!pin) {
    return options.required ? "PIN code is required." : null;
  }
  if (/[^0-9]/.test(pin)) {
    return "PIN code must contain only digits (0-9).";
  }
  if (pin.length !== 6) {
    return `PIN code must be exactly 6 digits (currently ${pin.length}).`;
  }
  if (pin.startsWith("0")) {
    return "PIN code must start with a digit from 1 to 9.";
  }
  return null;
}

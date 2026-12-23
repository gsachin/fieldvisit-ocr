/**
 * Pure helpers for the finance handoff export (MOD-07 Phase 0): strict
 * date-window validation and query building shared by the export page
 * and its BFF download route. Only `from`/`to`/`format` ever leave the
 * dashboard — anything else is dropped, never proxied through.
 */

export function isIsoDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export class FinanceExportWindowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FinanceExportWindowError";
  }
}

/**
 * Validate the handoff window. Blank bounds mean "unbounded"; any non-blank
 * bound must be a real ISO calendar date and From must not be after To.
 * Returns a user-facing message, or null when the window is valid.
 */
export function financeExportWindowError(
  from?: string | null,
  to?: string | null,
): string | null {
  const fromRaw = from ?? "";
  const toRaw = to ?? "";
  if (fromRaw && !isIsoDate(fromRaw)) return "Enter a valid From date.";
  if (toRaw && !isIsoDate(toRaw)) return "Enter a valid To date.";
  if (fromRaw && toRaw && fromRaw > toRaw) return "From must be on or before To.";
  return null;
}

/**
 * Build the allow-listed export query. Strict: an invalid, reversed or
 * half-invalid window throws instead of silently dropping the bound (which
 * previously widened the export to all dates — RM-029).
 */
export function buildFinanceExportQuery(input: {
  from?: string | null;
  to?: string | null;
  format?: string | null;
}): string {
  const from = input.from ?? "";
  const to = input.to ?? "";
  const error = financeExportWindowError(from, to);
  if (error) throw new FinanceExportWindowError(error);
  const query = new URLSearchParams();
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  query.set("format", input.format === "csv" ? "csv" : "json");
  return query.toString();
}

export function formatAgeSeconds(totalSeconds: number | null): string {
  if (totalSeconds === null) return "—";
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const minutes = Math.floor(totalSeconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export function formatPaise(paise: number): string {
  return (paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

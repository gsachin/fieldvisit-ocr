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

export function buildFinanceExportQuery(input: {
  from?: string | null;
  to?: string | null;
  format?: string | null;
}): string {
  const query = new URLSearchParams();
  if (isIsoDate(input.from)) query.set("from", input.from);
  if (isIsoDate(input.to)) query.set("to", input.to);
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

/**
 * MDA-185 / MDA-154: browser-session supplier receipt line counter.
 *
 * Each verified "Save & add another" confirmation adds one entry keyed by
 * receipt id so reloading the same confirmation never double-counts. Entries
 * are grouped by supplier + GRN/invoice reference + UTC day for the summary
 * "N receipt lines for supplier/GRN".
 */

export const RECEIPT_SESSION_STORAGE_KEY = "anita.supplierReceiptSession.v1";
export const RECEIPT_SESSION_MAX_ENTRIES = 100;

export interface ReceiptSessionEntry {
  id: string;
  supplier: string;
  reference: string;
  lineNo: string;
  day: string;
}

export interface ReceiptSessionGroup {
  supplier: string;
  reference: string;
  day: string;
  count: number;
}

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function parseReceiptSessionEntries(
  raw: string | null | undefined,
): ReceiptSessionEntry[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const seen = new Set<string>();
  const entries: ReceiptSessionEntry[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const id = clean(record.id, 64);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    entries.push({
      id,
      supplier: clean(record.supplier, 120),
      reference: clean(record.reference, 80),
      lineNo: clean(record.lineNo, 40),
      day: clean(record.day, 10),
    });
  }
  return entries.slice(-RECEIPT_SESSION_MAX_ENTRIES);
}

export function addReceiptSessionEntry(
  entries: ReceiptSessionEntry[],
  entry: ReceiptSessionEntry,
): ReceiptSessionEntry[] {
  const normalized: ReceiptSessionEntry = {
    id: clean(entry.id, 64),
    supplier: clean(entry.supplier, 120),
    reference: clean(entry.reference, 80),
    lineNo: clean(entry.lineNo, 40),
    day: clean(entry.day, 10),
  };
  if (!normalized.id || entries.some((item) => item.id === normalized.id)) {
    return entries;
  }
  return [...entries, normalized].slice(-RECEIPT_SESSION_MAX_ENTRIES);
}

export function groupReceiptSessionEntries(
  entries: ReceiptSessionEntry[],
): ReceiptSessionGroup[] {
  const groups: ReceiptSessionGroup[] = [];
  for (const entry of entries) {
    const existing = groups.find(
      (group) =>
        group.supplier === entry.supplier &&
        group.reference === entry.reference &&
        group.day === entry.day,
    );
    if (existing) {
      existing.count += 1;
    } else {
      groups.push({
        supplier: entry.supplier,
        reference: entry.reference,
        day: entry.day,
        count: 1,
      });
    }
  }
  return groups;
}

export function receiptSessionSummary(entries: ReceiptSessionEntry[]): string {
  if (entries.length === 0) return "";
  const groups = groupReceiptSessionEntries(entries);
  const lines = entries.length === 1 ? "line" : "lines";
  const parts = groups.map((group) => {
    const supplier = group.supplier || "Unknown supplier";
    const reference = group.reference || "no reference";
    const day = group.day ? ` · ${group.day}` : "";
    return `${supplier} / ${reference}${day}: ${group.count}`;
  });
  return `This session: ${entries.length} receipt ${lines} recorded · ${parts.join(" · ")}`;
}

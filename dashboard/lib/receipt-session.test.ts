import { describe, expect, it } from "vitest";

import {
  addReceiptSessionEntry,
  groupReceiptSessionEntries,
  parseReceiptSessionEntries,
  receiptSessionSummary,
} from "./receipt-session";

const base = {
  id: "txn-1",
  supplier: "MedSupply",
  reference: "GRN-1",
  lineNo: "1",
  day: "2026-12-01",
};

describe("receipt session line counter", () => {
  it("parses stored entries, ignores malformed data and dedupes by id", () => {
    expect(parseReceiptSessionEntries(null)).toEqual([]);
    expect(parseReceiptSessionEntries("not json")).toEqual([]);
    expect(parseReceiptSessionEntries(JSON.stringify({ id: "x" }))).toEqual([]);
    const parsed = parseReceiptSessionEntries(
      JSON.stringify([
        base,
        { ...base, supplier: " Duplicate id " },
        { ...base, id: "txn-2", supplier: " MedSupply " },
        { id: "" },
      ]),
    );
    expect(parsed).toEqual([base, { ...base, id: "txn-2" }]);
  });

  it("adds an entry once and keeps the newest 100", () => {
    const once = addReceiptSessionEntry([], base);
    expect(once).toEqual([base]);
    expect(addReceiptSessionEntry(once, { ...base, reference: "GRN-X" })).toBe(
      once,
    );
    expect(addReceiptSessionEntry(once, { ...base, id: "" })).toBe(once);

    let entries = [] as typeof once;
    for (let i = 0; i < 105; i += 1) {
      entries = addReceiptSessionEntry(entries, {
        ...base,
        id: `txn-${i}`,
      });
    }
    expect(entries).toHaveLength(100);
    expect(entries[0].id).toBe("txn-5");
    expect(entries[99].id).toBe("txn-104");
  });

  it("groups by supplier, reference and day and builds the summary", () => {
    expect(receiptSessionSummary([])).toBe("");
    const entries = [
      base,
      { ...base, id: "txn-2", lineNo: "2" },
      { ...base, id: "txn-3", reference: "GRN-2" },
      { ...base, id: "txn-4", day: "2026-12-02" },
      { ...base, id: "txn-5", supplier: "Other Supply", reference: "" },
    ];
    expect(groupReceiptSessionEntries(entries)).toEqual([
      {
        supplier: "MedSupply",
        reference: "GRN-1",
        day: "2026-12-01",
        count: 2,
      },
      {
        supplier: "MedSupply",
        reference: "GRN-2",
        day: "2026-12-01",
        count: 1,
      },
      {
        supplier: "MedSupply",
        reference: "GRN-1",
        day: "2026-12-02",
        count: 1,
      },
      {
        supplier: "Other Supply",
        reference: "",
        day: "2026-12-01",
        count: 1,
      },
    ]);
    const summary = receiptSessionSummary(entries);
    expect(summary).toContain("This session: 5 receipt lines recorded");
    expect(summary).toContain("MedSupply / GRN-1 · 2026-12-01: 2");
    expect(summary).toContain("Other Supply / no reference · 2026-12-01: 1");
  });

  it("uses singular wording for one receipt line", () => {
    expect(receiptSessionSummary([base])).toBe(
      "This session: 1 receipt line recorded · MedSupply / GRN-1 · 2026-12-01: 1",
    );
  });
});

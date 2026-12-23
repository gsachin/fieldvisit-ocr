import { describe, expect, it } from "vitest";

import {
  FinanceExportWindowError,
  buildFinanceExportQuery,
  financeExportWindowError,
  formatAgeSeconds,
  isIsoDate,
} from "./finance-export";

describe("isIsoDate", () => {
  it("accepts real calendar dates", () => {
    expect(isIsoDate("2026-12-09")).toBe(true);
    expect(isIsoDate("2024-02-29")).toBe(true);
  });

  it("rejects malformed and impossible dates", () => {
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("09-12-2026")).toBe(false);
    expect(isIsoDate("2026-12-09T00:00:00Z")).toBe(false);
    expect(isIsoDate("")).toBe(false);
    expect(isIsoDate(null)).toBe(false);
    expect(isIsoDate(undefined)).toBe(false);
  });
});

describe("financeExportWindowError", () => {
  it("accepts blank and valid windows", () => {
    expect(financeExportWindowError(null, null)).toBeNull();
    expect(financeExportWindowError("", "")).toBeNull();
    expect(financeExportWindowError("2026-12-01", null)).toBeNull();
    expect(financeExportWindowError(null, "2026-12-31")).toBeNull();
    expect(financeExportWindowError("2026-12-01", "2026-12-31")).toBeNull();
    expect(financeExportWindowError("2026-12-31", "2026-12-31")).toBeNull();
  });

  it("rejects invalid, half-invalid and reversed windows", () => {
    expect(financeExportWindowError("2026-02-31", null)).toBe(
      "Enter a valid From date.",
    );
    expect(financeExportWindowError(null, "not-a-date")).toBe(
      "Enter a valid To date.",
    );
    expect(financeExportWindowError("2026-01-01", "2026-02-31")).toBe(
      "Enter a valid To date.",
    );
    expect(financeExportWindowError("2026-02-31", "2026-12-31")).toBe(
      "Enter a valid From date.",
    );
    expect(financeExportWindowError("2026-12-31", "2026-12-01")).toBe(
      "From must be on or before To.",
    );
  });
});

describe("buildFinanceExportQuery", () => {
  it("keeps only allow-listed window and format parameters", () => {
    const query = buildFinanceExportQuery({
      from: "2026-12-01",
      to: "2026-12-31",
      format: "csv",
    });
    const params = new URLSearchParams(query);
    expect(params.get("from")).toBe("2026-12-01");
    expect(params.get("to")).toBe("2026-12-31");
    expect(params.get("format")).toBe("csv");
    expect([...params.keys()].sort()).toEqual(["format", "from", "to"]);
  });

  it("throws on invalid, half-invalid or reversed windows instead of widening", () => {
    expect(() =>
      buildFinanceExportQuery({ from: "2026-13-01", format: "json" }),
    ).toThrow(FinanceExportWindowError);
    expect(() =>
      buildFinanceExportQuery({ to: "../v1/anything", format: "json" }),
    ).toThrow("Enter a valid To date.");
    expect(() =>
      buildFinanceExportQuery({
        from: "2026-01-01",
        to: "2026-02-31",
        format: "csv",
      }),
    ).toThrow("Enter a valid To date.");
    expect(() =>
      buildFinanceExportQuery({
        from: "2026-12-31",
        to: "2026-12-01",
        format: "csv",
      }),
    ).toThrow("From must be on or before To.");
  });

  it("defaults unknown formats to json", () => {
    const query = buildFinanceExportQuery({
      from: "2026-12-01",
      to: "2026-12-31",
      format: "xml",
    });
    expect(new URLSearchParams(query).get("format")).toBe("json");
  });

  it("always carries a format for an empty window", () => {
    expect(buildFinanceExportQuery({}).toString()).toBe("format=json");
  });
});

describe("formatAgeSeconds", () => {
  it("humanises ages", () => {
    expect(formatAgeSeconds(null)).toBe("—");
    expect(formatAgeSeconds(45)).toBe("45s");
    expect(formatAgeSeconds(120)).toBe("2m");
    expect(formatAgeSeconds(3 * 3600)).toBe("3h");
    expect(formatAgeSeconds(50 * 3600)).toBe("2d");
  });
});

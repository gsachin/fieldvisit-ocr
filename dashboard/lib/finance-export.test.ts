import { describe, expect, it } from "vitest";

import {
  buildFinanceExportQuery,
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

  it("drops invalid dates and defaults unknown formats to json", () => {
    const query = buildFinanceExportQuery({
      from: "2026-13-01",
      to: "../v1/anything",
      format: "xml",
    });
    const params = new URLSearchParams(query);
    expect(params.get("from")).toBeNull();
    expect(params.get("to")).toBeNull();
    expect(params.get("format")).toBe("json");
  });

  it("always carries a format", () => {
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

import { describe, expect, it } from "vitest";

import {
  formatGstPercent,
  formatInrFromPaise,
  stockStatusLabel,
} from "./format";

describe("MW-03/MW-04 formatting helpers", () => {
  it("formats paise as Indian currency with two decimals", () => {
    expect(formatInrFromPaise(123456)).toBe("₹1,234.56");
    // DEC-10: Indian grouping, never raw paise to end users.
    expect(formatInrFromPaise(12345678)).toBe("₹1,23,456.78");
    expect(formatInrFromPaise(80000)).toBe("₹800.00");
    expect(formatInrFromPaise(0)).toBe("₹0.00");
    expect(formatInrFromPaise(null)).toBe("—");
    expect(formatInrFromPaise(undefined)).toBe("—");
  });

  it("formats GST basis points as percentages", () => {
    expect(formatGstPercent(1800)).toBe("18%");
    expect(formatGstPercent(1750)).toBe("17.5%");
    expect(formatGstPercent(0)).toBe("0%");
    expect(formatGstPercent(null)).toBe("—");
  });

  it("labels stock statuses in plain language", () => {
    expect(stockStatusLabel("out_of_stock")).toBe("Out of stock");
    expect(stockStatusLabel("below_minimum")).toBe("Below minimum");
    expect(stockStatusLabel("in_stock")).toBe("In stock");
    expect(stockStatusLabel("no_minimum_set")).toBe("No minimum set");
    expect(stockStatusLabel("negative_exception")).toBe(
      "Negative stock — exception",
    );
    expect(stockStatusLabel("unknown")).toBe("—");
  });
});

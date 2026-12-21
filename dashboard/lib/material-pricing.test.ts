import { describe, expect, it } from "vitest";

import {
  basisPointsToPercentInput,
  MAX_MATERIAL_PRICE_PAISE,
  paiseToRupeeInput,
  parseGstPercentToBasisPoints,
  parseRupeesToPaise,
  validateMaterialPricing,
} from "./material-pricing";

describe("MW-04 exact money parsing", () => {
  it("parses rupee input to exact paise without float rounding", () => {
    expect(parseRupeesToPaise("1234.56")).toEqual({
      ok: true,
      value: 123456,
    });
    expect(parseRupeesToPaise("₹1,23,456.78")).toEqual({
      ok: true,
      value: 12345678,
    });
    expect(parseRupeesToPaise("150")).toEqual({ ok: true, value: 15000 });
    expect(parseRupeesToPaise("0.1")).toEqual({ ok: true, value: 10 });
    expect(parseRupeesToPaise("")).toEqual({ ok: true, value: null });
  });

  it("rejects negative, non-numeric and 3-decimal amounts", () => {
    expect(parseRupeesToPaise("-5")).toMatchObject({ ok: false });
    expect(parseRupeesToPaise("abc")).toMatchObject({ ok: false });
    expect(parseRupeesToPaise("1234.567")).toMatchObject({ ok: false });
    expect(parseRupeesToPaise("1.2.3")).toMatchObject({ ok: false });
  });

  it("round-trips paise to editable rupee text", () => {
    expect(paiseToRupeeInput(123456)).toBe("1234.56");
    expect(paiseToRupeeInput(80000)).toBe("800.00");
    expect(paiseToRupeeInput(0)).toBe("0.00");
    expect(paiseToRupeeInput(null)).toBe("");
  });

  it("parses GST percentage to basis points", () => {
    expect(parseGstPercentToBasisPoints("18")).toEqual({
      ok: true,
      value: 1800,
    });
    expect(parseGstPercentToBasisPoints("18.5")).toEqual({
      ok: true,
      value: 1850,
    });
    expect(parseGstPercentToBasisPoints("18.25%")).toEqual({
      ok: true,
      value: 1825,
    });
    expect(parseGstPercentToBasisPoints("100")).toEqual({
      ok: true,
      value: 10000,
    });
    expect(parseGstPercentToBasisPoints("")).toEqual({
      ok: true,
      value: null,
    });
  });

  it("rejects out-of-range and over-precise GST values", () => {
    expect(parseGstPercentToBasisPoints("100.01")).toMatchObject({ ok: false });
    expect(parseGstPercentToBasisPoints("18.001")).toMatchObject({ ok: false });
    expect(parseGstPercentToBasisPoints("-1")).toMatchObject({ ok: false });
    expect(parseGstPercentToBasisPoints("abc")).toMatchObject({ ok: false });
  });

  it("formats basis points for the percentage input", () => {
    expect(basisPointsToPercentInput(1800)).toBe("18");
    expect(basisPointsToPercentInput(1850)).toBe("18.5");
    expect(basisPointsToPercentInput(1825)).toBe("18.25");
    expect(basisPointsToPercentInput(0)).toBe("0");
    expect(basisPointsToPercentInput(null)).toBe("");
  });
});

describe("MW-04 inline chargeable/price validation", () => {
  const base = {
    chargeable: true,
    salePrice: "1234.56",
    costPrice: "800",
    gstPercent: "18",
    hsnSac: "8481",
    includeCost: true,
  };

  it("builds API paise/bp values for a valid chargeable material", () => {
    const result = validateMaterialPricing(base);
    expect(result.errors).toEqual({});
    expect(result.values).toEqual({
      chargeable: true,
      unit_price_minor: 123456,
      cost_price_minor: 80000,
      gst_rate_bp: 1800,
      hsn_sac: "8481",
    });
  });

  it("requires a positive sale price when chargeable is ticked", () => {
    for (const salePrice of ["", "0", "0.00"]) {
      const result = validateMaterialPricing({ ...base, salePrice });
      expect(result.values).toBeNull();
      expect(result.errors.sale_price).toBe(
        "Enter a sale price above ₹0 or untick Chargeable part.",
      );
    }
  });

  it("requires zero/blank sale price when not chargeable", () => {
    const blank = validateMaterialPricing({
      ...base,
      chargeable: false,
      salePrice: "",
      costPrice: "",
      gstPercent: "",
      hsnSac: "",
    });
    expect(blank.errors).toEqual({});
    expect(blank.values).toMatchObject({
      chargeable: false,
      unit_price_minor: 0,
      cost_price_minor: null,
      gst_rate_bp: null,
      hsn_sac: null,
    });

    const priced = validateMaterialPricing({
      ...base,
      chargeable: false,
      salePrice: "150",
    });
    expect(priced.values).toBeNull();
    expect(priced.errors.sale_price).toBe(
      "Sale price must be ₹0 for a non-chargeable part.",
    );
  });

  it("reports invalid amounts, costs and GST inline", () => {
    const bad = validateMaterialPricing({
      chargeable: true,
      salePrice: "1234.567",
      costPrice: "-5",
      gstPercent: "100.01",
      hsnSac: "123456789012345678901",
      includeCost: true,
    });
    expect(bad.values).toBeNull();
    expect(bad.errors.sale_price).toBeTruthy();
    expect(bad.errors.cost_price).toBeTruthy();
    expect(bad.errors.gst_rate_percent).toBeTruthy();
    expect(bad.errors.hsn_sac).toBeTruthy();

    const overMax = validateMaterialPricing({
      ...base,
      salePrice: "1000000.01",
    });
    expect(overMax.errors.sale_price).toBeTruthy();
    expect(MAX_MATERIAL_PRICE_PAISE).toBe(100_000_000);
  });

  it("omits cost when the caller cannot edit cost", () => {
    const result = validateMaterialPricing({
      ...base,
      includeCost: false,
    });
    expect(result.errors).toEqual({});
    expect(result.values).not.toBeNull();
    expect(result.values).not.toHaveProperty("cost_price_minor");
  });
});

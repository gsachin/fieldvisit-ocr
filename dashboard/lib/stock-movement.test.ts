import { describe, expect, it } from "vitest";

import {
  ADJUSTMENT_REASON_PRESETS,
  OPENING_REASON_MAX,
  OPENING_REASON_MIN,
  OPENING_REASON_PRESETS,
  STOCK_REASON_MAX,
  STOCK_REASON_MIN,
  adjustmentDirection,
  isMovementKind,
  movementKindLabel,
  movementQuantitySummary,
  movementTypeLabel,
  parseOpeningQuantity,
  parseStockQuantity,
  projectedStockOnHand,
  signedMovementQuantity,
  signedTransactionQuantity,
  validateAdjustment,
  validateOpeningStock,
} from "./stock-movement";

describe("MW-01.1 opening stock validation", () => {
  const base = {
    materialId: "mat-1",
    locationId: "loc-1",
    quantity: "10",
    condition: "new",
    reason: "Opening stock at go-live",
    partSerial: "",
    costPrice: "",
    materialSerialised: false,
    includeCost: false,
  };

  it("parses positive quantities up to 3 decimals", () => {
    expect(parseOpeningQuantity("10")).toEqual({ ok: true, value: 10 });
    expect(parseOpeningQuantity("2.5")).toEqual({ ok: true, value: 2.5 });
    expect(parseOpeningQuantity("1,000.125")).toEqual({
      ok: true,
      value: 1000.125,
    });
    expect(parseOpeningQuantity("")).toMatchObject({ ok: false });
    expect(parseOpeningQuantity("0")).toMatchObject({ ok: false });
    expect(parseOpeningQuantity("-2")).toMatchObject({ ok: false });
    expect(parseOpeningQuantity("1.2345")).toMatchObject({ ok: false });
    expect(parseOpeningQuantity("abc")).toMatchObject({ ok: false });
    expect(parseOpeningQuantity("1000000.001")).toMatchObject({ ok: false });
  });

  it("builds a valid opening stock payload", () => {
    const result = validateOpeningStock(base);
    expect(result.errors).toEqual({});
    expect(result.values).toEqual({
      material_id: "mat-1",
      location_id: "loc-1",
      quantity: 10,
      condition: "new",
      reason: "Opening stock at go-live",
      part_serial: null,
    });
  });

  it("requires reason 10-500 chars and active selections", () => {
    expect(OPENING_REASON_PRESETS.every((p) => p.length >= OPENING_REASON_MIN)).toBe(
      true,
    );
    expect(validateOpeningStock({ ...base, reason: "short" }).errors.reason).toBe(
      "Reason must be at least 10 characters.",
    );
    expect(
      validateOpeningStock({ ...base, reason: "x".repeat(OPENING_REASON_MAX + 1) })
        .errors.reason,
    ).toBe("Reason must be 500 characters or fewer.");
    expect(
      validateOpeningStock({ ...base, materialId: "", locationId: "" }).errors,
    ).toMatchObject({
      material_id: "Choose an active material.",
      location_id: "Choose an active stock location.",
    });
  });

  it("requires a serial for serialised parts", () => {
    const missing = validateOpeningStock({
      ...base,
      materialSerialised: true,
    });
    expect(missing.values).toBeNull();
    expect(missing.errors.part_serial).toBe("Scan or enter the part serial.");

    const present = validateOpeningStock({
      ...base,
      materialSerialised: true,
      partSerial: " SN-OPEN-1 ",
    });
    expect(present.errors).toEqual({});
    expect(present.values?.part_serial).toBe("SN-OPEN-1");
  });

  it("includes cost snapshot only for cost roles", () => {
    const withoutCost = validateOpeningStock({
      ...base,
      includeCost: false,
      costPrice: "500",
    });
    expect(withoutCost.values).not.toHaveProperty(
      "received_cost_price_minor",
    );

    const withCost = validateOpeningStock({
      ...base,
      includeCost: true,
      costPrice: "500.25",
    });
    expect(withCost.values?.received_cost_price_minor).toBe(50025);

    const blankCost = validateOpeningStock({
      ...base,
      includeCost: true,
      costPrice: "",
    });
    expect(blankCost.values?.received_cost_price_minor).toBeNull();

    const invalidCost = validateOpeningStock({
      ...base,
      includeCost: true,
      costPrice: "-1",
    });
    expect(invalidCost.values).toBeNull();
    expect(invalidCost.errors.received_cost_price_minor).toBeTruthy();
  });
});

describe("MW-01.2 adjustment validation and stock impact helpers", () => {
  const adjustment = {
    materialId: "mat-1",
    locationId: "loc-1",
    direction: "decrease" as const,
    quantity: "2",
    condition: "used",
    reason: "Physical count correction",
    partSerial: "",
  };

  it("validates movement kinds and labels", () => {
    expect(isMovementKind("opening")).toBe(true);
    expect(isMovementKind("adjustment_increase")).toBe(true);
    expect(isMovementKind("adjustment_decrease")).toBe(true);
    expect(isMovementKind("transfer")).toBe(false);
    expect(movementKindLabel("opening")).toBe("Opening stock");
    expect(movementKindLabel("adjustment_increase")).toBe(
      "Adjustment — increase",
    );
    expect(movementKindLabel("adjustment_decrease")).toBe(
      "Adjustment — decrease",
    );
    expect(adjustmentDirection("opening")).toBeNull();
    expect(adjustmentDirection("adjustment_increase")).toBe("increase");
    expect(adjustmentDirection("adjustment_decrease")).toBe("decrease");
  });

  it("builds increase/decrease payloads with required reasons", () => {
    expect(STOCK_REASON_MIN).toBe(10);
    expect(STOCK_REASON_MAX).toBe(500);
    expect(
      ADJUSTMENT_REASON_PRESETS.every((preset) => preset.length >= STOCK_REASON_MIN),
    ).toBe(true);
    expect(parseStockQuantity("10")).toEqual({ ok: true, value: 10 });

    const decrease = validateAdjustment(adjustment);
    expect(decrease.errors).toEqual({});
    expect(decrease.values).toEqual({
      material_id: "mat-1",
      location_id: "loc-1",
      direction: "decrease",
      quantity: 2,
      condition: "used",
      reason: "Physical count correction",
      part_serial: null,
    });

    const increase = validateAdjustment({
      ...adjustment,
      direction: "increase",
      condition: "new",
      quantity: "5",
    });
    expect(increase.values).toMatchObject({
      direction: "increase",
      quantity: 5,
      condition: "new",
    });
  });

  it("rejects invalid adjustment inputs", () => {
    expect(
      validateAdjustment({ ...adjustment, reason: "short" }).errors.reason,
    ).toBe("Reason must be at least 10 characters.");
    expect(
      validateAdjustment({ ...adjustment, reason: "x".repeat(501) }).errors
        .reason,
    ).toBe("Reason must be 500 characters or fewer.");
    expect(
      validateAdjustment({ ...adjustment, reason: "" }).errors.reason,
    ).toBe("Reason must be at least 10 characters.");
    expect(
      validateAdjustment({ ...adjustment, quantity: "0" }).errors.quantity,
    ).toBe("Quantity must be greater than 0.");
    expect(
      validateAdjustment({ ...adjustment, quantity: "-1" }).errors.quantity,
    ).toBe("Quantity must be greater than 0.");
    expect(
      validateAdjustment({ ...adjustment, materialId: "", locationId: "" }).errors,
    ).toMatchObject({
      material_id: "Choose an active material.",
      location_id: "Choose an active stock location.",
    });
    expect(
      validateAdjustment({ ...adjustment, condition: "damaged" }).errors.condition,
    ).toBe("Choose new or used condition.");
    // Adjustments allow a bulk movement without a serial.
    expect(validateAdjustment({ ...adjustment, partSerial: "" }).values).not.toBeNull();
    expect(
      validateAdjustment({ ...adjustment, partSerial: "S".repeat(121) }).errors
        .part_serial,
    ).toBe("Serial must be 120 characters or fewer.");
  });

  it("computes signed quantities and projected on hand", () => {
    expect(signedMovementQuantity("opening", 5)).toBe(5);
    expect(signedMovementQuantity("adjustment_increase", 5)).toBe(5);
    expect(signedMovementQuantity("adjustment_decrease", 5)).toBe(-5);

    expect(signedTransactionQuantity("adjustment", -2)).toBe(-2);
    expect(signedTransactionQuantity("adjustment", 5)).toBe(5);
    expect(signedTransactionQuantity("used", 2)).toBe(-2);
    expect(signedTransactionQuantity("damaged", 2)).toBe(-2);
    expect(signedTransactionQuantity("replaced", 2)).toBe(-2);
    expect(signedTransactionQuantity("returned", 2)).toBe(2);
    expect(signedTransactionQuantity("opening", 2)).toBe(2);
    expect(signedTransactionQuantity("received", 2)).toBe(2);
    expect(signedTransactionQuantity("transfer_out", -2)).toBe(-2);
    expect(signedTransactionQuantity("transfer_in", 2)).toBe(2);

    expect(projectedStockOnHand(10, -2)).toBe(8);
    expect(projectedStockOnHand(10, 5)).toBe(15);
    expect(projectedStockOnHand(3, -5)).toBe(-2);

    expect(movementTypeLabel("adjustment", -2)).toBe("Adjustment decrease");
    expect(movementTypeLabel("adjustment", 2)).toBe("Adjustment increase");
    expect(movementTypeLabel("opening", 2)).toBe("Opening stock");
    expect(movementTypeLabel("received", 2)).toBe("Supplier receipt");
    expect(movementTypeLabel("transfer_out", -2)).toBe("Transfer out");
    expect(movementTypeLabel("transfer_in", 2)).toBe("Transfer in");
    expect(movementTypeLabel("returned", 2)).toBe("Field return");
    expect(movementTypeLabel("used", 2)).toBe("Used");
    expect(movementQuantitySummary("adjustment", -2, "pcs")).toBe(
      "Adjustment decrease 2 pcs",
    );
    expect(movementQuantitySummary("opening", 10, "pcs")).toBe(
      "Opening stock 10 pcs",
    );
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { StockImpactStrip } from "./StockImpactStrip";
import {
  beforeApprovalOnHand,
  minimumLevelLabel,
  proposedProjection,
} from "@/lib/inventory-impact";

const stock = {
  onHand: 8,
  proposed: 0,
  held: 0,
  available: 0,
  unit: "pcs",
  effectiveMinimum: 2,
  minimumSource: "location",
  locationCode: "CENTRAL-STORE",
  locationName: "Central Warehouse",
  negativeException: false,
};

describe("inventory-impact helpers (rows 103/112/115/117)", () => {
  it("projects proposed, before-approval and minimum labels", () => {
    expect(proposedProjection(8, -9)).toBe(-1);
    expect(beforeApprovalOnHand(10, -2)).toBe(12);
    expect(minimumLevelLabel(2, "pcs", "location")).toBe(
      "2 pcs (location override)",
    );
    expect(minimumLevelLabel(null, "pcs", "none")).toBe("No minimum set");
  });
});

describe("StockImpactStrip variants", () => {
  it("shows proposed negative stock with icon/text and aria label, not colour alone", () => {
    const html = renderToStaticMarkup(
      createElement(StockImpactStrip, {
        kind: "proposed",
        stock,
        signedQuantity: -9,
      }),
    );
    expect(html).toContain("On hand");
    expect(html).toContain("8 pcs");
    expect(html).toContain("This movement");
    expect(html).toContain("-9 pcs");
    expect(html).toContain("Projected after approval · Negative");
    expect(html).toContain("-1 pcs");
    expect(html).toContain("impact-cell--negative");
    expect(html).toContain(
      'aria-label="Projected after approval -1 pcs — negative stock"',
    );
    expect(html).toContain("Minimum 2 pcs (location override)");
  });

  it("shows approved before-to-now values and rejected unchanged summary", () => {
    const approved = renderToStaticMarkup(
      createElement(StockImpactStrip, {
        kind: "approved",
        stock: { ...stock, onHand: 10, available: 10 },
        signedQuantity: -2,
      }),
    );
    expect(approved).toContain("Stock updated from this approved movement");
    expect(approved).toContain("12 → 10 pcs");
    expect(approved).toContain("Before approval");
    expect(approved).toContain("Movement applied");
    expect(approved).toContain("Now on hand");
    expect(approved).toContain("Stock changed only after approval");

    const rejected = renderToStaticMarkup(
      createElement(StockImpactStrip, {
        kind: "rejected",
        stock: { ...stock, onHand: 12, available: 12 },
        signedQuantity: -2,
      }),
    );
    expect(rejected).toContain("No stock change — movement rejected");
    expect(rejected).toContain("Not applied");
    expect(rejected).toContain("Rejecting releases the proposed quantity");
  });
});

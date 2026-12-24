import { describe, expect, it } from "vitest";

import {
  parsePurchaseOrderLinesJson,
  parseReleaseLinesJson,
  rupeesToPaise,
} from "./commercial-actions";

describe("G12 commercial workspace payload helpers", () => {
  it("converts rupee inputs to paise only when valid", () => {
    expect(rupeesToPaise("")).toBe(0);
    expect(rupeesToPaise("0")).toBe(0);
    expect(rupeesToPaise("1000.50")).toBe(100050);
    expect(rupeesToPaise("abc")).toBeNull();
    expect(rupeesToPaise("-1")).toBeNull();
    expect(rupeesToPaise("1.234")).toBeNull();
  });

  it("validates purchase-order line JSON", () => {
    const good = parsePurchaseOrderLinesJson(
      JSON.stringify([
        {
          description: "CT filter",
          hsn_sac: "8481",
          quantity: 2,
          rate_paise: 50000,
          discount_paise: 5000,
          gst_rate_bp: 1800,
        },
      ]),
    );
    expect("lines" in good && good.lines[0]).toMatchObject({
      description: "CT filter",
      rate_paise: 50000,
      gst_rate_bp: 1800,
    });
    expect("error" in parsePurchaseOrderLinesJson("not-json")).toBe(true);
    expect("error" in parsePurchaseOrderLinesJson("[]")).toBe(true);
    expect(
      "error" in
        parsePurchaseOrderLinesJson(
          JSON.stringify([{ description: "", quantity: 1 }]),
        ),
    ).toBe(true);
    expect(
      "error" in
        parsePurchaseOrderLinesJson(
          JSON.stringify([{ description: "X", quantity: 0 }]),
        ),
    ).toBe(true);
  });

  it("validates release line JSON", () => {
    const good = parseReleaseLinesJson(
      JSON.stringify([{ line_no: 1, quantity: 1 }]),
    );
    expect("lines" in good && good.lines).toEqual([
      { line_no: 1, quantity: 1 },
    ]);
    expect("error" in parseReleaseLinesJson("[]")).toBe(true);
    expect(
      "error" in
        parseReleaseLinesJson(JSON.stringify([{ line_no: 1, quantity: -1 }])),
    ).toBe(true);
  });
});

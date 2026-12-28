import { describe, expect, it } from "vitest";

import {
  parsePurchaseOrderLinesJson,
  parseQuotationLinesJson,
  parseReleaseLinesJson,
  percentToBasisPoints,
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

  it("validates T14 quotation line JSON and GST percentages", () => {
    const good = parseQuotationLinesJson(
      JSON.stringify([
        {
          kind: "part",
          material_id: "11111111-1111-4111-8111-111111111111",
          description: "CT filter",
          hsn_sac: "8481",
          quantity: 2,
          unit: "pcs",
          rate_paise: 10000,
          discount_paise: 1000,
          gst_rate_bp: 1800,
        },
        {
          kind: "service",
          service_id: "",
          description: "Installation",
          quantity: 1,
          rate_paise: 5000,
          discount_paise: 0,
          gst_rate_bp: 1800,
        },
      ]),
    );
    expect("lines" in good && good.lines).toEqual([
      expect.objectContaining({
        kind: "part",
        material_id: "11111111-1111-4111-8111-111111111111",
        service_id: null,
        quantity: 2,
        rate_paise: 10000,
      }),
      expect.objectContaining({ kind: "service", material_id: null }),
    ]);
    expect("error" in parseQuotationLinesJson("[]")).toBe(true);
    expect(
      "error" in
        parseQuotationLinesJson(
          JSON.stringify([
            { kind: "part", description: "Missing material", quantity: 1, rate_paise: 1 },
          ]),
        ),
    ).toBe(true);
    expect(
      "error" in
        parseQuotationLinesJson(
          JSON.stringify([
            {
              kind: "service",
              material_id: "11111111-1111-4111-8111-111111111111",
              description: "Bad",
              quantity: 1,
              rate_paise: 1,
            },
          ]),
        ),
    ).toBe(true);
    expect(percentToBasisPoints("18")).toBe(1800);
    expect(percentToBasisPoints("12.5")).toBe(1250);
    expect(percentToBasisPoints("120")).toBeNull();
    expect(percentToBasisPoints("abc")).toBeNull();
  });
});

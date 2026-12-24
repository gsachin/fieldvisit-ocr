/**
 * MDA-161: receipts-list UTC date filter helpers.
 */

import { describe, expect, it } from "vitest";

import {
  buildReceiptListViewQuery,
  buildReceiptsHref,
  decodeReceiptTrail,
  mapReceiptDateFieldErrors,
  parseReceiptTrail,
  receiptFilterParams,
  receiptUtcDayStart,
  receiptUtcNextDayStart,
  receiptsPageSummary,
  validateReceiptDates,
} from "./receipts-filters";

const CURSOR_A = Buffer.from(
  "2026-12-20T10:00:00+00:00|11111111-1111-4111-8111-111111111111",
  "utf8",
).toString("base64url");
const CURSOR_B = Buffer.from(
  "2026-12-20T09:00:00+00:00|22222222-2222-4222-8222-222222222222",
  "utf8",
).toString("base64url");
const CURSOR_C = Buffer.from(
  "2026-12-20T08:00:00+00:00|33333333-3333-4333-8333-333333333333",
  "utf8",
).toString("base64url");

describe("validating receipt date filters", () => {
  it("accepts a valid From/To pair and preserves raw values", () => {
    expect(validateReceiptDates("2026-12-20", "2026-12-20")).toEqual({
      from: "2026-12-20",
      to: "2026-12-20",
      rawFrom: "2026-12-20",
      rawTo: "2026-12-20",
      fromError: null,
      toError: null,
      rangeError: null,
    });
    expect(validateReceiptDates(undefined, undefined)).toMatchObject({
      from: "",
      to: "",
      fromError: null,
      toError: null,
      rangeError: null,
    });
  });

  it("reports reversed ranges inline and excludes them from the API values", () => {
    const result = validateReceiptDates("2026-12-25", "2026-12-20");
    expect(result.rangeError).toBe("From must be on or before To.");
    expect(result.rawFrom).toBe("2026-12-25");
    expect(result.rawTo).toBe("2026-12-20");
  });

  it("rejects malformed calendar dates inline", () => {
    const badFrom = validateReceiptDates("2026-02-31", "2026-12-20");
    expect(badFrom.from).toBe("");
    expect(badFrom.fromError).toBe("Enter a valid From date (YYYY-MM-DD).");
    expect(badFrom.rangeError).toBeNull();

    const badTo = validateReceiptDates("2026-12-20", "20-12-2026");
    expect(badTo.to).toBe("");
    expect(badTo.toError).toBe("Enter a valid To date (YYYY-MM-DD).");
    expect(badTo.rangeError).toBeNull();
  });
});

describe("UTC day bounds for receipt filters", () => {
  it("maps a calendar date to inclusive start and exclusive next-day start", () => {
    expect(receiptUtcDayStart("2026-12-20")).toBe("2026-12-20T00:00:00Z");
    expect(receiptUtcNextDayStart("2026-12-20")).toBe("2026-12-21T00:00:00Z");
    expect(receiptUtcNextDayStart("2026-12-31")).toBe("2027-01-01T00:00:00Z");
    expect(receiptUtcNextDayStart("2028-02-28")).toBe("2028-02-29T00:00:00Z");
    expect(receiptUtcDayStart("bad")).toBeNull();
    expect(receiptUtcNextDayStart("")).toBeNull();
  });

  it("builds a half-open list query without the legacy 23:59:59 date_to", () => {
    const query = buildReceiptListViewQuery({
      supplier: "MedSupply",
      materialId: "mat-1",
      from: "2026-12-20",
      to: "2026-12-20",
    });
    const params = new URLSearchParams(query);
    expect(params.get("limit")).toBe("50");
    expect(params.get("supplier")).toBe("MedSupply");
    expect(params.get("material_id")).toBe("mat-1");
    expect(params.get("date_from")).toBe("2026-12-20T00:00:00Z");
    expect(params.get("date_to_exclusive")).toBe("2026-12-21T00:00:00Z");
    expect(params.get("date_to")).toBeNull();

    const bare = new URLSearchParams(buildReceiptListViewQuery({}));
    expect(bare.get("limit")).toBe("50");
    expect(bare.has("date_from")).toBe(false);
    expect(bare.has("date_to_exclusive")).toBe(false);
  });
});

describe("mapping backend date 422 fields", () => {
  it("maps date_from/date_to/date_to_exclusive fields to inline slots", () => {
    expect(
      mapReceiptDateFieldErrors([
        { field: "date_from", message: "Value error, date_from must be first." },
      ]),
    ).toEqual({ from: "date_from must be first.", to: null });
    expect(
      mapReceiptDateFieldErrors([
        { field: "date_to_exclusive", message: "Send one end bound." },
      ]),
    ).toEqual({ from: null, to: "Send one end bound." });
    expect(
      mapReceiptDateFieldErrors([
        { field: "supplier", message: "Too long." },
      ]),
    ).toEqual({ from: null, to: null });
    expect(mapReceiptDateFieldErrors(undefined)).toEqual({
      from: null,
      to: null,
    });
  });
});

describe("MDA-186 receipt reference/location filters and cursor trail", () => {
  it("sends q, location_id and validated cursor in the list query", () => {
    const params = new URLSearchParams(
      buildReceiptListViewQuery({
        supplier: "MedSupply",
        materialId: "mat-1",
        locationId: "loc-a",
        reference: "GRN-9",
        from: "2026-12-20",
        to: "2026-12-20",
        cursor: CURSOR_A,
      }),
    );
    expect(params.get("q")).toBe("GRN-9");
    expect(params.get("location_id")).toBe("loc-a");
    expect(params.get("cursor")).toBe(CURSOR_A);
    const invalidCursor = new URLSearchParams(
      buildReceiptListViewQuery({ cursor: "not-a-cursor" }),
    );
    expect(invalidCursor.has("cursor")).toBe(false);
  });

  it("encodes, decodes and caps the cursor trail; accepts legacy cursor", () => {
    const href = buildReceiptsHref(
      {
        supplier: "MedSupply",
        materialId: "",
        reference: "GRN-9",
        locationId: "loc-a",
        from: "2026-12-20",
        to: "2026-12-21",
      },
      [CURSOR_A, CURSOR_B],
    );
    expect(href.startsWith("/inventory/receipts?")).toBe(true);
    const url = new URL(href, "http://x");
    expect(url.searchParams.get("filter_supplier")).toBe("MedSupply");
    expect(url.searchParams.get("filter_q")).toBe("GRN-9");
    expect(url.searchParams.get("filter_location_id")).toBe("loc-a");
    expect(url.searchParams.get("filter_from")).toBe("2026-12-20");
    expect(url.searchParams.get("filter_to")).toBe("2026-12-21");
    const trail = decodeReceiptTrail(url.searchParams.get("trail"));
    expect(trail).toEqual([CURSOR_A, CURSOR_B]);

    // First page drops the trail entirely.
    expect(buildReceiptsHref({
      supplier: "",
      materialId: "",
      reference: "",
      locationId: "",
      from: "",
      to: "",
    })).toBe("/inventory/receipts");

    // Invalid trail entries are dropped; legacy ?cursor= becomes a trail.
    expect(
      parseReceiptTrail({ trail: "not-encoded", cursor: CURSOR_A }),
    ).toEqual([CURSOR_A]);
    expect(parseReceiptTrail({ cursor: "invalid" })).toEqual([]);
    expect(
      decodeReceiptTrail(
        Buffer.from(
          JSON.stringify(["bad", CURSOR_C]),
          "utf8",
        ).toString("base64url"),
      ),
    ).toEqual([CURSOR_C]);

    // Only allow-listed filter_* parameters are emitted.
    const filterParams = receiptFilterParams({
      supplier: "S",
      materialId: "",
      reference: "R",
      locationId: "",
      from: "",
      to: "",
    });
    expect(Array.from(filterParams.keys())).toEqual([
      "filter_supplier",
      "filter_q",
    ]);
  });

  it("summarises pages with totals, fallbacks and empty pages", () => {
    expect(receiptsPageSummary(1, 50, 120)).toBe(
      "Page 1 of 3 · showing 1–50 of 120 receipts",
    );
    expect(receiptsPageSummary(3, 20, 120)).toBe(
      "Page 3 of 3 · showing 101–120 of 120 receipts",
    );
    expect(receiptsPageSummary(2, 5, 55)).toBe(
      "Page 2 of 2 · showing 51–55 of 55 receipts",
    );
    expect(receiptsPageSummary(1, 5, undefined)).toBe(
      "Page 1 · showing 1–5 receipts",
    );
    expect(receiptsPageSummary(1, 0, 0)).toBe("0 receipts");
    expect(receiptsPageSummary(2, 0, 55)).toBe(
      "Page 2 · no receipts on this page",
    );
  });
});

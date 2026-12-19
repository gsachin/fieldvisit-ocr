import { describe, expect, it } from "vitest";

import {
  LEDGER_TRANSACTION_TYPES,
  buildLedgerHref,
  isLedgerCursor,
  parseLedgerFilters,
} from "./inventory-ledger";

const LOCATION_ID = "2b1f5a3c-9a44-4d3e-8f21-1c0f0b7d9a11";
const CENTRE_ID = "8f4c2d10-5b6a-4c7e-9d01-3e2a4b6c8d90";

function params(query: string): URLSearchParams {
  return new URLSearchParams(query);
}

describe("parseLedgerFilters", () => {
  it("asks for the first page and no filters by default", () => {
    const ledger = parseLedgerFilters();
    expect(ledger.active).toBe(false);
    expect(ledger.error).toBeNull();
    expect(ledger.filters).toEqual({
      type: "",
      location: "",
      centre: "",
      from: "",
      to: "",
    });
    expect(ledger.query).toBe("limit=50");
  });

  it("maps allow-listed filters to the inventory API parameters", () => {
    const ledger = parseLedgerFilters({
      type: "used",
      location: LOCATION_ID,
      centre: CENTRE_ID,
      from: "2026-12-01",
      to: "2026-12-13",
    });
    const query = params(ledger.query);
    expect(ledger.active).toBe(true);
    expect(ledger.error).toBeNull();
    expect(query.get("transaction_type")).toBe("used");
    expect(query.get("location_id")).toBe(LOCATION_ID);
    expect(query.get("centre_id")).toBe(CENTRE_ID);
    expect(query.get("date_from")).toBe("2026-12-01T00:00:00Z");
    expect(query.get("date_to")).toBe("2026-12-13T23:59:59Z");
    expect(query.get("limit")).toBe("50");
  });

  it("drops unknown types, malformed ids and impossible dates", () => {
    const ledger = parseLedgerFilters({
      type: "consumed",
      location: "not-a-uuid",
      centre: "123",
      from: "2026-02-30",
      to: "13-12-2026",
    });
    expect(ledger.active).toBe(false);
    expect(ledger.error).toBeNull();
    expect(ledger.filters.type).toBe("");
    expect(ledger.query).toBe("limit=50");
  });

  it("rejects an inverted range before the API can answer 422", () => {
    const ledger = parseLedgerFilters({
      type: "damaged",
      from: "2026-12-13",
      to: "2026-12-01",
    });
    expect(ledger.error).toBe(
      "The date range is invalid: From must be on or before To.",
    );
    const query = params(ledger.query);
    expect(query.get("date_from")).toBeNull();
    expect(query.get("date_to")).toBeNull();
    expect(query.get("transaction_type")).toBe("damaged");
  });

  it("keeps every allow-listed movement type", () => {
    for (const type of LEDGER_TRANSACTION_TYPES) {
      const ledger = parseLedgerFilters({ type });
      expect(params(ledger.query).get("transaction_type")).toBe(type);
    }
  });
});

describe("isLedgerCursor", () => {
  it("accepts a cursor the inventory API could have returned", () => {
    const cursor = Buffer.from(
      `2026-12-13T10:00:00|${LOCATION_ID}`,
    ).toString("base64url");
    expect(isLedgerCursor(cursor)).toBe(true);
  });

  it("rejects empty, oversized and malformed cursors", () => {
    expect(isLedgerCursor(null)).toBe(false);
    expect(isLedgerCursor("")).toBe(false);
    expect(isLedgerCursor("x".repeat(201))).toBe(false);
    expect(isLedgerCursor("not a cursor!")).toBe(false);
    expect(isLedgerCursor(Buffer.from("no-separator").toString("base64url"))).toBe(
      false,
    );
    expect(
      isLedgerCursor(
        Buffer.from("2026-12-13T10:00:00|not-a-uuid").toString("base64url"),
      ),
    ).toBe(false);
  });
});

describe("buildLedgerHref", () => {
  it("keeps the filters when paging to older movements", () => {
    const ledger = parseLedgerFilters({
      type: "used",
      location: LOCATION_ID,
      from: "2026-12-01",
    });
    const cursor = Buffer.from(
      `2026-12-13T10:00:00|${LOCATION_ID}`,
    ).toString("base64url");

    const href = buildLedgerHref(ledger.filters, cursor);
    expect(href.startsWith("/inventory?")).toBe(true);
    const query = params(href.slice("/inventory?".length));
    expect(query.get("transaction_type")).toBe("used");
    expect(query.get("location_id")).toBe(LOCATION_ID);
    expect(query.get("date_from")).toBe("2026-12-01T00:00:00Z");
    expect(query.get("cursor")).toBe(cursor);
  });

  it("ignores a cursor that did not come from the API", () => {
    const ledger = parseLedgerFilters({ centre: CENTRE_ID });
    const href = buildLedgerHref(ledger.filters, "../../etc/passwd");
    expect(params(href.slice("/inventory?".length)).get("cursor")).toBeNull();
  });
});

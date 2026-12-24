import { describe, expect, it } from "vitest";

import {
  EMPTY_TRANSFER_LIST_FILTERS,
  buildTransferListHref,
  buildTransferListQuery,
  hasTransferListFilters,
  isTransferCursor,
  locationFilterOptions,
  materialFilterOptions,
  parseTransferListParams,
  transferListLoadError,
} from "./transfers-list";

const SOURCE_ID = "22222222-2222-4222-8222-222222222222";
const DESTINATION_ID = "33333333-3333-4333-8333-333333333333";
const MATERIAL_ID = "44444444-4444-4444-8444-444444444444";
const ROW_ID = "11111111-1111-4111-8111-111111111111";

function cursorFor(raw: string): string {
  return Buffer.from(raw, "utf8").toString("base64url");
}

describe("G04 transfer list URL state", () => {
  it("parses valid filters and preserves values in query and pager hrefs", () => {
    const cursor = cursorFor(`2026-12-01T09:00:00+00:00|${ROW_ID}`);
    const { filters, issues } = parseTransferListParams({
      status: "dispatched",
      source_location_id: SOURCE_ID,
      destination_location_id: DESTINATION_ID,
      material_id: MATERIAL_ID,
      cursor,
    });
    expect(issues).toEqual([]);
    expect(filters).toEqual({
      status: "dispatched",
      sourceLocationId: SOURCE_ID,
      destinationLocationId: DESTINATION_ID,
      materialId: MATERIAL_ID,
      cursor,
    });
    expect(hasTransferListFilters(filters)).toBe(true);
    const query = new URLSearchParams(buildTransferListQuery(filters));
    expect(query.get("limit")).toBe("50");
    expect(query.get("status")).toBe("dispatched");
    expect(query.get("source_location_id")).toBe(SOURCE_ID);
    expect(query.get("destination_location_id")).toBe(DESTINATION_ID);
    expect(query.get("material_id")).toBe(MATERIAL_ID);
    expect(query.get("cursor")).toBe(cursor);

    const href = buildTransferListHref({
      ...filters,
      cursor: "next-cursor",
    });
    expect(href).toBe(
      `/inventory/transfers?status=dispatched&source_location_id=${SOURCE_ID}&destination_location_id=${DESTINATION_ID}&material_id=${MATERIAL_ID}&cursor=next-cursor`,
    );
    expect(buildTransferListHref(EMPTY_TRANSFER_LIST_FILTERS)).toBe(
      "/inventory/transfers",
    );
    expect(hasTransferListFilters(EMPTY_TRANSFER_LIST_FILTERS)).toBe(false);
  });

  it("rejects unknown status, malformed UUID filters and bad cursors with messages", () => {
    const { filters, issues } = parseTransferListParams({
      status: "bogus",
      source_location_id: "not-a-uuid",
      destination_location_id: "also-bad",
      material_id: "bad-material",
      cursor: "not-a-valid-cursor",
    });
    expect(filters).toEqual(EMPTY_TRANSFER_LIST_FILTERS);
    expect(issues.map((issue) => issue.field)).toEqual([
      "status",
      "source_location_id",
      "destination_location_id",
      "material_id",
      "cursor",
    ]);
    expect(issues[0].message).toContain("Unknown status");
    expect(issues[1].message).toContain("Source location filter is invalid");
    expect(issues[2].message).toContain(
      "Destination location filter is invalid",
    );
    expect(issues[3].message).toContain("Material filter is invalid");
    expect(issues[4].message).toContain("Page link is invalid");
  });

  it("validates backend-shaped transfer cursors only", () => {
    expect(
      isTransferCursor(cursorFor(`2026-12-01T09:00:00Z|${ROW_ID}`)),
    ).toBe(true);
    expect(isTransferCursor("plain")).toBe(false);
    expect(isTransferCursor(cursorFor("plain text"))).toBe(false);
    expect(isTransferCursor(cursorFor(`not-a-date|${ROW_ID}`))).toBe(false);
    expect(
      isTransferCursor(cursorFor("2026-12-01T09:00:00Z|not-a-uuid")),
    ).toBe(false);
    expect(isTransferCursor(`A${"A".repeat(500)}`)).toBe(false);
    expect(isTransferCursor("")).toBe(false);
  });

  it("labels location/material options, inactive suffixes and URL fallbacks", () => {
    const locations = locationFilterOptions(
      [
        {
          id: SOURCE_ID,
          code: "STORE-A",
          name: "Store A",
          kind: "stores",
          active: true,
          user_id: null,
          warehouse_location_id: null,
        },
        {
          id: DESTINATION_ID,
          code: "VAN-1",
          name: "Van 1",
          kind: "van",
          active: false,
          user_id: null,
          warehouse_location_id: SOURCE_ID,
        },
      ],
      MATERIAL_ID,
    );
    expect(locations).toEqual([
      {
        value: MATERIAL_ID,
        label: "Selected location not loaded (44444444…)",
      },
      { value: SOURCE_ID, label: "STORE-A · Store A" },
      { value: DESTINATION_ID, label: "VAN-1 · Van 1 (inactive)" },
    ]);
    const materials = materialFilterOptions(
      [
        {
          id: MATERIAL_ID,
          code: "FIL-01",
          name: "CT Filter",
          description: null,
          unit: "pcs",
          active: true,
          default_stock_location: null,
          default_location_id: null,
          category: null,
          chargeable: false,
          unit_price_minor: null,
          cost_price_minor: null,
          stock_value_minor: null,
          hsn_sac: null,
          gst_rate_bp: null,
          price_visible: false,
          cost_visible: false,
          part_number: null,
          barcode: null,
          minimum_level: null,
          serialised: false,
          has_image: false,
        },
      ],
      DESTINATION_ID,
    );
    expect(materials).toEqual([
      {
        value: DESTINATION_ID,
        label: "Selected material not loaded (33333333…)",
      },
      { value: MATERIAL_ID, label: "FIL-01 · CT Filter" },
    ]);
  });

  it("maps API errors to trusted list-load messages", () => {
    expect(transferListLoadError({ code: "VALIDATION_FAILED" })).toBe(
      "Check the selected filters or page link and try again.",
    );
    expect(transferListLoadError({ code: "FORBIDDEN" })).toBe(
      "Your role cannot view stock transfers.",
    );
    expect(transferListLoadError({ code: "SESSION_INVALID" })).toContain(
      "session has expired",
    );
    expect(transferListLoadError(new Error("RAW"))).toBe(
      "Stock transfers could not load. Check your connection and try again.",
    );
    expect(transferListLoadError(null)).toContain("could not load");
  });
});

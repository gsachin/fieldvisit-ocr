import { describe, expect, it } from "vitest";

import type { StockLocation } from "../domain/types";
import {
  EMPTY_LOCATION_LIST_FILTERS,
  blockedLocationActionHref,
  blockedLocationActionLabel,
  blockedLocationMessage,
  blockedLocationTitle,
  buildLocationsListHref,
  filterLocations,
  hasLocationListFilters,
  parseBlockedLocation,
  parseLocationListFilters,
} from "./locations-list";

const STORE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const VAN_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const ENGINEER_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

const LOCATIONS: StockLocation[] = [
  {
    id: STORE_ID,
    code: "STORE-1",
    name: "Central Store",
    kind: "stores",
    active: true,
    user_id: null,
    warehouse_location_id: null,
    user_name: null,
    warehouse_location_code: null,
    warehouse_location_name: null,
  },
  {
    id: VAN_ID,
    code: "VAN-1",
    name: "North Van",
    kind: "van",
    active: true,
    user_id: null,
    warehouse_location_id: STORE_ID,
    user_name: null,
    warehouse_location_code: "STORE-1",
    warehouse_location_name: "Central Store",
  },
  {
    id: ENGINEER_ID,
    code: "ENG-OLD",
    name: "Old Engineer Kit",
    kind: "engineer",
    active: false,
    user_id: USER_ID,
    warehouse_location_id: null,
    user_name: "Field User",
    warehouse_location_code: null,
    warehouse_location_name: null,
  },
];

describe("location list filters", () => {
  it("parses and bounds search text and allow-lists status", () => {
    expect(parseLocationListFilters({ q: "  north van  ", status: "active" })).toEqual({
      q: "north van",
      status: "active",
    });
    expect(parseLocationListFilters({ q: "x".repeat(150), status: "bogus" })).toEqual({
      q: "x".repeat(100),
      status: "all",
    });
    expect(parseLocationListFilters({})).toEqual(EMPTY_LOCATION_LIST_FILTERS);
    expect(hasLocationListFilters({ q: "", status: "all" })).toBe(false);
    expect(hasLocationListFilters({ q: "van", status: "all" })).toBe(true);
    expect(hasLocationListFilters({ q: "", status: "inactive" })).toBe(true);
  });

  it("filters by active/inactive status", () => {
    expect(
      filterLocations(LOCATIONS, { q: "", status: "active" }).map((l) => l.code),
    ).toEqual(["STORE-1", "VAN-1"]);
    expect(
      filterLocations(LOCATIONS, { q: "", status: "inactive" }).map((l) => l.code),
    ).toEqual(["ENG-OLD"]);
    expect(filterLocations(LOCATIONS, { q: "", status: "all" })).toHaveLength(3);
  });

  it("searches code, name, kind and linked display names case-insensitively", () => {
    expect(
      filterLocations(LOCATIONS, { q: "ENG-OLD", status: "all" }).map((l) => l.code),
    ).toEqual(["ENG-OLD"]);
    expect(
      filterLocations(LOCATIONS, { q: "central store", status: "all" }).map(
        (l) => l.code,
      ),
    ).toEqual(["STORE-1", "VAN-1"]);
    expect(
      filterLocations(LOCATIONS, { q: "field user", status: "all" }).map(
        (l) => l.code,
      ),
    ).toEqual(["ENG-OLD"]);
    expect(
      filterLocations(LOCATIONS, { q: "van north", status: "all" }).map(
        (l) => l.code,
      ),
    ).toEqual(["VAN-1"]);
  });

  it("builds URLs preserving search, status and availability view", () => {
    expect(buildLocationsListHref(EMPTY_LOCATION_LIST_FILTERS)).toBe(
      "/inventory/locations",
    );
    expect(
      buildLocationsListHref({ q: "north", status: "active" }, {}, { view: "used_collected" }),
    ).toBe("/inventory/locations?q=north&status=active&view=used_collected");
    expect(
      buildLocationsListHref(
        { q: "north", status: "active" },
        { status: "inactive" },
        { view: "new_for_replacement" },
      ),
    ).toBe("/inventory/locations?q=north&status=inactive&view=new_for_replacement");
    expect(
      buildLocationsListHref({ q: "north", status: "active" }, { status: "all" }),
    ).toBe("/inventory/locations?q=north");
  });
});

describe("blocked location deactivation helpers", () => {
  it("parses known blocked codes, UUID location and allow-listed actions", () => {
    expect(
      parseBlockedLocation({
        blocked: "LOCATION_HAS_STOCK",
        blocked_location: VAN_ID,
        action: ["view_location_stock", "transfer_stock", "bogus"],
      }),
    ).toEqual({
      code: "LOCATION_HAS_STOCK",
      locationId: VAN_ID,
      actions: ["view_location_stock", "transfer_stock"],
    });
    expect(
      parseBlockedLocation({
        blocked: "LOCATION_HAS_TRANSIT",
        blocked_location: "not-a-uuid",
        action: "view_transfers",
      }),
    ).toEqual({
      code: "LOCATION_HAS_TRANSIT",
      locationId: null,
      actions: ["view_transfers"],
    });
    expect(parseBlockedLocation({ blocked: "OTHER" })).toBeNull();
  });

  it("explains blocks with location names and resolution links", () => {
    const van = { code: "VAN-1", name: "North Van" };
    expect(blockedLocationTitle("LOCATION_HAS_STOCK")).toBe(
      "Deactivation blocked: stock on hand",
    );
    expect(blockedLocationMessage("LOCATION_HAS_STOCK", van)).toContain(
      "VAN-1 · North Van still holds stock or pending movements.",
    );
    expect(blockedLocationTitle("LOCATION_HAS_TRANSIT")).toBe(
      "Deactivation blocked: in-transit transfer",
    );
    expect(blockedLocationMessage("LOCATION_HAS_TRANSIT", null)).toContain(
      "This location has stock in transit on a dispatched transfer.",
    );
    expect(blockedLocationActionLabel("view_location_stock")).toBe(
      "View stock at this location",
    );
    expect(blockedLocationActionLabel("transfer_stock")).toBe(
      "Start a stock transfer",
    );
    expect(blockedLocationActionLabel("view_transfers")).toBe(
      "View in-transit transfers",
    );
    expect(blockedLocationActionHref("view_location_stock", VAN_ID)).toBe(
      `/inventory?stock_location=${VAN_ID}#stock-on-hand`,
    );
    expect(blockedLocationActionHref("view_location_stock", null)).toBeNull();
    expect(blockedLocationActionHref("transfer_stock", VAN_ID)).toBe(
      "/inventory/transfers/new",
    );
    expect(blockedLocationActionHref("view_transfers", VAN_ID)).toBe(
      "/inventory/transfers?status=dispatched",
    );
  });
});

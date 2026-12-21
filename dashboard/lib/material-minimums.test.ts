import { describe, expect, it } from "vitest";

import type { MaterialLocationMinimum, StockLocation } from "@/domain/types";
import {
  LOCATION_MINIMUM_FIELD_PREFIX,
  diffLocationMinimums,
  locationMinimumFieldName,
  locationMinimumTargets,
  overrideMap,
  parseLocationMinimumEntries,
} from "./material-minimums";

const LOC_A = "2b1f5a3c-9a44-4d3e-8f21-1c0f0b7d9a11";
const LOC_B = "3c2f5a3c-9a44-4d3e-8f21-1c0f0b7d9a12";
const LOC_OLD = "4d2f5a3c-9a44-4d3e-8f21-1c0f0b7d9a13";

function location(overrides: Partial<StockLocation> = {}): StockLocation {
  return {
    id: LOC_A,
    code: "STORE",
    name: "Central store",
    kind: "stores",
    active: true,
    user_id: null,
    warehouse_location_id: null,
    ...overrides,
  };
}

function override(
  overrides: Partial<MaterialLocationMinimum> = {},
): MaterialLocationMinimum {
  return {
    location_id: LOC_A,
    location_code: "STORE",
    location_name: "Central store",
    location_kind: "stores",
    location_active: true,
    minimum_level: 2,
    ...overrides,
  };
}

describe("MW-08 material per-location minimum form helpers", () => {
  it("builds and parses per-location input fields", () => {
    expect(locationMinimumFieldName(LOC_A)).toBe(
      `${LOCATION_MINIMUM_FIELD_PREFIX}${LOC_A}`,
    );
    const parsed = parseLocationMinimumEntries([
      ["name", "Filter"],
      [locationMinimumFieldName(LOC_A), " 2.5 "],
      [locationMinimumFieldName(LOC_B), ""],
      ["location_min_not-a-uuid", "9"],
    ]);
    expect(parsed).toEqual({
      values: [
        { locationId: LOC_A, minimumLevel: 2.5 },
        { locationId: LOC_B, minimumLevel: null },
      ],
      error: null,
    });
  });

  it("rejects negative, non-finite, oversized and duplicate entries", () => {
    for (const bad of ["-1", "abc", "Infinity", "1000001"]) {
      const parsed = parseLocationMinimumEntries([
        [locationMinimumFieldName(LOC_A), bad],
      ]);
      expect(parsed.values).toEqual([]);
      expect(parsed.error).toContain("zero or a positive number");
    }
    expect(
      parseLocationMinimumEntries([
        [locationMinimumFieldName(LOC_A), "2"],
        [locationMinimumFieldName(LOC_A), "3"],
      ]).error,
    ).toBe("Each location can have only one minimum threshold.");
    expect(parseLocationMinimumEntries([]).values).toEqual([]);
  });

  it("diffs only changed thresholds and clears blank existing overrides", () => {
    expect(
      diffLocationMinimums(
        [
          { locationId: LOC_A, minimumLevel: 2 },
          { locationId: LOC_B, minimumLevel: null },
        ],
        { [LOC_A]: 2, [LOC_B]: null },
      ),
    ).toEqual([]);
    expect(
      diffLocationMinimums(
        [
          { locationId: LOC_A, minimumLevel: 3 },
          { locationId: LOC_B, minimumLevel: null },
        ],
        { [LOC_A]: 2, [LOC_B]: 4 },
      ),
    ).toEqual([
      { locationId: LOC_A, minimumLevel: 3 },
      { locationId: LOC_B, minimumLevel: null },
    ]);
    expect(
      diffLocationMinimums(
        [
          { locationId: LOC_A, minimumLevel: 2 },
          { locationId: LOC_B, minimumLevel: null },
        ],
        {},
      ),
    ).toEqual([{ locationId: LOC_A, minimumLevel: 2 }]);
  });

  it("lists active locations plus retained inactive overrides and maps overrides", () => {
    const store = location();
    const van = location({ id: LOC_B, code: "VAN-A", kind: "van" });
    const oldStore = location({ id: LOC_OLD, code: "OLD", active: false });
    const overrides = [
      override({ location_id: LOC_B, location_code: "VAN-A", minimum_level: 4 }),
      override({
        location_id: LOC_OLD,
        location_code: "OLD",
        location_active: false,
        minimum_level: 7,
      }),
    ];
    const targets = locationMinimumTargets([van, oldStore, store], overrides);
    expect(targets).toEqual([
      {
        location: expect.objectContaining({ code: "OLD" }),
        override: 7,
        inactiveOverride: true,
      },
      {
        location: expect.objectContaining({ id: LOC_A, code: "STORE" }),
        override: null,
        inactiveOverride: false,
      },
      {
        location: expect.objectContaining({ id: LOC_B, code: "VAN-A" }),
        override: 4,
        inactiveOverride: false,
      },
    ]);
    expect(overrideMap(overrides)).toEqual({ [LOC_B]: 4, [LOC_OLD]: 7 });
  });
});

/**
 * MDA-143: materials list cursor and direct-lookup URL helpers.
 * MDA-146: category/active-status page filters and filter-preserving links.
 */

import { describe, expect, it } from "vitest";

import {
  MATERIALS_PAGE_LIMIT,
  buildMaterialsHref,
  buildMaterialsListQuery,
  hasMaterialListFilters,
  isMaterialCursor,
  isMaterialId,
  materialCategoryOptions,
  materialMatchesListFilters,
  parseMaterialsListParams,
} from "./materials-list";

function pairCursor(name: string, code: string): string {
  return Buffer.from(JSON.stringify([name, code]), "utf8").toString(
    "base64url",
  );
}

const MATERIAL_ID = "11111111-1111-4111-8111-111111111205";

describe("materials list paging helpers", () => {
  it("accepts only backend-shaped pair cursors", () => {
    const valid = pairCursor("Pump seal", "MDA143-200");
    expect(isMaterialCursor(valid)).toBe(true);
    expect(isMaterialCursor("not-a-cursor")).toBe(false);
    expect(isMaterialCursor("")).toBe(false);
    expect(isMaterialCursor(null)).toBe(false);
    expect(
      isMaterialCursor(Buffer.from("plain text", "utf8").toString("base64url")),
    ).toBe(false);
    expect(
      isMaterialCursor(
        Buffer.from(JSON.stringify(["only-one"]), "utf8").toString("base64url"),
      ),
    ).toBe(false);
    expect(
      isMaterialCursor(
        Buffer.from(JSON.stringify([1, 2]), "utf8").toString("base64url"),
      ),
    ).toBe(false);
    expect(isMaterialCursor("a".repeat(501))).toBe(false);
  });

  it("parses search, stock, category, status and cursor, dropping invalid values", () => {
    const cursor = pairCursor("Pump seal", "MDA143-200");
    expect(
      parseMaterialsListParams({
        q: "  pump  ",
        stock: "below",
        category: "  Filters  ",
        status: "active",
        cursor,
      }),
    ).toEqual({
      q: "pump",
      stock: "below",
      category: "Filters",
      status: "active",
      cursor,
    });
    expect(
      parseMaterialsListParams({
        q: "pump",
        stock: "bogus",
        category: "x".repeat(100),
        status: "bogus",
        cursor: "bad",
      }),
    ).toEqual({
      q: "pump",
      stock: "",
      category: "x".repeat(80),
      status: "",
      cursor: "",
    });
    expect(parseMaterialsListParams({}).q).toHaveLength(0);
    expect(parseMaterialsListParams({ q: "x".repeat(300) }).q).toHaveLength(200);
  });

  it("builds the list query with limit 200, inactive rows, search and cursor", () => {
    const cursor = pairCursor("Pump seal", "MDA143-200");
    expect(
      buildMaterialsListQuery({
        q: "pump",
        stock: "",
        category: "",
        status: "",
        cursor,
      }),
    ).toBe(
      `limit=${MATERIALS_PAGE_LIMIT}&include_inactive=true&q=pump&cursor=${encodeURIComponent(cursor)}`,
    );
    expect(
      buildMaterialsListQuery({
        q: "",
        stock: "",
        category: "",
        status: "",
        cursor: "",
      }),
    ).toBe(`limit=${MATERIALS_PAGE_LIMIT}&include_inactive=true`);
    expect(
      buildMaterialsListQuery({
        q: "",
        stock: "",
        category: "",
        status: "",
        cursor: "invalid",
      }),
    ).toBe(`limit=${MATERIALS_PAGE_LIMIT}&include_inactive=true`);
  });

  it("builds hrefs that preserve search and stock filter while paging", () => {
    const cursor = pairCursor("Pump seal", "MDA143-200");
    expect(
      buildMaterialsHref({ q: "pump", stock: "out", cursor }),
    ).toBe(
      `/inventory/materials?q=pump&stock=out&cursor=${encodeURIComponent(cursor)}`,
    );
    expect(buildMaterialsHref({ q: "pump", stock: "" })).toBe(
      "/inventory/materials?q=pump",
    );
    expect(buildMaterialsHref({})).toBe("/inventory/materials");
    expect(
      buildMaterialsHref({ q: "pump", cursor: "not-valid" }),
    ).toBe("/inventory/materials?q=pump");
  });

  it("preserves category and status filters across paging and filter links", () => {
    const cursor = pairCursor("Pump seal", "MDA143-200");
    expect(
      buildMaterialsHref({
        q: "pump",
        stock: "out",
        category: "Filters",
        status: "active",
        cursor,
      }),
    ).toBe(
      `/inventory/materials?q=pump&stock=out&category=Filters&status=active&cursor=${encodeURIComponent(cursor)}`,
    );
    expect(
      buildMaterialsHref({ category: "  Tubes  ", status: "bogus" }),
    ).toBe("/inventory/materials?category=Tubes");
    expect(buildMaterialsHref({ category: "F".repeat(100) })).toBe(
      `/inventory/materials?category=${"F".repeat(80)}`,
    );
  });

  it("matches category and active status and builds category options", () => {
    expect(
      materialMatchesListFilters(
        { category: "Filters", active: true },
        { category: "filters", status: "active" },
      ),
    ).toBe(true);
    expect(
      materialMatchesListFilters(
        { category: "Filters", active: true },
        { category: "Probes" },
      ),
    ).toBe(false);
    expect(
      materialMatchesListFilters(
        { category: "Probes", active: false },
        { status: "inactive" },
      ),
    ).toBe(true);
    expect(
      materialMatchesListFilters(
        { category: "Probes", active: false },
        { status: "active" },
      ),
    ).toBe(false);
    expect(
      materialMatchesListFilters(
        { category: null, active: true },
        { category: "Filters" },
      ),
    ).toBe(false);
    expect(
      hasMaterialListFilters({ stock: "", category: "", status: "" }),
    ).toBe(false);
    expect(
      hasMaterialListFilters({ stock: "", category: "Filters", status: "" }),
    ).toBe(true);
    expect(
      materialCategoryOptions(
        [
          { category: "Probes" },
          { category: "Filters" },
          { category: " filters " },
          { category: null },
          { category: "Accessories" },
        ],
        "Tubes",
      ),
    ).toEqual(["Accessories", "Filters", "Probes", "Tubes"]);
    expect(materialCategoryOptions([{ category: "Filters" }], "filters")).toEqual(
      ["Filters"],
    );
  });

  it("validates material UUIDs before direct by-ID reads", () => {
    expect(isMaterialId(MATERIAL_ID)).toBe(true);
    expect(isMaterialId(MATERIAL_ID.toUpperCase())).toBe(true);
    expect(isMaterialId("not-a-uuid")).toBe(false);
    expect(isMaterialId("MDA143-205")).toBe(false);
    expect(isMaterialId(undefined)).toBe(false);
  });
});

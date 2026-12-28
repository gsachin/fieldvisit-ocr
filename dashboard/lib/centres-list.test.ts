import { describe, expect, it } from "vitest";

import {
  centreCountSummary,
  centresListHref,
  parseCentrePage,
  parseCentreSort,
  parseCentreStatus,
} from "./centres-list";

describe("RM-054 centre directory counts and sort helpers", () => {
  it("parses only supported sorts and positive page numbers", () => {
    expect(parseCentreSort("name_asc")).toBe("name_asc");
    expect(parseCentreSort("district_desc")).toBe("district_desc");
    expect(parseCentreSort("phones_asc")).toBe("phones_asc");
    expect(parseCentreSort("version_desc")).toBe("version_desc");
    expect(parseCentreSort("approved_asc")).toBe("approved_asc");
    expect(parseCentreSort("updated_asc")).toBe("updated_asc");
    expect(parseCentreSort("bogus")).toBe("newest");
    expect(parseCentreSort(undefined)).toBe("newest");
    expect(parseCentrePage("3")).toBe(3);
    expect(parseCentrePage("0")).toBe(1);
    expect(parseCentrePage("-2")).toBe(1);
    expect(parseCentrePage("abc")).toBe(1);
  });

  it("builds bookmarkable links preserving search/sort and page/cursor", () => {
    expect(
      centresListHref({
        q: "Anita",
        sort: "name_asc",
        cursor: "cursor-next",
        page: 2,
      }),
    ).toBe(
      "/centres?q=Anita&sort=name_asc&cursor=cursor-next&page=2",
    );
    expect(
      centresListHref({
        district: "Pune",
        status: "all",
        sort: "phones_asc",
        cursor: "cursor-next",
        page: 3,
      }),
    ).toBe(
      "/centres?district=Pune&status=all&sort=phones_asc&cursor=cursor-next&page=3",
    );
    expect(centresListHref({ q: "Anita", sort: "newest" })).toBe(
      "/centres?q=Anita",
    );
    expect(centresListHref({ sort: "newest", page: 1 })).toBe("/centres");
  });

  it("labels first, middle and search pages with the filtered total", () => {
    expect(
      centreCountSummary({
        error: null,
        itemsLength: 100,
        totalCount: 250,
        page: 1,
        query: "",
      }),
    ).toEqual({ count: "1–100", label: "of 250 active centres" });

    expect(
      centreCountSummary({
        error: null,
        itemsLength: 50,
        totalCount: 250,
        page: 3,
        query: "",
      }),
    ).toEqual({ count: "201–250", label: "of 250 active centres" });

    expect(
      centreCountSummary({
        error: null,
        itemsLength: 1,
        totalCount: 1,
        page: 1,
        query: "Anita",
      }),
    ).toEqual({ count: "1–1", label: "of 1 matching centre" });

    expect(
      centreCountSummary({
        error: null,
        itemsLength: 0,
        totalCount: 0,
        page: 1,
        query: "Nope",
      }),
    ).toEqual({ count: "0", label: "matching centres" });
  });

  it("never reports 0 active when the load fails or total is absent", () => {
    expect(
      centreCountSummary({
        error: "Centre API unavailable",
        itemsLength: 0,
        totalCount: null,
        page: 1,
        query: "",
      }),
    ).toEqual({ count: "—", label: "count unavailable" });

    expect(
      centreCountSummary({
        error: null,
        itemsLength: 2,
        totalCount: null,
        page: 1,
        query: "",
      }),
    ).toEqual({ count: "2", label: "shown on this page" });
  });

  it("preserves district, pin and status filters in links and count labels", () => {
    expect(
      centresListHref({
        q: "Anita",
        district: "Pune",
        pin: "411001",
        status: "inactive",
        sort: "updated",
        cursor: "cursor-1",
        page: 2,
      }),
    ).toBe(
      "/centres?q=Anita&district=Pune&pin=411001&status=inactive&sort=updated&cursor=cursor-1&page=2",
    );
    expect(parseCentreStatus("inactive")).toBe("inactive");
    expect(parseCentreStatus("all")).toBe("all");
    expect(parseCentreStatus("bogus")).toBe("active");
    expect(
      centreCountSummary({
        error: null,
        itemsLength: 2,
        totalCount: 2,
        page: 1,
        query: "",
        status: "inactive",
      }),
    ).toEqual({ count: "1–2", label: "of 2 inactive centres" });
    expect(
      centreCountSummary({
        error: null,
        itemsLength: 1,
        totalCount: 1,
        page: 1,
        query: "",
        district: "Pune",
        status: "active",
      }),
    ).toEqual({ count: "1–1", label: "of 1 matching centre" });
  });
});

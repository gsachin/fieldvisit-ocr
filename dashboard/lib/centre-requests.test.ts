import { describe, expect, it } from "vitest";

import {
  centreRequestSummary,
  centreRequestsApiPath,
  centreRequestsHref,
  parseCentreRequestCursor,
  parseCentreRequestStatus,
} from "./centre-requests";

describe("IU-116 centre request tracking helpers", () => {
  it("accepts only supported status filters and non-empty cursors", () => {
    expect(parseCentreRequestStatus("pending")).toBe("pending");
    expect(parseCentreRequestStatus("bogus")).toBeNull();
    expect(parseCentreRequestStatus(undefined)).toBeNull();
    expect(parseCentreRequestCursor(" cursor-2 ")).toBe("cursor-2");
    expect(parseCentreRequestCursor("   ")).toBeNull();
  });

  it("keeps the default API path stable and adds filter/cursor when set", () => {
    expect(centreRequestsApiPath("centre-1")).toBe(
      "/v1/change-requests?centre_id=centre-1&limit=20",
    );
    expect(
      centreRequestsApiPath("centre-1", {
        status: "pending",
        cursor: "cursor-2",
      }),
    ).toBe(
      "/v1/change-requests?centre_id=centre-1&limit=20&status=pending&cursor=cursor-2",
    );
  });

  it("builds bookmarkable centre request filter and pager links", () => {
    expect(centreRequestsHref("centre-1")).toBe("/centres/centre-1");
    expect(
      centreRequestsHref("centre-1", {
        status: "approved",
        cursor: "cursor-2",
      }),
    ).toBe(
      "/centres/centre-1?request_status=approved&requests_cursor=cursor-2",
    );
  });

  it("summarises scoped status counts and treats missing counts as unavailable", () => {
    expect(
      centreRequestSummary({
        pending: 1,
        approved: 2,
        returned: 1,
        rejected: 0,
      }),
    ).toEqual({
      total: 4,
      entries: [
        { status: "pending", label: "Pending", count: 1 },
        { status: "approved", label: "Approved", count: 2 },
        { status: "returned", label: "Returned", count: 1 },
        { status: "rejected", label: "Rejected", count: 0 },
      ],
    });
    expect(centreRequestSummary({})).toBeNull();
    expect(centreRequestSummary(undefined)).toBeNull();
    expect(centreRequestSummary({ unknown: 3 })).toBeNull();
  });
});

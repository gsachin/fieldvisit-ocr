import { describe, expect, it } from "vitest";

import {
  changeRequestFieldChips,
  decisionOutcomeLabel,
  defaultQueueOrder,
  parseQueueFilters,
  parseQueueKind,
  parseQueueOrder,
  parseQueueRequestId,
  parseQueueStatus,
  queueActiveFilterChips,
  queueAgeCue,
  queueAgeHours,
  queueDecisionRedirect,
  queueFilterHref,
  queueMetaLabel,
  queueRequestHref,
  queueReturnTo,
  maskRequesterPhone,
  returnedLoopLabel,
  validateQueueReturnTo,
} from "./queue";

describe("G09 queue helpers", () => {
  it("parses status filters and builds canonical list URLs", () => {
    expect(parseQueueStatus("approved")).toBe("approved");
    expect(parseQueueStatus("bogus")).toBe("pending");
    expect(parseQueueStatus(null)).toBe("pending");
    expect(queueReturnTo({ status: "pending" })).toBe("/queue?status=pending");
    expect(
      queueReturnTo({ status: "returned", cursor: "abc/def" }),
    ).toBe("/queue?status=returned&cursor=abc%2Fdef");
  });

  it("validates returnTo to same-app queue list paths only", () => {
    expect(
      validateQueueReturnTo("/queue?status=approved&cursor=next-1"),
    ).toBe("/queue?status=approved&cursor=next-1");
    expect(validateQueueReturnTo("https://evil.example/queue")).toBe(
      "/queue?status=pending",
    );
    expect(validateQueueReturnTo("//evil.example/queue")).toBe(
      "/queue?status=pending",
    );
    expect(validateQueueReturnTo("/queue/abc")).toBe(
      "/queue?status=pending",
    );
    expect(validateQueueReturnTo("/centres")).toBe("/queue?status=pending");
    expect(
      validateQueueReturnTo("/queue?status=bogus&extra=1", "approved"),
    ).toBe("/queue?status=pending");
    expect(validateQueueReturnTo(null, "rejected")).toBe(
      "/queue?status=rejected",
    );
  });

  it("threads returnTo into request links and decision redirects", () => {
    const returnTo = "/queue?status=returned&cursor=c1";
    expect(queueRequestHref("req-1", returnTo)).toBe(
      `/queue/req-1?returnTo=${encodeURIComponent(returnTo)}`,
    );
    const requestId = "11111111-2222-3333-4444-555555555555";
    const redirect = queueDecisionRedirect({
      returnTo,
      decision: "approve",
      requestId,
    });
    expect(redirect.startsWith("/queue?")).toBe(true);
    expect(redirect.endsWith("#queue-result")).toBe(true);
    const params = new URLSearchParams(redirect.split("?")[1].split("#")[0]);
    expect(params.get("status")).toBe("returned");
    expect(params.get("cursor")).toBe("c1");
    expect(params.get("decided")).toBe("approve");
    expect(params.get("request")).toBe(requestId);
    // Untrusted returnTo is ignored; invalid decision/request are dropped.
    const bad = queueDecisionRedirect({
      returnTo: "//evil.example/x",
      decision: "bogus",
      requestId: "not-a-uuid",
    });
    expect(bad).toBe("/queue?status=pending#queue-result");
  });

  it("uses readable header-meta labels for every queue status", () => {
    expect(queueMetaLabel("pending")).toBe("pending approvals");
    expect(queueMetaLabel("approved")).toBe("approved requests");
    expect(queueMetaLabel("returned")).toBe("returned for correction");
    expect(queueMetaLabel("rejected")).toBe("rejected requests");
  });

  it("labels all decision outcomes and validates ids", () => {
    expect(decisionOutcomeLabel("approve")).toBe("approved");
    expect(decisionOutcomeLabel("return")).toBe("returned for correction");
    expect(decisionOutcomeLabel("reject")).toBe("rejected");
    expect(decisionOutcomeLabel("link_duplicate")).toBe(
      "linked to the existing centre",
    );
    expect(decisionOutcomeLabel("reject_duplicate")).toBe(
      "rejected as a duplicate",
    );
    expect(decisionOutcomeLabel("other")).toBe("decided");
    expect(
      parseQueueRequestId("11111111-2222-3333-4444-555555555555"),
    ).toBe("11111111-2222-3333-4444-555555555555");
    expect(parseQueueRequestId("<script>")).toBeNull();
  });

  it("parses queue filters, defaults pending to oldest and rejects invalid values", () => {
    const pending = parseQueueFilters({});
    expect(pending.error).toBeNull();
    expect(pending.filters).toMatchObject({
      status: "pending",
      order: "oldest",
      kind: "",
      cursor: null,
    });
    expect(pending.query).toBe("status=pending&order=oldest&limit=50");

    const approved = parseQueueFilters({
      status: "approved",
      kind: "update",
      q: "  Shree  ",
      requester_phone: "+919876543210",
      centre_id: "11111111-2222-3333-4444-555555555555",
      order: "oldest",
      cursor: "cur-1",
    });
    expect(approved.error).toBeNull();
    expect(approved.filters).toMatchObject({
      status: "approved",
      order: "oldest",
      kind: "update",
      q: "Shree",
      requester_phone: "+919876543210",
      centre_id: "11111111-2222-3333-4444-555555555555",
      cursor: "cur-1",
    });
    expect(approved.query).toBe(
      "status=approved&order=oldest&kind=update&q=Shree&requester_phone=%2B919876543210&centre_id=11111111-2222-3333-4444-555555555555&cursor=cur-1&limit=50",
    );

    expect(parseQueueFilters({ kind: "bogus" }).error).toContain("request type");
    expect(parseQueueFilters({ q: "x".repeat(101) }).error).toContain("100");
    expect(parseQueueFilters({ centre_id: "not-a-uuid" }).error).toContain(
      "UUID",
    );
    expect(parseQueueFilters({ order: "random" }).error).toContain("oldest");
    const longPhone = parseQueueFilters({ requester_phone: "1".repeat(25) });
    expect(longPhone.error).toContain("too long");
    expect(longPhone.query).not.toContain("requester_phone");
    expect(defaultQueueOrder("pending")).toBe("oldest");
    expect(defaultQueueOrder("returned")).toBe("newest");
    expect(parseQueueKind("create")).toBe("create");
    expect(parseQueueKind(null)).toBe("");
    expect(parseQueueOrder("newest")).toBe("newest");
    expect(parseQueueOrder("bad")).toBe("");
  });

  it("builds active filter chips and preserves sort/filter state in hrefs", () => {
    const { filters } = parseQueueFilters({
      status: "approved",
      kind: "update",
      q: "Shree",
      requester_phone: "+919876543210",
      centre_id: "11111111-2222-3333-4444-555555555555",
      order: "oldest",
      cursor: "cur-1",
    });
    const chips = queueActiveFilterChips(filters);
    expect(chips.map((chip) => chip.label)).toEqual([
      "Type: Update",
      "Search: Shree",
      "Requester: +919876543210",
      "Centre: 11111111",
      "Order: Oldest first",
    ]);
    expect(chips[0].href).not.toContain("kind=");
    expect(chips[0].href).not.toContain("cursor=");
    expect(chips[0].href).toContain("order=oldest");
    expect(chips[3].href).toContain(
      "requester_phone=%2B919876543210",
    );
    expect(chips[4].href).toContain("order=newest");
    expect(
      queueFilterHref(filters, { q: "Diagnostics" }),
    ).toContain("q=Diagnostics");
    expect(
      changeRequestFieldChips({
        kind: "update",
        proposed_values: {
          changes: { centre_name: "Renamed", gstin: "GSTIN-MASKED-27" },
          address: { pin: "400001", line1: "Plot 1" },
        },
      }),
    ).toEqual(["Centre name", "GSTIN", "PIN", "Address line 1"]);
    expect(
      changeRequestFieldChips({ kind: "create", proposed_values: {} }),
    ).toEqual([]);
  });

  it("computes queue ageing cues and returned-loop labels", () => {
    const now = Date.parse("2026-12-24T10:00:00Z");
    expect(
      queueAgeHours(
        { created_at: "2026-12-22T09:00:00Z" },
        now,
      ),
    ).toBe(49);
    expect(queueAgeHours({ age_hours: 12.4, created_at: "" })).toBe(12.4);
    expect(queueAgeHours({ created_at: "not-a-date" })).toBe(0);
    expect(
      queueAgeCue(
        { status: "pending", created_at: "2026-12-22T09:00:00Z" },
        now,
      ),
    ).toBe(">48h old");
    expect(
      queueAgeCue(
        { status: "pending", created_at: "2026-12-23T09:00:00Z" },
        now,
      ),
    ).toBeNull();
    expect(
      queueAgeCue(
        { status: "approved", created_at: "2026-12-01T09:00:00Z" },
        now,
      ),
    ).toBeNull();
    expect(
      returnedLoopLabel({
        status: "returned",
        superseded_by_request_id: "next-1",
      }),
    ).toBe("New proposal received");
    expect(returnedLoopLabel({ status: "returned" })).toBe(
      "Awaiting corrected resubmission",
    );
    expect(
      returnedLoopLabel({
        status: "pending",
        supersedes_request_id: "prev-1",
      }),
    ).toBe("Resubmission of returned request");
    expect(returnedLoopLabel({ status: "pending" })).toBeNull();
  });

  it("validates returnTo filters and order while dropping unknown params", () => {
    expect(
      validateQueueReturnTo(
        "/queue?status=approved&kind=update&q=Shree&requester_phone=%2B919876543210&centre_id=11111111-2222-3333-4444-555555555555&order=oldest&cursor=c1&extra=drop",
      ),
    ).toBe(
      "/queue?status=approved&kind=update&q=Shree&requester_phone=%2B919876543210&centre_id=11111111-2222-3333-4444-555555555555&order=oldest&cursor=c1",
    );
    expect(
      validateQueueReturnTo(
        "/queue?status=pending&kind=bogus&centre_id=bad&order=weird",
      ),
    ).toBe("/queue?status=pending");
  });

  it("masks requester phones for notification/decision notices", () => {
    expect(maskRequesterPhone("+919876543210")).toBe("+91 ******3210");
    expect(maskRequesterPhone("98765" + "43210")).toBe("******3210");
    expect(maskRequesterPhone("123")).toBe("••••");
    expect(maskRequesterPhone(null)).toBeNull();
  });
});

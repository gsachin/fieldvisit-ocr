import { describe, expect, it } from "vitest";

import {
  decisionOutcomeLabel,
  parseQueueRequestId,
  parseQueueStatus,
  queueDecisionRedirect,
  queueRequestHref,
  queueReturnTo,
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
});

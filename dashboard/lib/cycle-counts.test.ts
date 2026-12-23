import { describe, expect, it } from "vitest";

import {
  buildCountsHref,
  countCanCancel,
  countCanRecount,
  countCanSubmit,
  countErrorMapping,
  countLineMatchesSearch,
  countLinePendingLabel,
  countProgressLabel,
  countScopeLabel,
  countStatusLabel,
  countHasUnsavedLines,
  countVisibleVarianceCount,
  conditionLabel,
  formatCountQuantity,
  formatCountVariance,
  lineHasUnsavedChanges,
  lineServerValue,
  lineStatusLabel,
  parseCountListFilters,
  parseCountedInput,
  validateCancelReason,
} from "./cycle-counts";

describe("MW-20 cycle count helpers", () => {
  it("maps status, condition and line labels", () => {
    expect(countStatusLabel("in_progress")).toBe("Counting");
    expect(countStatusLabel("submitted")).toBe("Awaiting approval");
    expect(countStatusLabel("closed_with_rejections")).toBe(
      "Closed with rejections",
    );
    expect(countStatusLabel("bogus")).toBe("bogus");
    expect(conditionLabel("new")).toBe("New");
    expect(conditionLabel("used")).toBe("Used / collected");
    expect(lineStatusLabel("not_counted")).toBe("Not counted");
    expect(lineStatusLabel("match")).toBe("Match");
    expect(lineStatusLabel("variance")).toBe("Variance");
    expect(countLinePendingLabel({ counted: false })).toBe("Count line");
    expect(countLinePendingLabel({ counted: true })).toBe("Edit count");
  });

  it("formats quantities, variances, progress and scope labels", () => {
    expect(formatCountQuantity(null)).toBe("—");
    expect(formatCountQuantity(5)).toBe("5");
    expect(formatCountQuantity(5.5)).toBe("5.5");
    expect(formatCountQuantity(5.125)).toBe("5.125");
    expect(formatCountVariance(2)).toBe("+2");
    expect(formatCountVariance(-1)).toBe("-1");
    expect(formatCountVariance(0)).toBe("0");
    expect(
      countProgressLabel({ line_count: 4, counted_line_count: 2 }),
    ).toBe("2/4 lines counted");
    expect(
      countScopeLabel({ type: "all", category: null, material_ids: [] }),
    ).toContain("All active materials");
    expect(
      countScopeLabel({
        type: "category",
        category: "Filters",
        material_ids: [],
      }),
    ).toBe("Category: Filters");
    expect(
      countScopeLabel(
        { type: "materials", category: null, material_ids: ["m1", "m2"] },
        { m1: "Filter A", m2: "Filter B" },
      ),
    ).toBe("Materials: Filter A, Filter B");
    expect(
      countScopeLabel({ type: "materials", category: null, material_ids: ["m1", "m2", "m3", "m4"] }),
    ).toBe("4 selected materials");
  });

  it("determines lifecycle actions and blind variance visibility", () => {
    expect(countCanSubmit({ status: "in_progress", counted_line_count: 1 })).toBe(true);
    expect(countCanSubmit({ status: "in_progress", counted_line_count: 0 })).toBe(false);
    expect(countCanSubmit({ status: "closed", counted_line_count: 1 })).toBe(false);
    expect(countCanCancel({ status: "draft" })).toBe(true);
    expect(countCanCancel({ status: "in_progress" })).toBe(true);
    expect(countCanCancel({ status: "submitted" })).toBe(false);
    expect(countCanRecount({ status: "closed" })).toBe(true);
    expect(countCanRecount({ status: "closed_with_rejections" })).toBe(true);
    expect(countCanRecount({ status: "in_progress" })).toBe(false);
    const lines = [
      {
        counted: true,
        expected_quantity: 5,
        counted_quantity: 4,
      },
      {
        counted: true,
        expected_quantity: 5,
        counted_quantity: 5,
      },
    ];
    expect(
      countVisibleVarianceCount({
        lines: lines as never,
        blind_count: true,
        status: "in_progress",
      }),
    ).toBe(0);
    expect(
      countVisibleVarianceCount({
        lines: lines as never,
        blind_count: false,
        status: "in_progress",
      }),
    ).toBe(1);
    expect(
      countVisibleVarianceCount({
        lines: lines as never,
        blind_count: true,
        status: "submitted",
      }),
    ).toBe(1);
  });

  it("validates counted inputs, cancellation reasons and search matching", () => {
    expect(parseCountedInput("")).toEqual({ ok: true, value: null, error: null });
    expect(parseCountedInput(" 0 ")).toEqual({ ok: true, value: 0, error: null });
    expect(parseCountedInput("12.5")).toEqual({ ok: true, value: 12.5, error: null });
    expect(parseCountedInput("-1").ok).toBe(false);
    expect(parseCountedInput("abc").ok).toBe(false);
    expect(parseCountedInput("1000001").ok).toBe(false);
    expect(validateCancelReason("")).toContain("Add a reason");
    expect(validateCancelReason("   ")).toContain("Add a reason");
    expect(validateCancelReason("x".repeat(501))).toContain("500");
    expect(validateCancelReason("No longer needed")).toBeNull();
    const line = {
      material_code: "FIL-01",
      material_name: "CT Filter",
      material_barcode: "890123",
      material_part_number: "P-100",
    };
    expect(countLineMatchesSearch(line, "")).toBe(true);
    expect(countLineMatchesSearch(line, "fil-01")).toBe(true);
    expect(countLineMatchesSearch(line, "890123")).toBe(true);
    expect(countLineMatchesSearch(line, "p-100")).toBe(true);
    expect(countLineMatchesSearch(line, "missing")).toBe(false);
  });

  it("maps backend count errors to honest messages", () => {
    const stale = countErrorMapping({
      code: "COUNT_STOCK_CHANGED",
      message: "raw",
      fields: [{ field: "stale_lines", message: "MW20-A (new): changed" }],
    });
    expect(stale.stale).toBe(true);
    expect(stale.message).toContain("Refresh the affected lines");
    expect(stale.details).toEqual(["MW20-A (new): changed"]);
    expect(
      countErrorMapping({ code: "NO_COUNTED_LINES", message: "raw" }).message,
    ).toContain("Count at least one line");
    expect(
      countErrorMapping({ code: "SELF_APPROVAL_FORBIDDEN", message: "raw" }).message,
    ).toContain("different inventory approver");
    expect(
      countErrorMapping({ code: "COUNT_NOT_CANCELLABLE", message: "raw" }).message,
    ).toContain("Only draft or in-progress");
    expect(
      countErrorMapping({
        code: "VALIDATION_FAILED",
        message: "raw",
        fields: [{ field: "reason", message: "Add a reason." }],
      }).message,
    ).toBe("Add a reason.");
    expect(
      countErrorMapping({ code: "ACTOR_REQUIRED", message: "raw" }).message,
    ).toContain("Sign in again");
    expect(countErrorMapping({ code: "OTHER", message: "Backend detail" }).message).toBe(
      "Backend detail",
    );
  });

  it("parses and builds count list filters and hrefs", () => {
    const parsed = parseCountListFilters({
      status: "in_progress",
      location_id: "loc-1",
    });
    expect(parsed.error).toBeNull();
    expect(parsed.filters).toEqual({
      status: "in_progress",
      location_id: "loc-1",
      cursor: "",
    });
    expect(parsed.query).toContain("status=in_progress");
    expect(parsed.query).toContain("location_id=loc-1");
    expect(parsed.query).toContain("limit=50");
    const badStatus = parseCountListFilters({ status: "bogus" });
    expect(badStatus.error).toContain("valid count status");
    const badCursor = parseCountListFilters({ cursor: "bad" });
    expect(badCursor.error).toContain("cursor is not valid");
    expect(buildCountsHref({})).toBe("/inventory/cycle-counts");
    expect(buildCountsHref({ status: "closed", locationId: "loc-1" })).toBe(
      "/inventory/cycle-counts?status=closed&location_id=loc-1",
    );
  });
});

describe("count line save state helpers (MDA-211/MDA-220/MDA-234)", () => {
  const uncounted = { counted_quantity: null } as never;
  const counted = { counted_quantity: 5 } as never;

  it("derives the canonical server text for a line", () => {
    expect(lineServerValue(uncounted)).toBe("");
    expect(lineServerValue(counted)).toBe("5");
    expect(lineServerValue({ counted_quantity: 5.5 } as never)).toBe("5.5");
  });

  it("treats typed differences and pending/failed states as unsaved", () => {
    expect(lineHasUnsavedChanges(uncounted, "")).toBe(false);
    expect(lineHasUnsavedChanges(uncounted, undefined)).toBe(false);
    expect(lineHasUnsavedChanges(uncounted, "5")).toBe(true);
    expect(lineHasUnsavedChanges(counted, "5")).toBe(false);
    expect(lineHasUnsavedChanges(counted, " 5 ")).toBe(false);
    expect(lineHasUnsavedChanges(counted, "05")).toBe(true);
    expect(lineHasUnsavedChanges(uncounted, "")).toBe(false);
    expect(
      lineHasUnsavedChanges(uncounted, "", { status: "queued" }),
    ).toBe(true);
    expect(
      lineHasUnsavedChanges(uncounted, "", { status: "saving" }),
    ).toBe(true);
    expect(
      lineHasUnsavedChanges(uncounted, "", { status: "failed" }),
    ).toBe(true);
    expect(
      lineHasUnsavedChanges(uncounted, "", { status: "invalid" }),
    ).toBe(true);
    expect(
      lineHasUnsavedChanges(uncounted, "", { status: "saved", savedAt: "10:00" }),
    ).toBe(false);
  });

  it("detects any unsaved line in a session", () => {
    const session = {
      lines: [
        { id: "a", counted_quantity: 5 },
        { id: "b", counted_quantity: null },
      ],
    } as never;
    expect(
      countHasUnsavedLines(session, { a: "5", b: "" }, {}),
    ).toBe(false);
    expect(
      countHasUnsavedLines(session, { a: "6", b: "" }, {}),
    ).toBe(true);
    expect(
      countHasUnsavedLines(session, { a: "5", b: "" }, {
        b: { status: "queued" },
      }),
    ).toBe(true);
    expect(
      countHasUnsavedLines(session, { a: "5", b: "" }, {
        a: { status: "failed", message: "Network down" },
      }),
    ).toBe(true);
  });
});

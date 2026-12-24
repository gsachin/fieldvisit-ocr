import { describe, expect, it } from "vitest";

import {
  buildCountsHref,
  canDisableBlindCount,
  clearedCountedLines,
  conditionBadgeClass,
  countCanAdminClose,
  countCanCancel,
  countCanRecount,
  countCanSubmit,
  countErrorMapping,
  countLineMatchesSearch,
  countLinePendingLabel,
  countListMatchLabel,
  countListVarianceLabel,
  countMovementLabel,
  countListHasFilters,
  countProgressLabel,
  countRevealsExpected,
  countScopeLabel,
  countStatusLabel,
  countHasUnsavedLines,
  countVisibleVarianceCount,
  conditionLabel,
  formatCountQuantity,
  formatCountVariance,
  isQuantityKeyAllowed,
  isWedgeScanBurst,
  lineHasUnsavedChanges,
  linePillLabel,
  lineServerValue,
  lineStatusLabel,
  parseCountListFilters,
  parseCountRefreshPreview,
  parseCountedInput,
  refreshConfirmLabel,
  validateAdminCloseReason,
  validateCancelReason,
  WEDGE_SCAN_MAX_KEY_GAP_MS,
  WEDGE_SCAN_MIN_CHARS,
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
    expect(parseCountedInput("1.234")).toEqual({ ok: true, value: 1.234, error: null });
    expect(parseCountedInput("1,000")).toEqual({ ok: true, value: 1000, error: null });
    expect(parseCountedInput("-1").ok).toBe(false);
    expect(parseCountedInput("abc").ok).toBe(false);
    expect(parseCountedInput("1e3").ok).toBe(false);
    expect(parseCountedInput("0x10").ok).toBe(false);
    expect(parseCountedInput(".5").ok).toBe(false);
    expect(parseCountedInput("1.23456").ok).toBe(false);
    expect(parseCountedInput("1.23456").error).toContain("at most 3 decimal places");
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
    const locationId = "11111111-1111-1111-1111-111111111111";
    const parsed = parseCountListFilters({
      status: "in_progress",
      location_id: locationId,
      q: "CNT-2026",
      date_from: "2026-12-01",
      date_to: "2026-12-31",
    });
    expect(parsed.error).toBeNull();
    expect(parsed.filters).toEqual({
      status: "in_progress",
      location_id: locationId,
      q: "CNT-2026",
      date_from: "2026-12-01",
      date_to: "2026-12-31",
      cursor: "",
    });
    expect(parsed.query).toContain("status=in_progress");
    expect(parsed.query).toContain(`location_id=${locationId}`);
    expect(parsed.query).toContain("q=CNT-2026");
    expect(parsed.query).toContain("date_from=2026-12-01T00%3A00%3A00.000Z");
    expect(parsed.query).toContain("date_to=2026-12-31T23%3A59%3A59.999Z");
    expect(parsed.query).toContain("limit=50");
    const badStatus = parseCountListFilters({ status: "bogus" });
    expect(badStatus.error).toContain("valid count status");
    const badCursor = parseCountListFilters({ cursor: "bad" });
    expect(badCursor.error).toContain("cursor is not valid");
    const badLocation = parseCountListFilters({ location_id: "not-a-uuid" });
    expect(badLocation.error).toContain("valid location ID");
    expect(badLocation.filters.location_id).toBe("");
    expect(parseCountListFilters({ date_from: "2026-02-30" }).error).toContain(
      "From date must be a valid date",
    );
    expect(parseCountListFilters({ date_to: "12/31/2026" }).error).toContain(
      "To date must be a valid date",
    );
    expect(
      parseCountListFilters({
        date_from: "2026-12-31",
        date_to: "2026-12-01",
      }).error,
    ).toContain("on or before");
    expect(parseCountListFilters({ q: "x".repeat(101) }).error).toContain(
      "100 characters or fewer",
    );
    expect(buildCountsHref({})).toBe("/inventory/cycle-counts");
    expect(buildCountsHref({ status: "closed", locationId })).toBe(
      `/inventory/cycle-counts?status=closed&location_id=${locationId}`,
    );
    expect(
      buildCountsHref({
        q: "CNT-1",
        dateFrom: "2026-12-01",
        dateTo: "2026-12-31",
      }),
    ).toBe(
      "/inventory/cycle-counts?q=CNT-1&date_from=2026-12-01&date_to=2026-12-31",
    );
    expect(
      countListHasFilters({
        status: "",
        location_id: "",
        q: "",
        date_from: "",
        date_to: "",
      }),
    ).toBe(false);
    expect(
      countListHasFilters({
        status: "",
        location_id: "",
        q: "CNT",
        date_from: "",
        date_to: "",
      }),
    ).toBe(true);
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

describe("G06 scanner, condition and blind-list helpers", () => {
  it("hides match counts until blind sessions are submitted (MDA-233)", () => {
    expect(
      countRevealsExpected({ blind_count: true, status: "in_progress" }),
    ).toBe(false);
    expect(countRevealsExpected({ blind_count: true, status: "draft" })).toBe(
      false,
    );
    expect(
      countRevealsExpected({ blind_count: true, status: "submitted" }),
    ).toBe(true);
    expect(countRevealsExpected({ blind_count: true, status: "closed" })).toBe(
      true,
    );
    expect(
      countRevealsExpected({ blind_count: false, status: "in_progress" }),
    ).toBe(true);

    expect(
      countListVarianceLabel({
        blind_count: true,
        status: "in_progress",
        variance_count: 0,
      }),
    ).toBe("Hidden (blind)");
    expect(
      countListMatchLabel({
        blind_count: true,
        status: "in_progress",
        match_count: 0,
      }),
    ).toBe("Matches hidden until submit");
    expect(
      countListMatchLabel({
        blind_count: true,
        status: "draft",
        match_count: 0,
      }),
    ).toBe("Matches hidden until submit");
    expect(
      countListMatchLabel({
        blind_count: true,
        status: "submitted",
        match_count: 3,
      }),
    ).toBe("3 match");
    expect(
      countListVarianceLabel({
        blind_count: false,
        status: "in_progress",
        variance_count: 2,
      }),
    ).toBe("2");
    expect(
      countListMatchLabel({
        blind_count: false,
        status: "in_progress",
        match_count: 4,
      }),
    ).toBe("4 match");
  });

  it("labels condition badges and line pills with counted values", () => {
    expect(conditionBadgeClass("new")).toBe("count-condition-new");
    expect(conditionBadgeClass("used")).toBe("count-condition-used");
    expect(
      linePillLabel({ status: "counted", counted_quantity: 0 }),
    ).toBe("Counted · 0");
    expect(
      linePillLabel({ status: "variance", counted_quantity: 7 }),
    ).toBe("Variance · 7");
    expect(
      linePillLabel({ status: "not_counted", counted_quantity: null }),
    ).toBe("Not counted");
  });

  it("detects wedge scan bursts and quantity keystrokes", () => {
    expect(WEDGE_SCAN_MIN_CHARS).toBe(6);
    expect(WEDGE_SCAN_MAX_KEY_GAP_MS).toBe(45);
    expect(isWedgeScanBurst(5, 1)).toBe(false);
    expect(isWedgeScanBurst(6, 1)).toBe(true);
    expect(isWedgeScanBurst(6, 45)).toBe(true);
    expect(isWedgeScanBurst(6, 80)).toBe(false);
    expect(isQuantityKeyAllowed("7")).toBe(true);
    expect(isQuantityKeyAllowed(".")).toBe(true);
    expect(isQuantityKeyAllowed("a")).toBe(false);
    expect(isQuantityKeyAllowed("Enter")).toBe(false);
  });

  it("parses structured refresh preview and formats recovery labels", () => {
    const preview = parseCountRefreshPreview({
      snapshot_at: "2026-12-01T10:00:00Z",
      stale_lines: [
        {
          line_id: "a",
          material_id: "mat-a",
          material_code: "FIL-A",
          material_name: "Filter A",
          condition: "new",
          unit: "pcs",
          snapshot_expected: 5,
          current_expected: 7,
          counted: true,
          counted_quantity: 4,
        },
        {
          line_id: "b",
          material_id: "mat-b",
          material_code: "FIL-B",
          material_name: null,
          condition: "used",
          unit: "pcs",
          snapshot_expected: 0,
          current_expected: 1,
          counted: false,
          counted_quantity: null,
        },
      ],
      movements: [
        {
          id: "txn-1",
          material_id: "mat-a",
          material_code: "FIL-A",
          material_name: "Filter A",
          transaction_type: "received",
          condition: "new",
          quantity: 2,
          approved_at: "2026-12-01T10:05:00Z",
          created_at: null,
        },
      ],
      cleared_counted_line_count: 1,
      cleared_counted_line_ids: ["a"],
    });
    expect(preview).not.toBeNull();
    expect(preview?.stale_lines).toHaveLength(2);
    expect(preview?.stale_lines[0].counted).toBe(true);
    expect(preview?.stale_lines[0].counted_quantity).toBe(4);
    expect(preview?.movements[0].quantity).toBe(2);
    expect(clearedCountedLines(preview!).map((line) => line.line_id)).toEqual([
      "a",
    ]);
    expect(refreshConfirmLabel(preview!)).toBe("Refresh & recount 1 line");
    expect(
      refreshConfirmLabel({
        stale_lines: preview!.stale_lines,
        cleared_counted_line_count: 0,
      }),
    ).toBe("Refresh & recount 1 line");
    expect(
      refreshConfirmLabel({
        stale_lines: [],
        cleared_counted_line_count: 0,
      }),
    ).toBe("Refresh snapshot");
    expect(countMovementLabel("received")).toBe("Supplier receipt");
    expect(countMovementLabel("custom")).toBe("custom");
    expect(parseCountRefreshPreview(null)).toBeNull();
    expect(parseCountRefreshPreview({ stale_lines: "bad" })).toBeNull();
  });
});


describe("G06/MDA-250 admin recovery and blind-count policy helpers", () => {
  it("limits blind-off to system_admin and admin close to submitted counts", () => {
    expect(canDisableBlindCount(["inventory_user"])).toBe(false);
    expect(canDisableBlindCount(["master_data_admin"])).toBe(false);
    expect(canDisableBlindCount(["system_admin"])).toBe(true);
    expect(canDisableBlindCount(["inventory_user", "system_admin"])).toBe(true);
    expect(canDisableBlindCount([])).toBe(false);

    expect(countCanAdminClose({ status: "submitted" })).toBe(true);
    expect(countCanAdminClose({ status: "in_progress" })).toBe(false);
    expect(countCanAdminClose({ status: "closed_with_rejections" })).toBe(false);
    expect(countCanAdminClose({ status: "cancelled" })).toBe(false);
  });

  it("validates the administrative close audit note", () => {
    expect(validateAdminCloseReason("short")).toContain("at least 10");
    expect(validateAdminCloseReason("          ")).toContain("at least 10");
    expect(validateAdminCloseReason("1234567890")).toBeNull();
    expect(validateAdminCloseReason("x".repeat(500))).toBeNull();
    expect(validateAdminCloseReason("x".repeat(501))).toContain("500");
  });

  it("maps the new policy and recovery error codes", () => {
    expect(
      countErrorMapping({
        code: "BLIND_COUNT_FORBIDDEN",
        message: "raw",
        fields: [{ field: "blind_count", message: "raw detail" }],
      }).message,
    ).toContain("Only a system administrator");
    expect(
      countErrorMapping({
        code: "COUNT_NOT_SUBMITTED",
        message: "raw",
      }).message,
    ).toContain("Only a submitted count");
    expect(
      countErrorMapping({
        code: "COUNT_NO_PENDING_ADJUSTMENTS",
        message: "raw",
      }).message,
    ).toContain("no pending adjustments");
  });
});

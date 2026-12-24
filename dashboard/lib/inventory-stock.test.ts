import { describe, expect, it } from "vitest";

import {
  LOW_STOCK_STATUSES,
  MATERIAL_STOCK_FILTER_OPTIONS,
  STOCK_PAGE_LIMIT,
  STOCK_STATUS_OPTIONS,
  STOCK_VIEW_OPTIONS,
  effectiveStockStatus,
  formatPendingBadge,
  noApproverGuidance,
  isPendingAged,
  materialMatchesStockFilter,
  materialStockHeadline,
  minimumSourceLabel,
  parseMaterialStockFilter,
  parseStockFilters,
  pendingNoApproverNotice,
  pendingSummaryAgeLabel,
  replenishmentLocationId,
  stockReorderLabel,
  stockStatusFilterLabel,
  stockViewLabel,
  summarizeMaterialStock,
} from "./inventory-stock";

const LOCATION_ID = "2b1f5a3c-9a44-4d3e-8f21-1c0f0b7d9a11";
const VAN_ID = "3c2f5a3c-9a44-4d3e-8f21-1c0f0b7d9a12";
const CURSOR = Buffer.from(
  `2026-12-20T10:00:00+00:00|${LOCATION_ID}`,
).toString("base64url");

function row(overrides: Partial<Parameters<typeof summarizeMaterialStock>[0][number]> = {}) {
  return {
    location_id: LOCATION_ID,
    location_code: "STORE",
    on_hand: 0,
    proposed: 0,
    available: 0,
    stock_status: "out_of_stock",
    last_activity_at: null,
    ...overrides,
  };
}

describe("MW-01.3/MW-08 inventory stock read-model helpers", () => {
  it("parses availability filters with allow-listed view, status and cursor", () => {
    expect(parseStockFilters()).toEqual({
      filters: { location: "", view: "", status: "", part: "", cursor: "" },
      query: `limit=${STOCK_PAGE_LIMIT}&include_inactive=false`,
      active: false,
    });

    const parsed = parseStockFilters({
      stock_location: LOCATION_ID,
      stock_view: "used_collected",
      stock_status: "low",
      stock_part: "  filter ",
      stock_cursor: CURSOR,
    });
    const query = new URLSearchParams(parsed.query);
    expect(parsed.active).toBe(true);
    expect(parsed.filters).toEqual({
      location: LOCATION_ID,
      view: "used_collected",
      status: "low",
      part: "filter",
      cursor: CURSOR,
    });
    expect(query.get("location_id")).toBe(LOCATION_ID);
    expect(query.get("view")).toBe("used_collected");
    expect(query.get("stock_status")).toBe("low");
    expect(query.get("part")).toBe("filter");
    expect(query.get("cursor")).toBe(CURSOR);
    expect(query.get("limit")).toBe(String(STOCK_PAGE_LIMIT));
    expect(query.get("include_inactive")).toBe("false");
  });

  it("drops unknown views, statuses, oversized parts, malformed locations and bad cursors", () => {
    const parsed = parseStockFilters({
      stock_location: "not-a-uuid",
      stock_view: "all",
      stock_status: "in_stock_ish",
      stock_part: "x".repeat(121),
      stock_cursor: "not-a-cursor",
    });
    expect(parsed.active).toBe(false);
    expect(parsed.filters).toEqual({
      location: "",
      view: "",
      status: "",
      part: "",
      cursor: "",
    });
    expect(parsed.query).toBe(
      `limit=${STOCK_PAGE_LIMIT}&include_inactive=false`,
    );
    expect(stockViewLabel("new_for_replacement")).toBe("New for replacement");
    expect(stockViewLabel("used_collected")).toBe("Used collected");
    expect(stockViewLabel("")).toBe("All stock");
    expect(STOCK_VIEW_OPTIONS.length).toBe(3);
    expect(stockStatusFilterLabel("low")).toBe("Needs replenishment");
    expect(stockStatusFilterLabel("out_of_stock")).toBe("Out of stock");
    expect(stockStatusFilterLabel("below_minimum")).toBe("Below minimum");
    expect(stockStatusFilterLabel("in_stock")).toBe("In stock");
    expect(stockStatusFilterLabel("no_minimum_set")).toBe("No minimum set");
    expect(stockStatusFilterLabel("")).toBe("All statuses");
    expect(STOCK_STATUS_OPTIONS.length).toBe(6);
    expect(LOW_STOCK_STATUSES).toEqual(["out_of_stock", "below_minimum"]);
  });

  it("flags negative stock as an exception status", () => {
    expect(effectiveStockStatus({ stock_status: "in_stock" })).toBe("in_stock");
    expect(
      effectiveStockStatus({
        stock_status: "out_of_stock",
        negative_exception: true,
      }),
    ).toBe("negative_exception");
  });

  it("labels minimum source and reorder quantities", () => {
    expect(minimumSourceLabel("location")).toBe("Location override");
    expect(minimumSourceLabel("material")).toBe("Global minimum");
    expect(minimumSourceLabel("none")).toBe("No minimum set");
    expect(minimumSourceLabel(null)).toBe("—");
    expect(stockReorderLabel(5)).toBe("Reorder 5");
    expect(stockReorderLabel(0)).toBe("—");
    expect(stockReorderLabel(undefined)).toBe("—");
  });

  it("summarizes per-location stock thresholds for materials list", () => {
    const below = summarizeMaterialStock([
      row({ location_id: VAN_ID, location_code: "VAN-A", on_hand: 4, available: 4, stock_status: "below_minimum", last_activity_at: "2026-12-20T10:00:00Z" }),
      row({ location_id: LOCATION_ID, location_code: "STORE", on_hand: 10, available: 10, stock_status: "in_stock", last_activity_at: "2026-12-20T10:00:00Z" }),
    ]);
    expect(below).toMatchObject({
      hasRows: true,
      status: "below_minimum",
      belowCount: 1,
      outCount: 0,
      lowCount: 1,
      lowLocations: 1,
      totalOnHand: 14,
      totalAvailable: 14,
    });
    expect(materialStockHeadline(below, "pcs")).toBe(
      "1 below minimum at 1 location · Available 14 pcs of 14 on hand",
    );

    const mixed = summarizeMaterialStock([
      row({ location_id: VAN_ID, location_code: "VAN-A", stock_status: "out_of_stock" }),
      row({ location_id: LOCATION_ID, location_code: "STORE", on_hand: 2, available: 2, stock_status: "below_minimum", last_activity_at: "2026-12-20T09:00:00Z" }),
    ]);
    expect(mixed.status).toBe("out_of_stock");
    expect(mixed.lowCount).toBe(2);
    expect(mixed.lowLocations).toBe(2);
    expect(materialStockHeadline(mixed, "pcs")).toBe(
      "1 below minimum · 1 out of stock at 2 locations · Available 2 pcs of 2 on hand",
    );

    // No minimum rows are excluded from low counts.
    const noMin = summarizeMaterialStock([
      row({ stock_status: "no_minimum_set", available: 0, on_hand: 0 }),
    ]);
    expect(noMin.lowCount).toBe(0);
    expect(noMin.status).toBe("no_minimum_set");
    expect(materialStockHeadline(noMin, "pcs")).toBe(
      "No minimum set · Available 0 pcs of 0 on hand",
    );

    expect(materialStockHeadline(summarizeMaterialStock([]), "pcs")).toBe(
      "No stock row in availability",
    );

    const negative = summarizeMaterialStock([
      row({ negative_exception: true, on_hand: -1, stock_status: "out_of_stock" }),
    ]);
    expect(negative.status).toBe("negative_exception");
    expect(materialStockHeadline(negative, "pcs")).toBe(
      "1 out of stock at 1 location · Available 0 pcs of -1 on hand",
    );
  });

  it("prefills the replenishment location for Record stock", () => {
    const rows = [
      row({ location_id: LOCATION_ID, location_code: "STORE", on_hand: 10, available: 10, stock_status: "in_stock", last_activity_at: "2026-12-20T10:00:00Z" }),
      row({ location_id: VAN_ID, location_code: "VAN-A", on_hand: 1, available: 1, stock_status: "below_minimum", last_activity_at: "2026-12-20T10:00:00Z" }),
    ];
    expect(replenishmentLocationId(rows, LOCATION_ID)).toBe(VAN_ID);
    expect(replenishmentLocationId([], LOCATION_ID)).toBe(LOCATION_ID);
    expect(replenishmentLocationId([], null)).toBe("");
  });

  it("parses and applies materials-list stock filter chips", () => {
    expect(MATERIAL_STOCK_FILTER_OPTIONS.map((o) => o.label)).toEqual([
      "All materials",
      "Below minimum",
      "No stock",
    ]);
    expect(parseMaterialStockFilter("below")).toBe("below");
    expect(parseMaterialStockFilter("out")).toBe("out");
    expect(parseMaterialStockFilter("all")).toBe("");
    expect(parseMaterialStockFilter(undefined)).toBe("");
    const rows = [
      row({ stock_status: "below_minimum" }),
      row({ stock_status: "in_stock" }),
    ];
    expect(materialMatchesStockFilter(rows, "")).toBe(true);
    expect(materialMatchesStockFilter(rows, "below")).toBe(true);
    expect(materialMatchesStockFilter(rows, "out")).toBe(false);
    expect(
      materialMatchesStockFilter(
        [row({ stock_status: "out_of_stock" })],
        "out",
      ),
    ).toBe(true);
    expect(
      materialMatchesStockFilter(
        [row({ stock_status: "no_minimum_set" })],
        "below",
      ),
    ).toBe(false);
  });

  it("formats pending summary age, badge and aged state", () => {
    expect(pendingSummaryAgeLabel(null)).toBe("—");
    expect(pendingSummaryAgeLabel(0.4)).toBe("just now");
    expect(pendingSummaryAgeLabel(5)).toBe("5m");
    expect(pendingSummaryAgeLabel(75)).toBe("1h 15m");
    expect(pendingSummaryAgeLabel(120)).toBe("2h");
    expect(pendingSummaryAgeLabel(60 * 26)).toBe("1d 2h");
    expect(pendingSummaryAgeLabel(60 * 48)).toBe("2d");

    expect(formatPendingBadge(null)).toBe("");
    expect(formatPendingBadge(0)).toBe("");
    expect(formatPendingBadge(7)).toBe("7");
    expect(formatPendingBadge(99)).toBe("99");
    expect(formatPendingBadge(105)).toBe("105");
    expect(formatPendingBadge(1204)).toBe("1204");
    expect(pendingNoApproverNotice(null)).toBeNull();
    expect(pendingNoApproverNotice({ no_approver_pending_count: 0 })).toBeNull();
    expect(
      pendingNoApproverNotice({ no_approver_pending_count: 1 }),
    ).toBe(
      "No other approver available for 1 pending movement — assign another inventory approver.",
    );
    expect(
      pendingNoApproverNotice({ no_approver_pending_count: 3 }),
    ).toBe(
      "No other approver available for 3 pending movements — assign another inventory approver.",
    );

    const now = Date.parse("2026-12-20T12:00:00Z");
    expect(isPendingAged("2026-12-20T11:30:00Z", 24, now)).toBe(false);
    expect(
      isPendingAged("2026-12-18T11:30:00Z", 24, now),
    ).toBe(true);
  });
});

describe("IU-007 no-approver guidance", () => {
  it("routes system admins directly to assign another approver", () => {
    const guidance = noApproverGuidance({
      canManageUsers: true,
      isSubmitter: true,
    });
    expect(guidance.actionHref).toBe("/admin/users#new-staff-account");
    expect(guidance.actionLabel).toBe("Assign another approver");
    expect(guidance.detail).toContain("notified automatically");
  });

  it("points inventory submitters to withdrawal and escalation", () => {
    const guidance = noApproverGuidance({
      canManageUsers: false,
      isSubmitter: true,
    });
    expect(guidance.actionHref).toBe("#inventory-decision");
    expect(guidance.actionLabel).toBe("Go to withdraw form");
    expect(guidance.detail).toContain("Ask a system administrator");
    expect(guidance.detail).toContain("withdraw this proposal");
  });

  it("gives non-submitters the decision options link", () => {
    const guidance = noApproverGuidance({
      canManageUsers: false,
      isSubmitter: false,
    });
    expect(guidance.actionHref).toBe("#inventory-decision");
    expect(guidance.actionLabel).toBe("Review decision options");
    expect(guidance.detail).toContain("reject or withdraw");
  });
});

import { describe, expect, it } from "vitest";

import {
  canonicalDistrict,
  decodeReportTrail,
  districtOptionsFromCentres,
  filtersWithoutDates,
  fallbackReportScope,
  isInventoryOnlyReportViewer,
  materialUnitSummary,
  parseReportSearchParams,
  parseTeamOpenState,
  reportActiveFilterChips,
  reportApiQuery,
  reportDatePresets,
  reportExportHref,
  reportHref,
  reportPageSummary,
  reportScopeInfo,
  reportScopeStatement,
  reportTabHref,
  teamSortHref,
  teamWarningLabel,
  validateReportFilterOptions,
  visitStatusSummary,
  withCurrentOption,
  withTeamOpenStateQuery,
} from "./reports";
import type { ReportFilterOptions } from "../domain/types";

const CENTRE_ID = "22222222-2222-4222-8222-222222222222";
const ENGINEER_ID = "33333333-3333-4333-8333-333333333333";
const MATERIAL_ID = "44444444-4444-4444-8444-444444444444";

const options: ReportFilterOptions = {
  centres: [
    {
      id: CENTRE_ID,
      centre_code: "CEN-1",
      centre_name: "Shree Diagnostics",
      district: "Pune",
    },
  ],
  engineers: [
    { id: ENGINEER_ID, name: "Rahul Sharma", employee_code: "EMP-1" },
  ],
  materials: [
    {
      id: MATERIAL_ID,
      code: "FILTER-01",
      name: "CT filter",
      unit: "pcs",
      active: true,
    },
  ],
  models: [],
  service_types: [],
};

describe("G13 report filter parsing and sanitising", () => {
  it("rejects cross-tab status values with an inline message and excludes them from the sanitised filter set", () => {
    const parsed = parseReportSearchParams("materials", {
      status: "completed",
      centre_id: CENTRE_ID,
      date_from: "2026-12-01",
    });
    expect(parsed.tab).toBe("materials");
    expect(parsed.values.status).toBe("completed");
    expect(parsed.errors.status).toContain(
      "Status 'completed' is not valid for material transactions.",
    );
    expect(parsed.filters).toEqual({
      date_from: "2026-12-01",
      centre_id: CENTRE_ID,
    });
    expect(parsed.filters.status).toBeUndefined();
    expect(reportApiQuery(parsed.tab, parsed.filters)).not.toContain(
      "status=completed",
    );
  });

  it("drops incompatible fields when switching tabs and carries only dates", () => {
    const parsed = parseReportSearchParams("visits", {
      status: "completed",
      district: "Pune",
      transaction_type: "used",
      date_from: "2026-12-01",
      date_to: "2026-12-07",
    });
    expect(parsed.errors).toEqual({});
    // transaction_type is not a visits field, so it is ignored entirely.
    expect(parsed.filters).toEqual({
      date_from: "2026-12-01",
      date_to: "2026-12-07",
      district: "Pune",
      status: "completed",
    });
    expect(reportTabHref("materials", parsed.values)).toBe(
      "/reports?tab=materials&date_from=2026-12-01&date_to=2026-12-07",
    );
    expect(reportTabHref("visits", parsed.values)).toBe(
      "/reports?tab=visits&date_from=2026-12-01&date_to=2026-12-07",
    );
  });

  it("flags reversed, malformed and unknown filter values without raw backend text", () => {
    const reversed = parseReportSearchParams("visits", {
      date_from: "2026-12-10",
      date_to: "2026-12-01",
    });
    expect(reversed.dateRangeError).toBe(
      "From date must be on or before To date.",
    );
    expect(reversed.filters.date_from).toBeUndefined();
    expect(reversed.filters.date_to).toBeUndefined();

    const malformed = parseReportSearchParams("visits", {
      date_from: "2026-13-40",
      date_to: "not-a-date",
      status: "nope",
      approval_state: "maybe",
      centre_id: "not-a-uuid",
    });
    expect(malformed.errors.date_from).toContain("valid From date");
    expect(malformed.errors.date_to).toContain("valid To date");
    expect(malformed.errors.status).toContain("not valid for visits");
    expect(malformed.errors.approval_state).toContain(
      "Approval state 'maybe' is not valid",
    );
    expect(malformed.errors.centre_id).toContain("Centre selection is not valid");
    expect(malformed.filters).toEqual({});
  });

  it("drops empty query parameters and builds canonical API/export queries", () => {
    const filters = {
      date_from: "2026-12-01",
      date_to: "",
      district: "",
      centre_id: CENTRE_ID,
      status: "completed",
    };
    expect(reportHref("visits", filters)).toBe(
      `/reports?tab=visits&date_from=2026-12-01&centre_id=${CENTRE_ID}&status=completed`,
    );
    expect(reportApiQuery("visits", filters)).toBe(
      `date_from=2026-12-01&centre_id=${CENTRE_ID}&status=completed&limit=100`,
    );
    expect(reportExportHref("visits", filters, "csv")).toBe(
      `/api/exports/visits?date_from=2026-12-01&centre_id=${CENTRE_ID}&status=completed&format=csv`,
    );
    expect(filtersWithoutDates("visits", filters)).toEqual({
      centre_id: CENTRE_ID,
      status: "completed",
    });
  });

  it("round-trips the cursor trail and builds paging links", () => {
    const trail = ["cursor-one", "cursor-two"];
    const href = reportHref("visits", { status: "completed" }, { trail });
    const url = new URL(href, "http://local");
    expect(url.pathname).toBe("/reports");
    expect(url.searchParams.get("tab")).toBe("visits");
    expect(url.searchParams.get("status")).toBe("completed");
    expect(decodeReportTrail(url.searchParams.get("trail"))).toEqual(trail);

    const parsed = parseReportSearchParams("visits", {
      status: "completed",
      trail: url.searchParams.get("trail") ?? undefined,
    });
    expect(parsed.trail).toEqual(trail);
    expect(parsed.currentCursor).toBe("cursor-two");
    expect(parsed.page).toBe(3);

    const legacy = parseReportSearchParams("visits", { cursor: "legacy" });
    expect(legacy.trail).toEqual(["legacy"]);
    expect(legacy.currentCursor).toBe("legacy");
    expect(legacy.page).toBe(2);
  });

  it("validates option selections against the scoped option lists", () => {
    expect(
      validateReportFilterOptions(
        "visits",
        {
          centre_id: CENTRE_ID,
          engineer_id: ENGINEER_ID,
          district: "pune",
        },
        options,
      ),
    ).toEqual({});
    expect(canonicalDistrict("pune", options)).toBe("Pune");
    expect(
      districtOptionsFromCentres(options).map((option) => option.value),
    ).toEqual(["Pune"]);

    const missing = validateReportFilterOptions(
      "visits",
      {
        centre_id: "99999999-9999-4999-8999-999999999999",
        district: "Mumbai",
      },
      options,
    );
    expect(missing.centre_id).toContain("Selected centre is not available");
    expect(missing.district).toContain("District is not in the centre list");
  });

  it("builds active chips with labels and individual remove links", () => {
    const filters = {
      date_from: "2026-12-01",
      date_to: "2026-12-07",
      status: "completed",
      centre_id: CENTRE_ID,
    };
    const chips = reportActiveFilterChips("visits", filters, options);
    expect(chips.map((chip) => chip.label)).toEqual([
      "From",
      "To",
      "Centre",
      "Status",
    ]);
    expect(chips[2].value).toBe("Shree Diagnostics (CEN-1)");
    expect(chips[3].value).toBe("Completed");
    const removeStatus = new URL(chips[3].href, "http://local");
    expect(removeStatus.searchParams.has("status")).toBe(false);
    expect(removeStatus.searchParams.get("centre_id")).toBe(CENTRE_ID);
    expect(removeStatus.searchParams.get("date_from")).toBe("2026-12-01");
  });

  it("computes IST date presets that preserve the other filters", () => {
    const now = new Date("2026-12-24T20:00:00Z"); // 25 Dec 2026 01:30 IST
    const presets = reportDatePresets("visits", { status: "completed" }, now);
    const byKey = Object.fromEntries(presets.map((preset) => [preset.key, preset]));
    expect(byKey.all.active).toBe(true);
    expect(byKey.today.href).toContain("date_from=2026-12-25");
    expect(byKey.today.href).toContain("date_to=2026-12-25");
    expect(byKey.today.href).toContain("status=completed");
    expect(byKey.last_7_days.href).toContain("date_from=2026-12-19");
    expect(byKey.this_month.href).toContain("date_from=2026-12-01");
    const active = reportDatePresets(
      "visits",
      { date_from: "2026-12-25", date_to: "2026-12-25" },
      now,
    );
    expect(active.find((preset) => preset.key === "today")?.active).toBe(true);
    expect(active.find((preset) => preset.key === "all")?.active).toBe(false);
  });

  it("centralizes Teams accordion open state in links, sort and browser query updates", () => {
    expect(parseTeamOpenState({})).toBeNull();
    expect(parseTeamOpenState({ expanded: "all" })).toBe("all");
    expect(parseTeamOpenState({ open: "b,a,b" })).toEqual(["a", "b"]);
    expect(parseTeamOpenState({ open: "" })).toEqual([]);

    expect(
      reportHref("teams", { q: "north" }, { openState: "all" }),
    ).toBe("/reports?tab=teams&q=north&expanded=all");
    expect(
      reportHref("teams", { q: "north" }, { openState: ["b", "a"] }),
    ).toBe("/reports?tab=teams&q=north&open=a%2Cb");
    expect(reportHref("teams", {}, { openState: [] })).toBe(
      "/reports?tab=teams&open=",
    );
    expect(reportHref("teams", {}, { openState: null })).toBe(
      "/reports?tab=teams",
    );
    expect(
      reportTabHref("teams", { date_from: "2026-12-01" }, "all"),
    ).toBe("/reports?tab=teams&date_from=2026-12-01&expanded=all");

    const chips = reportActiveFilterChips(
      "teams",
      { q: "north", sort: "team_name" },
      null,
      "all",
    );
    expect(chips[0].href).toBe(
      "/reports?tab=teams&sort=team_name&expanded=all",
    );

    expect(
      teamSortHref(
        { q: "north", sort: "team_name", order: "asc" },
        "reportee_count",
        "desc",
        ["a"],
      ),
    ).toBe(
      "/reports?tab=teams&q=north&sort=reportee_count&order=desc&open=a",
    );
    expect(
      teamSortHref({ q: "north", cursor: "legacy" }, "warnings", "asc", "all"),
    ).toBe(
      "/reports?tab=teams&q=north&sort=warnings&order=asc&expanded=all",
    );

    expect(
      withTeamOpenStateQuery("tab=teams&q=north&open=a", "all"),
    ).toBe("tab=teams&q=north&expanded=all");
    expect(
      withTeamOpenStateQuery("tab=teams&q=north&expanded=all", []),
    ).toBe("tab=teams&q=north&open=");
    expect(
      withTeamOpenStateQuery("tab=teams&q=north&open=a", null),
    ).toBe("tab=teams&q=north");
  });

  it("appends the current value as an invalid option instead of hiding it", () => {
    const withInvalid = withCurrentOption(
      [{ value: "proposed", label: "Proposed" }],
      "completed",
    );
    expect(withInvalid).toEqual([
      { value: "proposed", label: "Proposed" },
      { value: "completed", label: "completed (not valid here)" },
    ]);
    expect(withInvalid.length).toBe(2);
  });
});

describe("G13 report summaries and paging", () => {
  it("describes the effective report scope for each role set", () => {
    expect(reportScopeStatement(["system_admin"])).toContain("all visits");
    expect(reportScopeStatement(["inventory_user"])).toContain(
      "all material transactions",
    );
    expect(reportScopeStatement(["inventory_user"])).toContain(
      "visits you recorded",
    );
    expect(reportScopeStatement(["reporting_manager"])).toContain(
      "visits you recorded, manage, or that your team recorded",
    );
    // MDA-251 option B: document inventory-wide exclusions for reporting managers.
    expect(reportScopeStatement(["reporting_manager"])).toContain(
      "inventory-wide supplier receipts, stock transfers and cycle-count adjustments submitted by other inventory users are excluded",
    );
    expect(reportScopeStatement(["reporting_manager"])).toContain(
      "use an inventory role to view them",
    );
    expect(reportScopeStatement(["inventory_user"])).not.toContain(
      "inventory-wide supplier receipts",
    );
    expect(reportScopeStatement(["system_admin"])).not.toContain(
      "inventory-wide supplier receipts",
    );
  });

  it("resolves MDA-284 scope labels from API metadata or role fallback", () => {
    expect(fallbackReportScope("visits", ["system_admin"])).toEqual({
      code: "all",
      label: "All centres",
    });
    expect(fallbackReportScope("visits", ["reporting_manager"])).toEqual({
      code: "managed_team",
      label: "Your records, managed tickets and team visits",
    });
    expect(fallbackReportScope("visits", ["inventory_user"])).toEqual({
      code: "own",
      label: "Your records",
    });
    expect(fallbackReportScope("materials", ["inventory_user"])).toEqual({
      code: "all",
      label: "All material transactions",
    });
    expect(fallbackReportScope("materials", ["reporting_manager"])).toEqual({
      code: "own_team",
      label: "Material transactions you or your team recorded",
    });
    // Backend metadata wins when present; missing code/label falls back.
    expect(
      reportScopeInfo(
        "visits",
        { code: "all", label: "All centres" },
        ["inventory_user"],
      ),
    ).toEqual({ code: "all", label: "All centres" });
    expect(
      reportScopeInfo("visits", undefined, ["inventory_user"]),
    ).toEqual({ code: "own", label: "Your records" });
    expect(
      reportScopeInfo(
        "materials",
        { code: "", label: "All material transactions" },
        ["reporting_manager"],
      ),
    ).toEqual({ code: "own_team", label: "All material transactions" });
  });

  it("identifies inventory-only report viewers for the visits asymmetry explanation", () => {
    expect(isInventoryOnlyReportViewer(["inventory_user"])).toBe(true);
    expect(isInventoryOnlyReportViewer(["inventory_user", "field_visitor"])).toBe(
      true,
    );
    expect(
      isInventoryOnlyReportViewer(["inventory_user", "reporting_manager"]),
    ).toBe(false);
    expect(
      isInventoryOnlyReportViewer(["inventory_user", "master_data_admin"]),
    ).toBe(false);
    expect(isInventoryOnlyReportViewer(["reporting_manager"])).toBe(false);
  });

  it("labels page ranges and totals accurately", () => {
    expect(reportPageSummary(1, 3, 3)).toBe(
      "Page 1 of 1 · showing 1–3 of 3 rows",
    );
    expect(reportPageSummary(2, 50, 150)).toBe(
      "Page 2 of 2 · showing 101–150 of 150 rows",
    );
    expect(reportPageSummary(1, 0, 0)).toBe("0 rows");
    expect(reportPageSummary(1, 25, null)).toBe("Page 1 · showing 1–25");
    expect(reportPageSummary(1, 3, 3, "teams")).toBe(
      "Page 1 of 1 · showing 1–3 of 3 teams",
    );
    expect(reportPageSummary(2, 50, 150, "teams")).toBe(
      "Page 2 of 2 · showing 101–150 of 150 teams",
    );
    expect(reportPageSummary(1, 1, 1, "teams")).toBe(
      "Page 1 of 1 · showing 1–1 of 1 team",
    );
    expect(reportPageSummary(1, 0, 0, "teams")).toBe("0 teams");
    expect(reportPageSummary(2, 0, 1, "teams")).toBe(
      "Page 2 · no teams on this page",
    );
    expect(reportPageSummary(1, 25, null, "teams")).toBe(
      "Page 1 · showing 1–25",
    );
  });

  it("uses human-readable Teams warning labels instead of raw role codes", () => {
    expect(teamWarningLabel("manager_lacks_reporting_manager_role")).toBe(
      "Manager lacks the Reporting manager role",
    );
    expect(
      teamWarningLabel("manager_lacks_reporting_manager_role"),
    ).not.toContain("reporting_manager");
  });

  it("groups visit statuses and material quantities by unit without cross-unit addition", () => {
    expect(
      visitStatusSummary({ in_progress: 2, completed: 1, status_counts: 0 }),
    ).toEqual([
      { status: "in_progress", label: "In Progress", count: 2 },
      { status: "completed", label: "Completed", count: 1 },
    ]);

    const groups = materialUnitSummary([
      { unit: "pcs", transaction_type: "used", quantity: 1 },
      { unit: "pcs", transaction_type: "returned", quantity: 2 },
      { unit: "box", transaction_type: "used", quantity: 2.5 },
    ]);
    expect(groups.map((group) => [group.unit, group.total])).toEqual([
      ["box", 2.5],
      ["pcs", 3],
    ]);
    const pcs = groups.find((group) => group.unit === "pcs");
    expect(pcs?.rows).toEqual([
      { transactionType: "returned", label: "Field return", quantity: 2 },
      { transactionType: "used", label: "Used", quantity: 1 },
    ]);
    // Totals are kept per unit; there is no combined 5.5 quantity card.
    expect(groups.some((group) => group.total === 5.5)).toBe(false);
  });
});

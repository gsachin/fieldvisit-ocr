// @vitest-environment jsdom
/**
 * G13 reports page (IU-122/IU-124/MDA-277/MDA-279/MDA-281/RM-065/RM-067/
 * RM-068/RM-079/RM-081/RM-082/RM-083/RM-084): per-tab sanitised filters,
 * inline validation, semantic/responsive tables, totals, role-gated ticket
 * links, actionable empty states, paging and export metadata.
 */

import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  push: vi.fn(),
  session: {
    userId: "user-1",
    name: "Meera Joshi",
    phone: "+919812345678",
    roles: ["reporting_manager"],
  },
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
  redirect: vi.fn(),
}));

vi.mock("@/infrastructure/api", () => ({
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  AUTHENTICATED_ROLES: [
    "field_visitor",
    "reporting_manager",
    "master_data_admin",
    "inventory_user",
    "website_admin",
    "system_admin",
    "accounts",
  ],
  REPORT_VIEW_ROLES: [
    "reporting_manager",
    "master_data_admin",
    "system_admin",
    "inventory_user",
  ],
  TICKET_APPROVER_ROLES: ["reporting_manager", "system_admin"],
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  CENTRE_ROLES: [
    "reporting_manager",
    "master_data_admin",
    "system_admin",
    "inventory_user",
  ],
  hasRole: (
    session: { roles: string[] },
    allowed: string[],
  ) => session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => mocks.session,
}));

import ReportsPage from "../app/(app)/reports/page";
import { decodeReportTrail } from "@/lib/reports";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const CENTRE_ID = "22222222-2222-4222-8222-222222222222";
const ENGINEER_ID = "33333333-3333-4333-8333-333333333333";
const MATERIAL_ID = "44444444-4444-4444-8444-444444444444";
const MODEL_ID = "55555555-5555-4555-8555-555555555555";
const SERVICE_ID = "66666666-6666-4666-8666-666666666666";
const TICKET_ID = "11111111-1111-4111-8111-111111111111";
const TEAM_ID = "99999999-9999-4999-8999-999999999999";
const OTHER_TEAM_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const options = {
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
  models: [
    {
      id: MODEL_ID,
      product_code: "ANITA-CT",
      name: "Anita CT",
      active: true,
    },
  ],
  service_types: [
    { id: SERVICE_ID, code: "amc", label: "AMC", active: true },
  ],
};

const visitRow = {
  ticket_id: TICKET_ID,
  ticket_code: "TKT-100",
  status: "completed",
  approval_state: "approved",
  centre_id: CENTRE_ID,
  centre_name: "Shree Diagnostics",
  district: "Pune",
  engineer_id: ENGINEER_ID,
  engineer_name: "Rahul Sharma",
  service_type: "AMC",
  model_id: MODEL_ID,
  model_name: "Anita CT",
  equipment_serial: "SN-1",
  created_at: "2026-12-01T21:19:00Z",
  completed_at: "2026-12-02T10:00:00Z",
  verification: "verified",
};

const materialRows = [
  {
    transaction_id: "77777777-7777-4777-8777-777777777777",
    ticket_id: TICKET_ID,
    ticket_code: "TKT-200",
    material_id: MATERIAL_ID,
    material_code: "FILTER-01",
    material_name: "CT filter",
    transaction_type: "used",
    quantity: 1.5,
    unit: "pcs",
    status: "proposed",
    centre_id: CENTRE_ID,
    centre_name: "Shree Diagnostics",
    engineer_id: ENGINEER_ID,
    engineer_name: "Rahul Sharma",
    created_at: "2026-12-02T10:00:00Z",
    approved_at: null,
  },
  {
    transaction_id: "88888888-8888-4888-8888-888888888888",
    ticket_id: null,
    ticket_code: null,
    material_id: MATERIAL_ID,
    material_code: "FILTER-01",
    material_name: "CT filter",
    transaction_type: "received",
    quantity: 2,
    unit: "box",
    status: "approved",
    centre_id: CENTRE_ID,
    centre_name: "Shree Diagnostics",
    engineer_id: ENGINEER_ID,
    engineer_name: "Rahul Sharma",
    created_at: "2026-12-03T10:00:00Z",
    approved_at: "2026-12-03T11:00:00Z",
  },
];

let container: HTMLDivElement;
let root: Root;

function defaultApi(path: string) {
  if (path === "/v1/reports/options") return Promise.resolve(options);
  if (path.startsWith("/v1/reports/visits?")) {
    return Promise.resolve({
      items: [visitRow],
      next_cursor: null,
      total_count: 1,
      status_counts: { completed: 1 },
    });
  }
  if (path.startsWith("/v1/reports/materials?")) {
    return Promise.resolve({
      items: materialRows,
      next_cursor: null,
      total_count: 2,
      quantity_totals: [
        { unit: "box", transaction_type: "received", quantity: 2 },
        { unit: "pcs", transaction_type: "used", quantity: 1.5 },
      ],
    });
  }
  if (path.startsWith("/v1/reports/teams?")) {
    return Promise.resolve({
      items: [
        {
          team_id: TEAM_ID,
          team_name: "North Zone",
          created_at: "2026-11-01T10:00:00Z",
          manager: {
            user_id: USER_ID,
            name: "Meera Joshi",
            status: "active",
            roles: ["reporting_manager", "master_data_admin"],
          },
          reportees: [
            {
              user_id: ENGINEER_ID,
              name: "Rahul Sharma",
              status: "active",
              roles: ["field_visitor"],
              other_team_names: [],
            },
          ],
          reportee_count: 1,
          warnings: [],
        },
        {
          team_id: OTHER_TEAM_ID,
          team_name: "Unassigned",
          created_at: "2026-11-02T10:00:00Z",
          manager: null,
          reportees: [],
          reportee_count: 0,
          warnings: ["no_manager", "no_reportees"],
        },
      ],
      next_cursor: null,
      total_count: 2,
      summary: {
        team_count: 2,
        managed_count: 1,
        unmanaged_count: 1,
        reportee_count: 1,
        unique_reportee_count: 1,
        warning_count: 1,
      },
      scope: { code: "all", label: "All teams" },
    });
  }
  throw new Error(`unexpected apiGet ${path}`);
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.push.mockReset();
  mocks.session.roles = ["reporting_manager"];
  mocks.apiGet.mockImplementation(defaultApi);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function renderPage(params: Record<string, string> = {}) {
  const element = (await ReportsPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => {
    root.render(element);
  });
}

function reportCall(kind: "visits" | "materials") {
  return mocks.apiGet.mock.calls.find(([path]) =>
    String(path).startsWith(`/v1/reports/${kind}?`),
  );
}

function text() {
  return container.textContent?.replace(/\s+/g, " ") ?? "";
}

describe("Reports page G13", () => {
  it("renders compact filters, applied chips, presets, semantic table and totals with sanitised API/export queries", async () => {
    await renderPage({
      tab: "visits",
      date_from: "2026-12-01",
      date_to: "2026-12-07",
      centre_id: CENTRE_ID,
      status: "completed",
    });
    const call = reportCall("visits");
    expect(call).toBeTruthy();
    const path = String(call?.[0]);
    expect(path).toBe(
      `/v1/reports/visits?date_from=2026-12-01&date_to=2026-12-07&centre_id=${CENTRE_ID}&status=completed&limit=100`,
    );
    expect(path).not.toContain("tab=");

    const pageText = text();
    expect(pageText).toContain(
      "visits you recorded, manage, or that your team recorded",
    );
    expect(pageText).toContain("Dates filter by UTC calendar day");
    expect(pageText).toContain("rows (all pages)");
    for (const label of ["All time", "Today", "Last 7 days", "This month"]) {
      expect(pageText).toContain(label);
    }
    const chips = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(".filter-chip"),
    );
    expect(chips.map((chip) => chip.textContent?.replace(/\s+/g, " ").trim())).toEqual(
      [
        "From: 2026-12-01 ×",
        "To: 2026-12-07 ×",
        "Centre: Shree Diagnostics (CEN-1) ×",
        "Status: Completed ×",
      ],
    );
    expect(chips[3].getAttribute("href")).toBe(
      `/reports?tab=visits&date_from=2026-12-01&date_to=2026-12-07&centre_id=${CENTRE_ID}`,
    );

    const exportLinks = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(".report-export-bar a"),
    );
    expect(exportLinks.map((link) => link.textContent?.trim())).toEqual([
      "Export CSV",
      "Export JSON",
    ]);
    expect(exportLinks[0].getAttribute("href")).toBe(
      `/api/exports/visits?date_from=2026-12-01&date_to=2026-12-07&centre_id=${CENTRE_ID}&status=completed&format=csv`,
    );
    expect(exportLinks[1].getAttribute("href")).toContain("format=json");
    expect(pageText).toContain("X-Export-Truncated");
    expect(pageText).toContain("Export all rows matching filters (max 10,000)");
    expect(pageText).toContain("narrow the filters");
    expect(pageText).toContain(
      "Export includes additional columns not shown on screen: Approval state, Completed at.",
    );

    const table = container.querySelector<HTMLTableElement>("table.report-table");
    expect(table).not.toBeNull();
    expect(container.querySelector("caption")?.textContent).toContain("Visit report");
    const headers = Array.from(container.querySelectorAll("thead th")).map((th) => ({
      text: th.textContent?.trim(),
      scope: th.getAttribute("scope"),
    }));
    expect(headers.every((header) => header.scope === "col")).toBe(true);
    expect(headers.map((header) => header.text)).toEqual([
      "Ticket",
      "Centre",
      "Service type",
      "Engineer",
      "Status",
      "Created (IST)",
      "Equipment",
      "Verification",
    ]);
    expect(
      container.querySelector<HTMLAnchorElement>(
        `a[href="/tickets/${TICKET_ID}"]`,
      )?.textContent,
    ).toBe("TKT-100");
    expect(
      container.querySelector<HTMLAnchorElement>(
        `a[href="/centres/${CENTRE_ID}"]`,
      )?.textContent,
    ).toBe("Shree Diagnostics");
    const createdCell = container.querySelector<HTMLElement>(
      'td[data-label="Created"]',
    );
    expect(createdCell?.querySelector("time")?.getAttribute("title")).toContain(
      "UTC:",
    );
    expect(createdCell?.textContent).toContain("2 Dec 2026");
    expect(container.querySelector('td[data-label="Status"]')?.textContent).toContain(
      "Completed",
    );

    expect(pageText).toContain("Totals by status");
    expect(pageText).toContain("1 visit matching the filters and your scope");
    expect(pageText).toContain("Page 1 of 1 · showing 1–1 of 1 row");
  });

  it("shows report tabs in the filter panel, UTC date labels, export buttons and scope/date/export-cap note", async () => {
    await renderPage({
      tab: "visits",
      date_from: "2026-12-01",
      date_to: "2026-12-07",
    });
    const panel = container.querySelector(".report-filter-panel") as HTMLElement;
    const tabs = Array.from(panel.querySelectorAll(".report-tabs a")).map(
      (link) => link.textContent?.trim(),
    );
    expect(tabs).toEqual(["Visits", "Materials", "Teams"]);
    expect(
      panel.querySelector('.report-tabs a[aria-current="page"]')?.textContent?.trim(),
    ).toBe("Visits");
    const labels = Array.from(panel.querySelectorAll("label")).map((label) =>
      label.textContent?.trim(),
    );
    expect(labels).toContain("From date (UTC)");
    expect(labels).toContain("To date (UTC)");
    expect(labels).toContain("District");
    expect(labels).toContain("Status");
    expect(
      Array.from(panel.querySelectorAll(".report-export-bar a")).map((link) =>
        link.textContent?.trim(),
      ),
    ).toEqual(["Export CSV", "Export JSON"]);
    const scope = container.querySelector(".report-scope-note.banner-info");
    expect(scope).not.toBeNull();
    expect(scope?.textContent).toContain("Dates filter by UTC calendar day");
    expect(scope?.textContent).toContain("timestamps are shown in IST");
    expect(scope?.textContent).toContain(
      "Exports follow the same scope and filters (CSV / JSON, capped at 10,000 rows).",
    );
    expect(container.textContent).toContain(
      "1 row shown · no on-screen totals (export for summaries)",
    );
  });

  it("switches tabs carrying only the shared date range", async () => {
    await renderPage({
      tab: "visits",
      date_from: "2026-12-01",
      date_to: "2026-12-07",
      status: "completed",
      district: "Pune",
    });
    const materialsLink = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(".report-tabs a"),
    ).find((link) => link.textContent?.trim() === "Materials");
    expect(materialsLink?.getAttribute("href")).toBe(
      "/reports?tab=materials&date_from=2026-12-01&date_to=2026-12-07",
    );
    const visitsLink = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(".report-tabs a"),
    ).find((link) => link.textContent?.trim() === "Visits");
    expect(visitsLink?.getAttribute("aria-current")).toBe("page");
  });

  it("shows inline errors for cross-tab status instead of calling the API or rendering a raw backend string", async () => {
    await renderPage({
      tab: "materials",
      status: "completed",
      centre_id: CENTRE_ID,
    });
    expect(mocks.apiGet).toHaveBeenCalledTimes(1);
    expect(String(mocks.apiGet.mock.calls[0]?.[0])).toBe("/v1/reports/options");
    expect(reportCall("materials")).toBeUndefined();

    const pageText = text();
    expect(pageText).toContain("Some filters are not valid.");
    expect(pageText).toContain(
      "Status 'completed' is not valid for material transactions.",
    );
    expect(pageText).not.toContain("Unknown status.");
    expect(pageText).not.toContain("No rows match these filters.");
    expect(container.querySelector(".page-meta")).toBeNull();
    const statusSelect =
      container.querySelector<HTMLSelectElement>("#report-status");
    expect(statusSelect?.value).toBe("completed");
    expect(statusSelect?.textContent).toContain("completed (not valid here)");
    expect(
      container.querySelector<HTMLButtonElement>(
        ".report-export-bar button[disabled]",
      ),
    ).not.toBeNull();
    expect(container.querySelector(".report-export-bar a")).toBeNull();

    const clearButton = container.querySelector<HTMLButtonElement>(
      "#report-status-error button.report-clear-field",
    );
    expect(clearButton).not.toBeNull();
    await act(async () => {
      clearButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(mocks.push).toHaveBeenCalledWith(
      `/reports?tab=materials&centre_id=${CENTRE_ID}`,
    );
  });

  it("rejects reversed dates inline with a clear action and no empty-result message", async () => {
    await renderPage({
      tab: "visits",
      date_from: "2026-12-10",
      date_to: "2026-12-01",
    });
    expect(reportCall("visits")).toBeUndefined();
    const pageText = text();
    expect(pageText).toContain("From date must be on or before To date.");
    expect(pageText).not.toContain("No rows match these filters.");
    expect(pageText).not.toContain("No report data in this period.");
    expect(container.querySelector(".page-meta")).toBeNull();
    const fromInput = container.querySelector<HTMLInputElement>("#date_from");
    expect(fromInput?.getAttribute("aria-invalid")).toBe("true");
    expect(fromInput?.getAttribute("aria-describedby")).toContain(
      "report-date-range-error",
    );
    const clearDates = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        "#report-date-range-error button",
      ),
    ).find((button) => button.textContent?.trim() === "Clear dates");
    expect(clearDates).not.toBeNull();
    await act(async () => {
      clearDates?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(mocks.push).toHaveBeenCalledWith("/reports?tab=visits");
  });

  it("renders materials attribution as Recorded by and unit-grouped totals without adding unlike units", async () => {
    await renderPage({ tab: "materials" });
    const pageText = text();
    const headers = Array.from(container.querySelectorAll("thead th")).map(
      (th) => th.textContent?.trim(),
    );
    expect(headers).toContain("Recorded by");
    expect(headers).not.toContain("Engineer");
    expect(pageText).toContain("Quantity totals by unit");
    expect(pageText).toContain("1.5 pcs");
    expect(pageText).toContain("2 box");
    expect(pageText).not.toContain("3.5");
    expect(pageText).toContain(
      "quantities are grouped by unit and never added across units",
    );
    expect(pageText).toContain(
      "Export includes an additional column not shown on screen: Approved at.",
    );
    const ticketLinks = Array.from(
      container.querySelectorAll<HTMLAnchorElement>('a[href^="/tickets/"]'),
    );
    expect(ticketLinks).toHaveLength(1);
    expect(
      container.querySelector('td[data-label="Material"]')?.textContent,
    ).toContain("CT filter · FILTER-01");
    expect(container.querySelectorAll('a[href^="/inventory/"]')).toHaveLength(
      0,
    );
    expect(
      container.querySelector<HTMLAnchorElement>(
        `a[href="/centres/${CENTRE_ID}"]`,
      )?.textContent,
    ).toBe("Shree Diagnostics");
    expect(container.querySelectorAll('a[href^="/no-access"]')).toHaveLength(0);
    const ticketCells = Array.from(
      container.querySelectorAll('td[data-label="Ticket"]'),
    );
    expect(ticketCells[1]?.textContent).toContain("Supplier receipt");
    expect(ticketCells[1]?.textContent).not.toBe("—");
    const labels = Array.from(container.querySelectorAll(".field label")).map(
      (label) => label.textContent?.trim(),
    );
    expect(labels).toContain("Recorded by");
    expect(labels).not.toContain("Engineer");
  });

  it("renders role-aware material, transaction and centre drill-downs for inventory_user without ticket dead-ends", async () => {
    mocks.session.roles = ["inventory_user"];
    await renderPage({ tab: "materials" });
    expect(container.querySelector('a[href^="/tickets/"]')).toBeNull();
    expect(
      container.querySelector<HTMLAnchorElement>(
        `a[href="/centres/${CENTRE_ID}"]`,
      )?.textContent,
    ).toBe("Shree Diagnostics");
    const materialLinks = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(
        'a[href^="/inventory/materials/"]',
      ),
    );
    expect(materialLinks).toHaveLength(2);
    expect(
      materialLinks.every(
        (link) => link.getAttribute("href") === `/inventory/materials/${MATERIAL_ID}`,
      ),
    ).toBe(true);
    expect(materialLinks[0]?.textContent).toBe("CT filter · FILTER-01");
    expect(
      container.querySelector<HTMLAnchorElement>(
        `a[href="/inventory/${materialRows[0].transaction_id}"]`,
      )?.textContent,
    ).toBe("View transaction");
    expect(
      container.querySelector<HTMLAnchorElement>(
        `a[href="/inventory/${materialRows[1].transaction_id}"]`,
      )?.textContent,
    ).toBe("Supplier receipt");
    expect(container.querySelectorAll('a[href^="/no-access"]')).toHaveLength(0);

    await renderPage({ tab: "visits" });
    expect(container.querySelector('a[href^="/tickets/"]')).toBeNull();
    expect(
      container.querySelector<HTMLAnchorElement>(
        `a[href="/centres/${CENTRE_ID}"]`,
      )?.textContent,
    ).toBe("Shree Diagnostics");
    expect(container.querySelector('td[data-label="Ticket"]')?.textContent).toContain(
      "TKT-100",
    );
    expect(container.querySelectorAll('a[href^="/no-access"]')).toHaveLength(0);
  });

  it("links inventory drill-downs for master_data_admin and all links for system_admin while keeping unauthorized tickets plain", async () => {
    mocks.session.roles = ["master_data_admin"];
    await renderPage({ tab: "materials" });
    expect(container.querySelector('a[href^="/tickets/"]')).toBeNull();
    expect(
      container.querySelector(`a[href="/centres/${CENTRE_ID}"]`),
    ).not.toBeNull();
    expect(
      container.querySelector(`a[href="/inventory/materials/${MATERIAL_ID}"]`),
    ).not.toBeNull();
    expect(
      container.querySelector(
        `a[href="/inventory/${materialRows[0].transaction_id}"]`,
      ),
    ).not.toBeNull();
    expect(container.querySelector('td[data-label="Ticket"]')?.textContent).toContain(
      "TKT-200",
    );
    expect(container.querySelectorAll('a[href^="/no-access"]')).toHaveLength(0);

    mocks.session.roles = ["system_admin"];
    await renderPage({ tab: "materials" });
    expect(
      container.querySelector(`a[href="/tickets/${TICKET_ID}"]`),
    ).not.toBeNull();
    expect(
      container.querySelector(`a[href="/inventory/materials/${MATERIAL_ID}"]`),
    ).not.toBeNull();
    expect(
      container.querySelector(
        `a[href="/inventory/${materialRows[0].transaction_id}"]`,
      ),
    ).not.toBeNull();
    expect(
      container.querySelector(`a[href="/centres/${CENTRE_ID}"]`),
    ).not.toBeNull();
    expect(container.querySelectorAll('a[href^="/no-access"]')).toHaveLength(0);
  });

  it("shows cycle-count trace code and reason, linking only for inventory roles (MDA-247)", async () => {
    const countId = "99999999-9999-4999-8999-999999999999";
    const traceRow = {
      ...materialRows[0],
      transaction_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      transaction_type: "adjustment",
      quantity: -1,
      reason: "Cycle count CC-2026-01 variance",
      count_session_id: countId,
      count_code: "CC-2026-01",
    };
    mocks.session.roles = ["inventory_user"];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/reports/options") return options;
      if (path.startsWith("/v1/reports/materials?")) {
        return {
          items: [traceRow],
          next_cursor: null,
          total_count: 1,
          quantity_totals: [
            { unit: "pcs", transaction_type: "adjustment", quantity: -1 },
          ],
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ tab: "materials" });
    const headers = Array.from(container.querySelectorAll("thead th")).map(
      (th) => th.textContent?.trim(),
    );
    expect(headers).toContain("Cycle count");
    expect(headers).toContain("Reason");
    const countLink = container.querySelector<HTMLAnchorElement>(
      `a[href="/inventory/cycle-counts/${countId}"]`,
    );
    expect(countLink?.textContent?.trim()).toBe("CC-2026-01");
    expect(text()).toContain("Cycle count CC-2026-01 variance");

    // Reporting managers see the trace code/reason as text without a link
    // to a cycle-count page their role cannot open.
    mocks.session.roles = ["reporting_manager"];
    await renderPage({ tab: "materials" });
    expect(
      container.querySelector(
        `a[href="/inventory/cycle-counts/${countId}"]`,
      ),
    ).toBeNull();
    expect(container.querySelector('td[data-label="Cycle count"]')?.textContent?.trim()).toBe(
      "CC-2026-01",
    );
    expect(text()).toContain("Cycle count CC-2026-01 variance");
  });

  it("hides ticket links for roles that cannot open tickets", async () => {
    mocks.session.roles = ["inventory_user"];
    await renderPage({ tab: "materials" });
    expect(container.querySelector('a[href^="/tickets/"]')).toBeNull();
    expect(text()).toContain("all material transactions");
    expect(text()).toContain("visits you recorded");
    expect(text()).toContain("TKT-200");
  });

  it("offers distinct actionable empty states for no data, date-only and filtered results", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/reports/options") return options;
      if (path.startsWith("/v1/reports/visits?")) {
        return {
          items: [],
          next_cursor: null,
          total_count: 0,
          status_counts: {},
        };
      }
      throw new Error(`unexpected ${path}`);
    });

    await renderPage({ tab: "visits" });
    expect(text()).toContain("No report data yet");
    expect(text()).not.toContain("No rows match these filters.");

    await renderPage({ tab: "visits", date_from: "2026-12-01" });
    expect(text()).toContain("No report data in this period.");
    expect(
      Array.from(container.querySelectorAll("a"))
        .find((link) => link.textContent?.trim() === "Show all time")
        ?.getAttribute("href"),
    ).toBe("/reports?tab=visits");

    await renderPage({
      tab: "visits",
      date_from: "2026-12-01",
      status: "completed",
    });
    const filteredText = text();
    expect(filteredText).toContain("No rows match these filters.");
    expect(filteredText).toContain("Try removing a filter or widening the date range.");
    expect(
      Array.from(container.querySelectorAll("a"))
        .find((link) => link.textContent?.trim() === "Widen dates (all time)")
        ?.getAttribute("href"),
    ).toBe("/reports?tab=visits&status=completed");
  });

  it("shows a friendly error without the raw backend string or row-count meta", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/reports/options") return options;
      throw new Error("Unknown status. Internal SQL detail");
    });
    await renderPage({ tab: "visits", status: "completed" });
    const pageText = text();
    expect(pageText).toContain(
      "The report could not load. Check your connection or clear filters and try again.",
    );
    expect(pageText).not.toContain("Unknown status");
    expect(pageText).not.toContain("Internal SQL detail");
    expect(container.querySelector(".page-meta")).toBeNull();
    expect(pageText).not.toContain("No rows match these filters.");
    expect(container.querySelector("table.report-table")).toBeNull();
  });

  it("uses a cursor trail for Previous/Next paging with explicit page range and count", async () => {
    const cursorOne = Buffer.from("cursor-one").toString("base64url");
    const cursorTwo = Buffer.from("cursor-two").toString("base64url");
    const trail = Buffer.from(JSON.stringify([cursorOne]), "utf8").toString(
      "base64url",
    );
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/reports/options") return options;
      if (path.startsWith("/v1/reports/visits?")) {
        return {
          items: [visitRow],
          next_cursor: cursorTwo,
          total_count: 150,
          status_counts: { completed: 150 },
        };
      }
      throw new Error(`unexpected ${path}`);
    });
    await renderPage({ tab: "visits", status: "completed", trail });
    const callPath = String(reportCall("visits")?.[0]);
    expect(callPath).toContain(`cursor=${cursorOne}`);
    expect(callPath).toContain("limit=100");
    const pageText = text();
    expect(pageText).toContain("Page 2 of 2");
    expect(pageText).toContain("of 150 rows");
    const links = Array.from(container.querySelectorAll<HTMLAnchorElement>(".report-pager a"));
    const prev = links.find((link) => link.textContent?.includes("Previous page"));
    const next = links.find((link) => link.textContent?.includes("Next page"));
    expect(prev?.getAttribute("href")).toBe(
      "/reports?tab=visits&status=completed",
    );
    const nextUrl = new URL(next?.getAttribute("href") ?? "", "http://local");
    expect(decodeReportTrail(nextUrl.searchParams.get("trail"))).toEqual([
      cursorOne,
      cursorTwo,
    ]);
    expect(nextUrl.searchParams.get("status")).toBe("completed");
  });
});


describe("reports material scope documentation (MDA-251)", () => {
  it("documents inventory-wide exclusions for reporting managers and not for inventory users", async () => {
    mocks.session.roles = ["reporting_manager"];
    await renderPage({ tab: "materials" });
    expect(text()).toContain(
      "material transactions you or your team recorded",
    );
    expect(text()).toContain(
      "inventory-wide supplier receipts, stock transfers and cycle-count adjustments submitted by other inventory users are excluded",
    );
    expect(text()).toContain("use an inventory role to view them");
    // Cycle count trace cells remain plain text for RM (no count page link).
    expect(container.querySelector('a[href^="/inventory/cycle-counts/"]')).toBeNull();

    mocks.session.roles = ["inventory_user"];
    await renderPage({ tab: "materials" });
    expect(text()).toContain("all material transactions");
    expect(text()).not.toContain("inventory-wide supplier receipts");
  });

  it("explains the exclusion in the reporting-manager materials empty state", async () => {
    mocks.session.roles = ["reporting_manager"];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/reports/options") return options;
      if (path.startsWith("/v1/reports/materials?")) {
        return {
          items: [],
          next_cursor: null,
          total_count: 0,
          quantity_totals: [],
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ tab: "materials" });
    expect(text()).toContain("No report data yet");
    expect(text()).toContain(
      "Inventory-wide supplier receipts, stock transfers and cycle-count adjustments recorded by other inventory users are excluded",
    );
    expect(text()).toContain("use an inventory role to view them");
  });
});

describe("reports scope labels and role-aware drill-down explanations (MDA-284)", () => {
  it("shows API scope metadata and keeps ticket links for reporting managers", async () => {
    mocks.session.roles = ["reporting_manager"];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/reports/options") return options;
      if (path.startsWith("/v1/reports/visits?")) {
        return {
          items: [visitRow],
          next_cursor: null,
          total_count: 1,
          status_counts: { completed: 1 },
          scope: {
            code: "managed_team",
            label: "Your records, managed tickets and team visits",
          },
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ tab: "visits" });
    const pageText = text();
    expect(pageText).toContain(
      "Visits scope: Your records, managed tickets and team visits.",
    );
    expect(
      container.querySelector(
        `.report-active-scope[data-scope="managed_team"]`,
      ),
    ).not.toBeNull();
    expect(
      container.querySelector<HTMLAnchorElement>(
        `a[href="/tickets/${TICKET_ID}"]`,
      )?.textContent,
    ).toBe("TKT-100");
    expect(container.querySelector(".report-ticket-links-note")).toBeNull();
  });

  it("falls back to role-derived scope labels when API metadata is absent", async () => {
    mocks.session.roles = ["reporting_manager"];
    await renderPage({ tab: "visits" });
    expect(text()).toContain(
      "Visits scope: Your records, managed tickets and team visits.",
    );
  });

  it("explains unavailable ticket drill-down for master_data_admin instead of linking", async () => {
    mocks.session.roles = ["master_data_admin"];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/reports/options") return options;
      if (path.startsWith("/v1/reports/visits?")) {
        return {
          items: [visitRow],
          next_cursor: null,
          total_count: 1,
          status_counts: { completed: 1 },
          scope: { code: "all", label: "All centres" },
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ tab: "visits" });
    const pageText = text();
    expect(pageText).toContain("Visits scope: All centres.");
    expect(
      container.querySelector(`a[href="/tickets/${TICKET_ID}"]`),
    ).toBeNull();
    const note = container.querySelector(".report-ticket-links-note");
    expect(note?.getAttribute("role")).toBe("note");
    expect(note?.textContent).toContain(
      "Tickets are not available for your role.",
    );
    expect(pageText).toContain("TKT-100");
  });

  it("explains inventory_user visits asymmetry and offers a Materials switch", async () => {
    mocks.session.roles = ["inventory_user"];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/reports/options") return options;
      if (path.startsWith("/v1/reports/visits?")) {
        return {
          items: [],
          next_cursor: null,
          total_count: 0,
          status_counts: {},
          scope: { code: "own", label: "Your records" },
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({
      tab: "visits",
      date_from: "2026-12-01",
      date_to: "2026-12-07",
    });
    const pageText = text();
    expect(pageText).toContain("Visits scope: Your records.");
    expect(pageText).toContain("No visits recorded by you in this period.");
    expect(pageText).toContain(
      "Inventory User visits reports show only tickets you recorded yourself.",
    );
    const switchLink = Array.from(
      container.querySelectorAll<HTMLAnchorElement>("a"),
    ).find((link) => link.textContent?.trim() === "View material transactions");
    expect(switchLink?.getAttribute("href")).toBe(
      "/reports?tab=materials&date_from=2026-12-01&date_to=2026-12-07",
    );

    await renderPage({ tab: "visits" });
    expect(text()).toContain("No visits recorded by you");
    const defaultSwitchLink = Array.from(
      container.querySelectorAll<HTMLAnchorElement>("a"),
    ).find((link) => link.textContent?.trim() === "View material transactions");
    expect(defaultSwitchLink?.getAttribute("href")).toBe(
      "/reports?tab=materials",
    );
  });

  it("renders the Teams tab for report-viewing roles with structured manager roles and reportees", async () => {
    mocks.session.roles = ["reporting_manager"];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/reports/teams?")) {
        return defaultApi(path);
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ tab: "teams" });
    const pageText = text();
    expect(pageText).toContain("Teams scope: All teams.");
    expect(pageText).toContain("Teams overview");
    expect(container.querySelector(".meta-label")?.textContent?.trim()).toBe(
      "teams (all pages)",
    );
    expect(pageText).toContain("Reportee memberships");
    expect(pageText).toContain("Unique reportees");
    expect(pageText).toContain("North Zone");
    expect(pageText).toContain("Meera Joshi");
    expect(pageText).toContain("Reporting manager");
    expect(pageText).toContain("Master data admin");
    expect(pageText).toContain("Rahul Sharma");
    expect(pageText).toContain("Field visitor");
    expect(pageText).toContain("No manager assigned");
    expect(pageText).toContain("No reportees");
    expect(pageText).toContain("Page 1 of 1 · showing 1–2 of 2 teams");
    const headerBadges = Array.from(
      container.querySelectorAll(".team-accordion-manager .role-badge"),
    ).map((badge) => badge.textContent?.trim());
    expect(headerBadges).toEqual(["Reporting manager", "Master data admin"]);
    expect(pageText).not.toContain("reporting_manager");
    expect(pageText).not.toContain("dated filenames");
    expect(pageText).toContain("teams.csv");
    expect(pageText).toContain("teams.json");
    expect(pageText).toContain("no date stamp");
    expect(pageText).toContain("flattened rows");
    const teamHeaders = Array.from(
      container.querySelectorAll(".team-reportee-table thead th"),
    ).map((header) => header.textContent?.trim());
    expect(teamHeaders).toEqual(["Reportee", "Roles", "Status", "Other teams"]);
    expect(pageText).not.toContain("EMP-9");
    expect(pageText).not.toContain("EMP-1");
    expect(pageText).not.toContain("+919812345678");
    // Report-viewing roles see all report tabs; non-viewers are gated above.
    const tabs = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(".report-tabs a"),
    ).map((link) => link.textContent?.trim());
    expect(tabs).toEqual(["Visits", "Materials", "Teams"]);
    // Default expand state opens teams when there are three or fewer.
    expect(container.querySelector(".team-reportee-table")).not.toBeNull();
    // Teams filters do not show the visit/material date range.
    expect(container.querySelector("#date_from")).toBeNull();
    // Teams export proxy links preserve allow-listed filters only.
    const exportLinks = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(".report-export-bar a"),
    ).map((link) => link.getAttribute("href"));
    expect(exportLinks).toEqual([
      "/api/exports/teams?format=csv",
      "/api/exports/teams?format=json",
    ]);
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/reports/teams?limit=100",
      "+919812345678",
    );
  });

  it("preserves Teams open state across paging, tab, chip, clear and filter links", async () => {
    const cursorOne = Buffer.from("cursor-one").toString("base64url");
    const cursorTwo = Buffer.from("cursor-two").toString("base64url");
    const trail = Buffer.from(JSON.stringify([cursorOne]), "utf8").toString(
      "base64url",
    );
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/reports/teams?")) {
        const base = await defaultApi(path);
        return { ...base, next_cursor: cursorTwo, total_count: 150 };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({
      tab: "teams",
      q: "north",
      sort: "team_name",
      order: "asc",
      trail,
      expanded: "all",
    });
    const teamCall = mocks.apiGet.mock.calls.find(([path]) =>
      String(path).startsWith("/v1/reports/teams?"),
    );
    expect(String(teamCall?.[0])).toBe(
      `/v1/reports/teams?q=north&sort=team_name&order=asc&cursor=${cursorOne}&limit=100`,
    );
    const pagerLinks = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(".report-pager a"),
    );
    const prev = pagerLinks.find((link) =>
      link.textContent?.includes("Previous page"),
    );
    const next = pagerLinks.find((link) =>
      link.textContent?.includes("Next page"),
    );
    expect(prev?.getAttribute("href")).toBe(
      "/reports?tab=teams&q=north&sort=team_name&order=asc&expanded=all",
    );
    const nextUrl = new URL(next?.getAttribute("href") ?? "", "http://local");
    expect(decodeReportTrail(nextUrl.searchParams.get("trail"))).toEqual([
      cursorOne,
      cursorTwo,
    ]);
    expect(nextUrl.searchParams.get("expanded")).toBe("all");
    expect(text()).toContain("Page 2 of 2 · showing 101–102 of 150 teams");

    const chip = container.querySelector<HTMLAnchorElement>(".filter-chip");
    expect(chip?.getAttribute("href")).toBe(
      "/reports?tab=teams&sort=team_name&order=asc&expanded=all",
    );
    const clearAll = Array.from(
      container.querySelectorAll<HTMLAnchorElement>("a"),
    ).find((link) => link.textContent?.trim() === "Clear all filters");
    expect(clearAll?.getAttribute("href")).toBe(
      "/reports?tab=teams&expanded=all",
    );
    const teamsTab = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(".report-tabs a"),
    ).find((link) => link.textContent?.trim() === "Teams");
    expect(teamsTab?.getAttribute("href")).toBe(
      "/reports?tab=teams&expanded=all",
    );
  });

  it("resets legacy cursor paging on Teams sort while preserving explicit open ids", async () => {
    await renderPage({
      tab: "teams",
      q: "north",
      cursor: "legacy-cursor",
      open: TEAM_ID,
    });
    const teamCall = mocks.apiGet.mock.calls.find(([path]) =>
      String(path).startsWith("/v1/reports/teams?"),
    );
    expect(String(teamCall?.[0])).toBe(
      "/v1/reports/teams?q=north&cursor=legacy-cursor&limit=100",
    );
    const sortSelect =
      container.querySelector<HTMLSelectElement>("#team-report-sort");
    expect(sortSelect).not.toBeNull();
    await act(async () => {
      if (sortSelect) {
        sortSelect.value = "reportee_count";
        sortSelect.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    expect(mocks.push).toHaveBeenCalledWith(
      `/reports?tab=teams&q=north&sort=reportee_count&order=asc&open=${TEAM_ID}`,
    );
  });

  it("keeps Teams open state when clearing an invalid filter and treats open= as explicitly collapsed", async () => {
    await renderPage({
      tab: "teams",
      q: "x".repeat(201),
      expanded: "all",
    });
    expect(container.querySelector('input[name="expanded"]')?.getAttribute("value")).toBe(
      "all",
    );
    const clearButton = container.querySelector<HTMLButtonElement>(
      "#report-q-error button.report-clear-field",
    );
    expect(clearButton).not.toBeNull();
    await act(async () => {
      clearButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(mocks.push).toHaveBeenCalledWith(
      "/reports?tab=teams&expanded=all",
    );

    await renderPage({ tab: "teams", open: "" });
    expect(container.querySelector(".team-reportee-table")).toBeNull();
    expect(
      container.querySelectorAll(".team-accordion-toggle").length,
    ).toBeGreaterThan(0);
    expect(
      Array.from(
        container.querySelectorAll<HTMLButtonElement>(".team-accordion-toggle"),
      ).every((button) => button.getAttribute("aria-expanded") === "false"),
    ).toBe(true);
  });

  it("uses singular team copy in the header and pager when one team matches", async () => {
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path.startsWith("/v1/reports/teams?")) {
        const base = (await defaultApi(path)) as {
          items: unknown[];
          [key: string]: unknown;
        };
        return {
          ...base,
          items: [base.items[0]],
          total_count: 1,
          summary: {
            team_count: 1,
            managed_count: 1,
            unmanaged_count: 0,
            reportee_count: 1,
            unique_reportee_count: 1,
            warning_count: 0,
          },
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ tab: "teams" });
    expect(container.querySelector(".meta-label")?.textContent?.trim()).toBe(
      "team (all pages)",
    );
    expect(text()).not.toContain("1 teams");
    expect(text()).toContain("Page 1 of 1 · showing 1–1 of 1 team");
    expect(text()).not.toContain("of 1 teams");
  });

  it("shows all-materials scope and unavailable ticket links for inventory_user materials", async () => {
    mocks.session.roles = ["inventory_user"];
    mocks.apiGet.mockImplementation(async (path: string) => {
      if (path === "/v1/reports/options") return options;
      if (path.startsWith("/v1/reports/materials?")) {
        return {
          items: materialRows,
          next_cursor: null,
          total_count: 2,
          quantity_totals: [
            { unit: "box", transaction_type: "received", quantity: 2 },
            { unit: "pcs", transaction_type: "used", quantity: 1.5 },
          ],
          scope: { code: "all", label: "All material transactions" },
        };
      }
      throw new Error(`unexpected apiGet ${path}`);
    });
    await renderPage({ tab: "materials" });
    const pageText = text();
    expect(pageText).toContain("Materials scope: All material transactions.");
    expect(
      container.querySelector(
        `.report-active-scope[data-scope="all"]`,
      ),
    ).not.toBeNull();
    expect(
      container.querySelector(`a[href="/tickets/${TICKET_ID}"]`),
    ).toBeNull();
    expect(
      container.querySelector(".report-ticket-links-note")?.textContent,
    ).toContain("Tickets are not available for your role.");
  });
});

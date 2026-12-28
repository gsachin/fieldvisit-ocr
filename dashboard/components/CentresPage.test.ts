// @vitest-environment jsdom

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  roles: ["master_data_admin"],
}));

vi.mock("@/infrastructure/api", () => ({
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  CENTRE_ROLES: ["inventory_user", "master_data_admin", "system_admin", "reporting_manager"],
  APPROVER_ROLES: ["reporting_manager", "master_data_admin", "system_admin"],
  MASTER_DATA_ROLES: ["master_data_admin", "system_admin"],
  hasRole: (session: { roles: string[] }, allowed: string[]) =>
    session.roles.some((role) => allowed.includes(role)),
  requireRole: async () => ({
    userId: "user-1",
    name: "Centre Admin",
    phone: "+919700000001",
    roles: mocks.roles,
  }),
}));

import CentresPage from "../app/(app)/centres/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.roles = ["master_data_admin"];
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderPage(params: Record<string, string>) {
  const element = (await CentresPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => root.render(element));
}

describe("approved centres cursor paging", () => {
  it("forwards cursor and search to the API", async () => {
    mocks.apiGet.mockResolvedValue({ items: [], next_cursor: null });

    await renderPage({ q: "Anita", cursor: "cursor-2" });

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/centres?limit=100&status=active&q=Anita&cursor=cursor-2",
      "+919700000001",
    );
  });

  it("renders a preserved-search More centres link and resets to newest", async () => {
    mocks.apiGet.mockResolvedValue({
      items: [
        {
          id: "centre-1",
          centre_name: "Anita Diagnostic Centre",
          centre_code: "ADC-1",
          owner_name: null,
          contact_name: null,
          phones: ["+919876543210"],
          services: ["X-ray"],
          working_hours: null,
          status: "active",
          version: 1,
          latitude: null,
          longitude: null,
          address: {
            id: "address-1",
            line1: "Main Road",
            line2: null,
            locality: null,
            district: "Pune",
            state: "Maharashtra",
            pin: "411001",
            post_office: null,
            post_office_name: null,
            latitude: null,
            longitude: null,
            verification_status: "unverified",
          },
          approved_at: "2026-12-01T10:00:00Z",
          updated_at: "2026-12-02T10:00:00Z",
        },
      ],
      next_cursor: "cursor-next",
    });

    await renderPage({ q: "Anita" });

    const more = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "More centres",
    );
    expect(more?.getAttribute("href")).toBe(
      "/centres?q=Anita&cursor=cursor-next&page=2",
    );

    const clear = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Clear filters",
    );
    expect(clear?.getAttribute("href")).toBe("/centres");
  });

  it("shows the filtered total and range under search instead of calling the page count active", async () => {
    mocks.apiGet.mockResolvedValue({
      items: [
        {
          id: "centre-1",
          centre_name: "Anita Diagnostic Centre",
          centre_code: "ADC-1",
          owner_name: null,
          contact_name: null,
          phones: [],
          services: ["X-ray"],
          working_hours: null,
          status: "active",
          version: 1,
          latitude: null,
          longitude: null,
          address: {
            id: "address-1",
            line1: "Main Road",
            line2: null,
            locality: null,
            district: "Pune",
            state: "Maharashtra",
            pin: "411001",
            post_office: null,
            post_office_name: null,
            latitude: null,
            longitude: null,
            verification_status: "unverified",
          },
          approved_at: "2026-12-01T10:00:00Z",
          updated_at: "2026-12-02T10:00:00Z",
        },
      ],
      next_cursor: null,
      total_count: 1,
    });

    await renderPage({ q: "Anita", sort: "name_asc" });

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/centres?limit=100&status=active&q=Anita&sort=name_asc",
      "+919700000001",
    );
    const text = container.textContent ?? "";
    expect(text).toContain("1–1 of 1 matching centre");
    expect(text).not.toContain("1 active");
    const select = container.querySelector<HTMLSelectElement>(
      "select[name='sort']",
    );
    expect(select?.value).toBe("name_asc");
  });

  it("shows count unavailable on load failure and never 0 active", async () => {
    mocks.apiGet.mockRejectedValue(new Error("Centre API unavailable"));

    await renderPage({ q: "Anita", cursor: "cursor-2", page: "2" });

    const text = container.textContent ?? "";
    expect(text).toContain("count unavailable");
    expect(text).toContain("Centre API unavailable");
    expect(text).not.toContain("0 active");
    expect(text).not.toContain("0 matching");
  });

  it("preserves sort and page in More centres and renders the Updated freshness column", async () => {
    mocks.apiGet.mockResolvedValue({
      items: [
        {
          id: "centre-1",
          centre_name: "Anita Diagnostic Centre",
          centre_code: "ADC-1",
          owner_name: null,
          contact_name: null,
          phones: [],
          services: ["X-ray"],
          working_hours: null,
          status: "active",
          version: 1,
          latitude: null,
          longitude: null,
          address: {
            id: "address-1",
            line1: "Main Road",
            line2: null,
            locality: null,
            district: "Pune",
            state: "Maharashtra",
            pin: "411001",
            post_office: null,
            post_office_name: null,
            latitude: null,
            longitude: null,
            verification_status: "unverified",
          },
          approved_at: "2026-12-01T10:00:00Z",
          updated_at: "2026-12-02T10:00:00Z",
        },
      ],
      next_cursor: "cursor-next",
      total_count: 250,
    });

    await renderPage({
      sort: "updated",
      page: "2",
      cursor: "cursor-current",
    });

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/centres?limit=100&status=active&sort=updated&cursor=cursor-current",
      "+919700000001",
    );
    const text = container.textContent ?? "";
    expect(text).toContain("101–101 of 250 active centres");
    expect(text).toContain("Updated");
    const more = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "More centres",
    );
    expect(more?.getAttribute("href")).toBe(
      "/centres?sort=updated&cursor=cursor-next&page=3",
    );
  });

  it("renders persistent labelled filters and preserves q/district/pin/status/sort in API and paging links", async () => {
    mocks.apiGet.mockResolvedValue({
      items: [],
      next_cursor: "cursor-next",
      total_count: 3,
    });
    await renderPage({
      q: "Diagnostics",
      district: "Pune",
      pin: "411001",
      status: "inactive",
      sort: "updated",
      cursor: "cursor-current",
      page: "2",
    });
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/centres?limit=100&status=inactive&q=Diagnostics&district=Pune&pin=411001&sort=updated&cursor=cursor-current",
      "+919700000001",
    );
    const labels = Array.from(
      container.querySelectorAll("form.centres-filters label"),
    ).map((label) => label.textContent?.trim());
    expect(labels).toEqual([
      "Centre name",
      "District",
      "PIN code",
      "Status",
      "Sort",
    ]);
    expect(
      (container.querySelector("#centre-q") as HTMLInputElement).value,
    ).toBe("Diagnostics");
    expect(
      (container.querySelector("#centre-status") as HTMLSelectElement).value,
    ).toBe("inactive");
    const more = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "More centres",
    );
    const moreUrl = new URL(more?.getAttribute("href") ?? "", "http://x");
    expect(moreUrl.pathname).toBe("/centres");
    expect(moreUrl.searchParams.get("q")).toBe("Diagnostics");
    expect(moreUrl.searchParams.get("district")).toBe("Pune");
    expect(moreUrl.searchParams.get("pin")).toBe("411001");
    expect(moreUrl.searchParams.get("status")).toBe("inactive");
    expect(moreUrl.searchParams.get("sort")).toBe("updated");
    expect(moreUrl.searchParams.get("cursor")).toBe("cursor-next");
    expect(moreUrl.searchParams.get("page")).toBe("3");
    expect(container.textContent).toContain(
      "No centres match these filters",
    );
    expect(
      container.querySelector('.empty[role="status"] a[href="/centres"]')
        ?.textContent,
    ).toBe("Clear filters");

    await renderPage({ status: "all", district: "Mumbai", pin: "400001" });
    expect(mocks.apiGet).toHaveBeenLastCalledWith(
      "/v1/centres?limit=100&status=&district=Mumbai&pin=400001",
      "+919700000001",
    );
    expect(container.textContent).toContain("Centre directory");
  });

  it("explains role scope, how centre records and versions work, and links to centre approvals", async () => {
    mocks.apiGet.mockResolvedValue({ items: [], next_cursor: null });
    mocks.roles = ["reporting_manager"];
    await renderPage({});
    expect(container.textContent).toContain(
      "Read-only centre directory for your role",
    );
    expect(container.textContent).toContain("How centre records work");
    expect(container.textContent).toContain("v1, v2");
    expect(container.textContent).toContain(
      "Approved column shows when the current version was approved (IST)",
    );
    expect(
      container.querySelector('a[href="/queue?status=pending"]')?.textContent,
    ).toContain("Centre approvals queue");
    expect(container.textContent).not.toContain(
      "You can propose corrections",
    );

    mocks.roles = ["inventory_user"];
    await renderPage({});
    expect(container.textContent).toContain(
      "Read-only centre directory for your role.",
    );
    expect(
      container.querySelector('a[href="/queue?status=pending"]'),
    ).toBeNull();

    mocks.roles = ["master_data_admin"];
    await renderPage({});
    expect(container.textContent).toContain(
      "You can open a centre and propose corrections",
    );
    expect(
      container.querySelector('a[href="/queue?status=pending"]'),
    ).not.toBeNull();
  });

  it("uses DataTable header sort buttons, forwards new sort values and preserves filters while resetting cursor/page", async () => {
    mocks.apiGet.mockResolvedValue({
      items: [
        {
          id: "centre-1",
          centre_name: "Anita Diagnostic Centre",
          centre_code: "ADC-1",
          owner_name: null,
          contact_name: null,
          phones: ["+919876543210"],
          services: ["X-ray"],
          working_hours: null,
          status: "active",
          version: 2,
          latitude: null,
          longitude: null,
          address: {
            id: "address-1",
            line1: "Main Road",
            line2: null,
            locality: null,
            district: "Pune",
            state: "Maharashtra",
            pin: "411001",
            post_office: null,
            post_office_name: null,
            latitude: null,
            longitude: null,
            verification_status: "unverified",
          },
          approved_at: "2026-12-01T10:00:00Z",
          updated_at: "2026-12-02T10:00:00Z",
        },
      ],
      next_cursor: "cursor-next",
      total_count: 3,
    });

    await renderPage({
      q: "Anita",
      district: "Pune",
      status: "inactive",
      sort: "district_desc",
      cursor: "cursor-current",
      page: "2",
    });

    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/centres?limit=100&status=inactive&q=Anita&district=Pune&sort=district_desc&cursor=cursor-current",
      "+919700000001",
    );
    const select = container.querySelector(
      "#centre-sort",
    ) as HTMLSelectElement;
    expect(select.value).toBe("district_desc");
    expect(select.selectedOptions[0]?.textContent).toBe("Column sort");

    const headers = Array.from(container.querySelectorAll("thead th"));
    const district = headers.find(
      (header) =>
        header.querySelector(".grid-head-label")?.textContent === "District",
    ) as HTMLTableCellElement;
    expect(district.getAttribute("aria-sort")).toBe("descending");
    const districtInputs = Object.fromEntries(
      Array.from(district.querySelectorAll("input")).map((input) => [
        input.name,
        input.value,
      ]),
    );
    expect(districtInputs).toEqual({
      q: "Anita",
      district: "Pune",
      status: "inactive",
      sort: "district_asc",
    });
    expect(districtInputs.cursor).toBeUndefined();
    expect(districtInputs.page).toBeUndefined();

    const centreHeader = headers.find(
      (header) =>
        header.querySelector(".grid-head-label")?.textContent === "Centre",
    ) as HTMLTableCellElement;
    expect(centreHeader.getAttribute("aria-sort")).toBe("none");
    const centreInputs = Object.fromEntries(
      Array.from(centreHeader.querySelectorAll("input")).map((input) => [
        input.name,
        input.value,
      ]),
    );
    expect(centreInputs.sort).toBe("name_asc");
    expect(headers[6]?.querySelector("button")).toBeNull();

    const more = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "More centres",
    );
    expect(more?.getAttribute("href")).toBe(
      "/centres?q=Anita&district=Pune&status=inactive&sort=district_desc&cursor=cursor-next&page=3",
    );
  });
});

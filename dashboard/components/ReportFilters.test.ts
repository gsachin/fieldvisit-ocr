// @vitest-environment jsdom
/**
 * G13 report filter form interactions: empty GET params are dropped on
 * submit, picker selections map labels to IDs, unmatched searches block
 * navigation with an inline error, field clear/shortcut links navigate with
 * sanitised params and reversed dates are rejected client-side.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

import { ReportFilters, type ReportFiltersProps } from "./ReportFilters";
import { reportDatePresets } from "@/lib/reports";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const CENTRE_ID = "22222222-2222-4222-8222-222222222222";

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
    {
      id: "33333333-3333-4333-8333-333333333333",
      name: "Rahul Sharma",
      employee_code: "EMP-1",
    },
  ],
  materials: [],
  models: [],
  service_types: [],
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.push.mockReset();
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

function baseProps(
  overrides: Partial<ReportFiltersProps> = {},
): ReportFiltersProps {
  return {
    tab: "visits",
    initialValues: {},
    options,
    fieldErrors: {},
    dateRangeError: null,
    activeChips: [],
    presets: reportDatePresets("visits", {}),
    clearAllHref: "/reports?tab=visits",
    exportHrefs: {
      csv: "/api/exports/visits?format=csv",
      json: "/api/exports/visits?format=json",
    },
    ...overrides,
  };
}

async function render(props: ReportFiltersProps) {
  await act(async () => {
    root.render(createElement(ReportFilters, props));
  });
}

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

async function submitForm() {
  const form = container.querySelector("form");
  expect(form).not.toBeNull();
  await act(async () => {
    form?.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });
}

describe("ReportFilters G13", () => {
  it("drops empty query parameters on submit and keeps non-empty filters", async () => {
    await render(
      baseProps({
        initialValues: {
          date_from: "2026-12-01",
          date_to: "",
          district: "",
          centre_id: "",
          status: "",
        },
      }),
    );
    await submitForm();
    expect(mocks.push).toHaveBeenCalledWith(
      "/reports?tab=visits&date_from=2026-12-01",
    );
  });

  it("maps a searchable picker label to its ID and submits the ID", async () => {
    await render(baseProps());
    const input = container.querySelector<HTMLInputElement>("#report-centre_id");
    expect(input).not.toBeNull();
    const datalistValues = Array.from(
      container.querySelectorAll("#report-centre_id-options option"),
    ).map((option) => option.getAttribute("value"));
    expect(datalistValues).toContain("Shree Diagnostics (CEN-1)");
    await act(async () => {
      setInputValue(input!, "Shree Diagnostics (CEN-1)");
    });
    const hidden = container.querySelector<HTMLInputElement>(
      'input[type="hidden"][name="centre_id"]',
    );
    expect(hidden?.value).toBe(CENTRE_ID);
    await submitForm();
    expect(mocks.push).toHaveBeenCalledWith(
      `/reports?tab=visits&centre_id=${CENTRE_ID}`,
    );
  });

  it("blocks unmatched picker searches with an inline error and no navigation", async () => {
    await render(baseProps());
    const input = container.querySelector<HTMLInputElement>("#report-centre_id");
    await act(async () => {
      setInputValue(input!, "Unknown clinic");
    });
    await submitForm();
    expect(mocks.push).not.toHaveBeenCalled();
    expect(container.textContent).toContain(
      "Choose an option from the search list or clear the search.",
    );
    expect(input?.getAttribute("aria-invalid")).toBe("true");
  });

  it("clears an invalid field through the inline Clear filter action", async () => {
    await render(
      baseProps({
        initialValues: { date_from: "2026-12-01", status: "completed" },
        fieldErrors: {
          status:
            "Status 'completed' is not valid for visits. Clear this filter or choose a listed status.",
        },
      }),
    );
    expect(container.textContent).toContain("not valid for visits");
    const clear = container.querySelector<HTMLButtonElement>(
      "#report-status-error button.report-clear-field",
    );
    expect(clear).not.toBeNull();
    await act(async () => {
      clear?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(mocks.push).toHaveBeenCalledWith(
      "/reports?tab=visits&date_from=2026-12-01",
    );
  });

  it("validates reversed dates client-side, links the field error and clears both dates", async () => {
    await render(baseProps());
    const from = container.querySelector<HTMLInputElement>("#date_from");
    const to = container.querySelector<HTMLInputElement>("#date_to");
    await act(async () => {
      setInputValue(from!, "2026-12-10");
      setInputValue(to!, "2026-12-01");
    });
    await submitForm();
    expect(mocks.push).not.toHaveBeenCalled();
    expect(container.textContent).toContain(
      "From date must be on or before To date.",
    );
    expect(from?.getAttribute("aria-describedby")).toContain(
      "report-date-range-error",
    );
    const clearDates = container.querySelector<HTMLButtonElement>(
      "#report-date-range-error button.report-clear-field",
    );
    await act(async () => {
      clearDates?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(mocks.push).toHaveBeenCalledWith("/reports?tab=visits");
  });

  it("renders export buttons inside the filter panel and disables them when filters are invalid", async () => {
    await render(
      baseProps({
        exportHrefs: {
          csv: "/api/exports/visits?status=completed&format=csv",
          json: "/api/exports/visits?status=completed&format=json",
        },
      }),
    );
    const links = Array.from(
      container.querySelectorAll<HTMLAnchorElement>(".report-export-bar a"),
    );
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      "/api/exports/visits?status=completed&format=csv",
      "/api/exports/visits?status=completed&format=json",
    ]);
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      "Export CSV",
      "Export JSON",
    ]);
    expect(container.textContent).toContain("X-Export-Truncated");

    await render(baseProps({ exportHrefs: null }));
    expect(container.querySelector(".report-export-bar a")).toBeNull();
    const disabled = Array.from(
      container.querySelectorAll<HTMLButtonElement>(
        ".report-export-bar button",
      ),
    );
    expect(disabled).toHaveLength(2);
    expect(disabled.every((button) => button.disabled)).toBe(true);
  });
});

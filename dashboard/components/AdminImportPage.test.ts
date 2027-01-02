// @vitest-environment jsdom
/** G07 P2 import workflow, field guide, error help and opening-total confirmation. */

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ apiGet: vi.fn() }));

vi.mock("@/infrastructure/api", () => ({
  ApiError: class ApiError extends Error {
    status = 500;
    code = "UNKNOWN";
  },
  apiGet: (...args: unknown[]) => mocks.apiGet(...args),
}));

vi.mock("@/infrastructure/auth", () => ({
  MASTER_DATA_ROLES: ["master_data_admin", "system_admin"],
  requireRole: async () => ({
    userId: "user-1",
    name: "Master Data",
    phone: "+919700000001",
    roles: ["master_data_admin"],
  }),
}));

vi.mock("@/components/ImportUploadForm", () => ({
  ImportUploadForm: () => createElement("div", null, "upload-form"),
}));

vi.mock("@/components/ImportConfirmForm", () => ({
  ImportConfirmForm: (props: {
    dataset: string;
    openingTotals?: { locationCode: string; entries: number }[];
  }) =>
    createElement(
      "div",
      null,
      `confirm-form:${props.dataset}:${JSON.stringify(props.openingTotals ?? [])}`,
    ),
}));

vi.mock("@/components/ImportStatusPoller", () => ({
  ImportStatusPoller: () => null,
}));

vi.mock("../app/(app)/admin/import/actions", () => ({
  confirmImportAction: vi.fn(),
  dryRunImportAction: vi.fn(),
}));

import AdminImportPage from "../app/(app)/admin/import/page";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const batchBase = {
  id: "11111111-1111-4111-8111-111111111111",
  dataset: "opening_stock",
  mode: "create_only",
  filename: "opening.csv",
  file_sha256: "abc",
  status: "validated",
  row_count: 2,
  create_count: 2,
  update_count: 0,
  skip_count: 0,
  error_count: 0,
  created_by: "user-1",
  created_by_name: "Master Data",
  applied_by: null,
  applied_by_name: null,
  created_at: "2026-12-01T10:00:00Z",
  validated_at: "2026-12-01T10:01:00Z",
  started_at: null,
  completed_at: null,
  error_message: null,
  errors: [],
  preview: [
    {
      line: 2,
      material_code: "MAT-1",
      material_name: "Filter",
      location_code: "LOC-A",
      quantity: 2,
      unit: "pcs",
      current_on_hand: 0,
      projected_on_hand: 2,
      condition: "new",
      reason: "Opening",
    },
    {
      line: 3,
      material_code: "MAT-2",
      material_name: "Box",
      location_code: "LOC-A",
      quantity: 3,
      unit: "pcs",
      current_on_hand: 0,
      projected_on_hand: 3,
      condition: "new",
      reason: "Opening",
    },
  ],
  result_rows: [],
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.apiGet.mockReset();
  mocks.apiGet.mockResolvedValue({ items: [], total_count: 0 });
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderPage(params: Record<string, string> = {}) {
  const element = (await AdminImportPage({
    searchParams: Promise.resolve(params),
  })) as ReactElement;
  await act(async () => root.render(element));
}

describe("AdminImportPage G07 P2", () => {
  it("shows ordered workflow steps, prerequisite notice and field guide before upload", async () => {
    await renderPage({ dataset: "materials" });
    const text = container.textContent ?? "";
    expect(text).toContain("Import workflow");
    expect(text).toContain("1. Choose dataset");
    expect(text).toContain("6. Results");
    expect(text).toContain("Prerequisite:");
    expect(text).toContain("Field guide — Materials & prices");
    expect(text).toContain("sale_price_inr");
    expect(text).toContain("default_location_code");

    await renderPage({ dataset: "opening_stock" });
    expect(container.textContent).toContain("material_code");
    expect(container.textContent).toContain("received_cost_inr");
    expect(container.textContent).toContain(
      "Prerequisite: opening-stock rows need existing active materials",
    );
  });

  it("shows grouped error help, report-only error CSV label and opening totals at confirmation", async () => {
    mocks.apiGet.mockResolvedValueOnce(batchBase);
    await renderPage({
      dataset: "opening_stock",
      batch_id: batchBase.id,
    });
    expect(container.textContent).toContain("confirm-form:opening_stock:");
    expect(container.textContent).toContain(
      "Opening stock entries and quantities by location",
    );
    expect(container.textContent).toContain("LOC-A: 2 entries · 5 pcs");
    expect(container.textContent).toContain(
      "Download error report CSV (report only)",
    );

    mocks.apiGet.mockResolvedValueOnce({
      ...batchBase,
      status: "validated",
      error_count: 2,
      create_count: 0,
      errors: [
        {
          line: 2,
          column: "material_code",
          code: "MATERIAL_NOT_FOUND",
          message: "Material code 'X' was not found.",
          value: "X",
        },
        {
          line: 3,
          column: "location_code",
          code: "LOCATION_UNKNOWN",
          message: "Location code 'Y' was not found.",
          value: "Y",
        },
      ],
    });
    await renderPage({ dataset: "opening_stock", batch_id: batchBase.id });
    expect(container.textContent).toContain("MATERIAL_NOT_FOUND × 1");
    expect(container.textContent).toContain(
      "The material_code does not exist yet.",
    );
    expect(container.textContent).toContain("LOCATION_UNKNOWN × 1");
    expect(container.textContent).toContain("How to fix:");
    expect(container.textContent).not.toContain("confirm-form:");
  });

  it("shows the four-step import stepper and Download template action on the landing and batch views", async () => {
    await renderPage({ dataset: "materials" });
    const steps = Array.from(container.querySelectorAll(".stepper-pill")).map(
      (step) => step.textContent?.replace(/\s+/g, " ").trim(),
    );
    expect(steps).toEqual([
      "1. Upload CSV",
      "2. Dry run",
      "3. Confirm import",
      "4. Result",
    ]);
    expect(
      container.querySelector('.stepper-pill[aria-current="step"]')?.textContent,
    ).toContain("1. Upload CSV");
    expect(
      Array.from(container.querySelectorAll("a")).some(
        (link) => link.textContent?.trim() === "Download template" && link.hasAttribute("download"),
      ),
    ).toBe(true);

    mocks.apiGet.mockResolvedValueOnce({
      ...batchBase,
      status: "validated",
      row_count: 42,
      create_count: 0,
      error_count: 3,
      errors: [
        { line: 7, column: "unit", code: "IMPORT_ROW_INVALID", message: "Unit is missing", value: "MAT-XR-031" },
        { line: 18, column: "code", code: "MATERIAL_ALREADY_EXISTS", message: "Code already exists", value: "MAT-XR-001" },
        { line: 30, column: "quantity", code: "IMPORT_ROW_INVALID", message: "Opening quantity must be positive", value: "-2" },
      ],
    });
    await renderPage({ dataset: "opening_stock", batch_id: batchBase.id });
    const errorSteps = Array.from(container.querySelectorAll(".stepper-pill")).map(
      (step) => step.textContent?.replace(/\s+/g, " ").trim(),
    );
    expect(errorSteps[1]).toBe("▲ 2. Dry run — 3 errors found");
    expect(container.querySelector(".stepper-pill-error")).not.toBeNull();
  });

  it("shows summary KPI cards, blocked warning, error repair table and repaired upload actions", async () => {
    mocks.apiGet.mockResolvedValueOnce({
      ...batchBase,
      status: "validated",
      row_count: 42,
      create_count: 0,
      error_count: 3,
      errors: [
        { line: 7, column: "unit", code: "IMPORT_ROW_INVALID", message: "Unit is missing", value: "MAT-XR-031" },
        { line: 18, column: "code", code: "MATERIAL_ALREADY_EXISTS", message: "Code already exists", value: "MAT-XR-001" },
        { line: 30, column: "quantity", code: "IMPORT_ROW_INVALID", message: "Opening quantity must be positive", value: "-2" },
      ],
    });
    await renderPage({ dataset: "opening_stock", batch_id: batchBase.id });
    const kpis = Array.from(container.querySelectorAll(".import-kpi-row .kpi-card")).map(
      (card) => card.textContent?.replace(/\s+/g, " ").trim(),
    );
    expect(kpis).toEqual([
      "Total rows42Parsed from file",
      "Valid rows39Ready to import",
      "Errors3Must be fixed first",
    ]);
    expect(container.textContent).toContain("Dry run result — opening.csv");
    expect(container.textContent).toContain(
      "Import blocked until the 3 error rows are fixed.",
    );
    expect(container.textContent).toContain("Safe import rules:");
    const headers = Array.from(
      container.querySelectorAll(".import-errors-table .table-head > span"),
    ).map((header) => header.textContent);
    expect(headers).toEqual(["Row", "Code", "Problem", "How to fix"]);
    const rows = Array.from(container.querySelectorAll(".import-error-row"));
    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain("7");
    expect(rows[0].textContent).toContain("MAT-XR-031");
    expect(rows[0].textContent).toContain("Unit is missing");
    expect(rows[0].textContent).toContain("How to fix:");
    expect(rows[0].textContent).toContain("IMPORT_ROW_INVALID");
    const links = Array.from(container.querySelectorAll("a"));
    expect(
      links.some(
        (link) =>
          link.textContent?.trim() === "Download error rows (CSV)" &&
          link.getAttribute("href") === `/api/imports/${batchBase.id}/errors`,
      ),
    ).toBe(true);
    expect(
      links.some(
        (link) =>
          link.textContent?.trim() === "Upload corrected file" &&
          link.getAttribute("href") === "/admin/import?dataset=opening_stock",
      ),
    ).toBe(true);
    expect(links.some((link) => link.textContent?.trim() === "Cancel" && link.getAttribute("href") === "/admin/import")).toBe(true);
  });

  it("lists recent import batches with reopen actions and role-aware labels (MDA-071)", async () => {
    mocks.apiGet.mockResolvedValue({
      items: [
        {
          id: "22222222-2222-4222-8222-222222222222",
          dataset: "materials",
          mode: "create_only",
          filename: "materials-nov.csv",
          status: "validated",
          row_count: 4,
          create_count: 0,
          update_count: 4,
          skip_count: 0,
          error_count: 0,
          created_by: "user-1",
          created_by_name: "Master Data",
          created_at: "2026-12-02T10:00:00Z",
          validated_at: "2026-12-02T10:01:00Z",
          completed_at: null,
          error_message: null,
        },
        {
          id: "33333333-3333-4333-8333-333333333333",
          dataset: "opening_stock",
          mode: "create_only",
          filename: "opening-errors.csv",
          status: "validated",
          row_count: 2,
          create_count: 0,
          update_count: 0,
          skip_count: 0,
          error_count: 2,
          created_by: "user-1",
          created_by_name: "Master Data",
          created_at: "2026-12-01T10:00:00Z",
          validated_at: "2026-12-01T10:01:00Z",
          completed_at: null,
          error_message: null,
        },
      ],
      total_count: 2,
    });
    await renderPage({ dataset: "materials" });
    expect(mocks.apiGet).toHaveBeenCalledWith(
      "/v1/imports?limit=20",
      "+919700000001",
    );
    const panel = container.querySelector("#recent-imports");
    expect(panel).not.toBeNull();
    expect(panel?.textContent).toContain("Latest 2 of 2");
    expect(panel?.textContent).toContain("materials-nov.csv");
    expect(panel?.textContent).toContain("Materials & prices");
    expect(panel?.textContent).toContain("4 rows");
    expect(panel?.textContent).toContain("opening-errors.csv");
    expect(panel?.textContent).toContain("2 errors");
    const links = Array.from(panel?.querySelectorAll("a") ?? []);
    expect(
      links.some(
        (link) =>
          link.getAttribute("href") ===
            "/admin/import?batch_id=22222222-2222-4222-8222-222222222222&dataset=materials" &&
          link.textContent?.trim() === "Review & confirm",
      ),
    ).toBe(true);
    expect(
      links.some(
        (link) =>
          link.getAttribute("href") ===
            "/admin/import?batch_id=33333333-3333-4333-8333-333333333333&dataset=opening_stock" &&
          link.textContent?.trim() === "Review errors",
      ),
    ).toBe(true);
  });
});

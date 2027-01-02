import { describe, expect, it } from "vitest";

import {
  IMPORT_ERROR_HELP,
  IMPORT_FIELD_GUIDES,
  IMPORT_MAX_BYTES,
  IMPORT_WORKFLOW_STEPS,
  formatOpeningLocationTotals,
  groupImportErrors,
  importActionLabel,
  importConfirmSummary,
  importDatasetLabel,
  importBatchCounts,
  importBlockedBanner,
  importErrorHelp,
  importErrorMessage,
  importErrorRowView,
  importStepperSteps,
  importModeLabel,
  importPrerequisiteNotice,
  importStatusLabel,
  isImportDataset,
  openingStockLocationTotals,
  validateImportFileSelection,
} from "./imports";

describe("MW-12 import helpers", () => {
  it("validates file selection before upload", () => {
    expect(validateImportFileSelection({ name: "", size: 10 })).toBe(
      "Choose a CSV file to upload.",
    );
    expect(validateImportFileSelection({ name: "data.txt", size: 10 })).toContain(
      ".csv",
    );
    expect(validateImportFileSelection({ name: "data.csv", size: 0 })).toContain(
      "empty",
    );
    expect(
      validateImportFileSelection({ name: "data.csv", size: IMPORT_MAX_BYTES }),
    ).toBeNull();
    expect(
      validateImportFileSelection({
        name: "data.csv",
        size: IMPORT_MAX_BYTES + 1,
      }),
    ).toContain("5 MB");
  });

  it("labels datasets, modes, statuses and actions", () => {
    expect(isImportDataset("materials")).toBe(true);
    expect(isImportDataset("opening_stock")).toBe(true);
    expect(isImportDataset("centres")).toBe(false);
    expect(importDatasetLabel("materials")).toBe("Materials & prices");
    expect(importDatasetLabel("opening_stock")).toBe("Opening stock");
    expect(importModeLabel("materials", "create_only")).toBe("Create only");
    expect(importModeLabel("materials", "upsert")).toBe("Upsert by code");
    expect(importModeLabel("opening_stock", "create_only")).toBe(
      "Create opening stock",
    );
    expect(importStatusLabel("validated")).toBe("Validated");
    expect(importStatusLabel("queued")).toBe("Queued");
    expect(importStatusLabel("completed")).toBe("Completed");
    expect(importStatusLabel("failed")).toBe("Failed");
    expect(importActionLabel("opening_posted")).toBe("Opening posted");
    expect(importActionLabel("skipped")).toBe("Skipped");
  });

  it("maps backend error codes to plain language", () => {
    expect(importErrorMessage("IMPORT_FILE_TOO_LARGE")).toContain("5 MB");
    expect(importErrorMessage("IMPORT_TOO_MANY_ROWS")).toContain("5,000");
    expect(importErrorMessage("IMPORT_HAS_ERRORS")).toContain("nothing was applied");
    expect(importErrorMessage("IMPORT_APPLY_FAILED", "Rolled back: boom")).toBe(
      "Rolled back: boom",
    );
    expect(importErrorMessage("FORBIDDEN")).toContain("master-data or system admin");
    expect(importErrorMessage("SESSION_INVALID")).toContain("session has expired");
    expect(importErrorMessage("UNKNOWN", "Fallback detail")).toBe(
      "Fallback detail",
    );
  });

  it("builds consequence summaries", () => {
    expect(
      importConfirmSummary("opening_stock", { create: 3, update: 0, skip: 0 }),
    ).toBe(
      "Posts opening stock for 3 material-location pairs. This cannot be undone automatically.",
    );
    expect(
      importConfirmSummary("opening_stock", { create: 1, update: 0, skip: 0 }),
    ).toBe(
      "Posts opening stock for 1 material-location pair. This cannot be undone automatically.",
    );
    expect(
      importConfirmSummary("materials", { create: 2, update: 1, skip: 0 }),
    ).toBe(
      "Creates 2 materials, updates 1 existing material. This cannot be undone automatically.",
    );
    expect(importConfirmSummary("materials", { create: 0, update: 0, skip: 2 })).toBe(
      "skips 2 unchanged materials. This cannot be undone automatically.",
    );
  });

  it("provides workflow steps, field guides, error help and opening totals", () => {
    expect(IMPORT_WORKFLOW_STEPS.map((step) => step.label)).toContain(
      "Download & fill template",
    );
    expect(IMPORT_FIELD_GUIDES.materials.map((row) => row.column)).toEqual([
      "code",
      "name",
      "unit",
      "description",
      "category",
      "part_number",
      "barcode",
      "hsn_sac",
      "gst_rate_percent",
      "sale_price_inr",
      "chargeable",
      "cost_price_inr",
      "minimum_level",
      "default_location_code",
      "serialised",
      "active",
    ]);
    expect(IMPORT_FIELD_GUIDES.opening_stock.map((row) => row.column)).toEqual([
      "material_code",
      "location_code",
      "quantity",
      "condition",
      "reason",
      "received_cost_inr",
    ]);
    expect(importPrerequisiteNotice("opening_stock")).toContain(
      "existing active materials",
    );
    expect(IMPORT_ERROR_HELP.MATERIAL_NOT_FOUND).toContain("does not exist");
    expect(importErrorHelp("SOME_NEW_CODE")).toContain("original CSV");
    const groups = groupImportErrors([
      { line: 2, column: "material_code", code: "MATERIAL_NOT_FOUND", message: "x", value: "A" },
      { line: 3, column: "material_code", code: "MATERIAL_NOT_FOUND", message: "y", value: "B" },
      { line: 4, column: "location_code", code: "LOCATION_UNKNOWN", message: "z", value: "L" },
    ]);
    expect(groups[0]).toMatchObject({ code: "MATERIAL_NOT_FOUND", count: 2 });
    expect(groups[0].help).toContain("material_code");
    expect(groups[1].code).toBe("LOCATION_UNKNOWN");

    const totals = openingStockLocationTotals([
      { line: 2, material_code: "A", material_name: "A", location_code: "LOC-B", quantity: 2, unit: "pcs", current_on_hand: 0, projected_on_hand: 2, condition: "new", reason: null },
      { line: 3, material_code: "B", material_name: "B", location_code: "LOC-B", quantity: 3, unit: "pcs", current_on_hand: 0, projected_on_hand: 3, condition: "new", reason: null },
      { line: 4, material_code: "C", material_name: "C", location_code: "LOC-A", quantity: 1, unit: "box", current_on_hand: 0, projected_on_hand: 1, condition: "new", reason: null },
    ]);
    expect(totals).toEqual([
      { locationCode: "LOC-A", entries: 1, quantities: [{ unit: "box", quantity: 1 }] },
      { locationCode: "LOC-B", entries: 2, quantities: [{ unit: "pcs", quantity: 5 }] },
    ]);
    expect(formatOpeningLocationTotals(totals)).toContain(
      "LOC-B: 2 entries · 5 pcs",
    );
  });

  it("derives stepper states, summary counts, blocked banner and error repair rows", () => {
    expect(importStepperSteps(null).map((step) => [(step.label), step.state])).toEqual([
      ["Upload CSV", "active"],
      ["Dry run", "pending"],
      ["Confirm import", "pending"],
      ["Result", "pending"],
    ]);
    const errorSteps = importStepperSteps({ status: "validated", error_count: 3 });
    expect(errorSteps[1]).toMatchObject({
      label: "Dry run — 3 errors found",
      state: "error",
    });
    const cleanSteps = importStepperSteps({ status: "validated", error_count: 0 });
    expect(cleanSteps[2].state).toBe("active");
    expect(cleanSteps[1].label).toBe("Dry run — no errors");
    expect(importStepperSteps({ status: "completed", error_count: 0 })[3].state).toBe("done");
    expect(importStepperSteps({ status: "failed", error_count: 1 })[2].state).toBe("error");
    expect(importBatchCounts({ row_count: 42, error_count: 3 })).toEqual({
      total: 42,
      valid: 39,
      errors: 3,
    });
    expect(importBlockedBanner(0)).toBeNull();
    expect(importBlockedBanner(1)).toContain("1 error row is fixed");
    expect(importBlockedBanner(3)).toContain("3 error rows are fixed");
    const view = importErrorRowView(
      { line: 7, column: "unit", code: "IMPORT_ROW_INVALID", message: "Unit is missing", value: "MAT-XR-031" },
      [{ line: 7, material_code: "MAT-XR-031", material_name: "Fuse", location_code: null, quantity: null, unit: null, current_on_hand: null, projected_on_hand: null, condition: null, reason: null }],
    );
    expect(view).toMatchObject({ row: 7, code: "MAT-XR-031" });
    expect(view.problem).toContain("Unit is missing");
    expect(view.problem).toContain("[unit]");
    expect(view.howToFix).toContain("How to fix:");
    const fallback = importErrorRowView(
      { line: 9, column: "quantity", code: "IMPORT_ROW_INVALID", message: "Opening quantity must be positive", value: "-1" },
      [],
    );
    expect(fallback.code).toBe("-1");
  });
});

import { describe, expect, it } from "vitest";

import {
  IMPORT_MAX_BYTES,
  importActionLabel,
  importConfirmSummary,
  importDatasetLabel,
  importErrorMessage,
  importModeLabel,
  importStatusLabel,
  isImportDataset,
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
});

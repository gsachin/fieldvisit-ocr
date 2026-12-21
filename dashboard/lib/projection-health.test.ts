import { describe, expect, it } from "vitest";

import {
  INITIAL_PROJECTION_PANEL_STATE,
  PROJECTION_CONSEQUENCE_COPY,
  PROJECTION_REASON_MAX,
  PROJECTION_REASON_MIN,
  formatProjectionDifference,
  formatProjectionQuantity,
  initialProjectionStatus,
  projectionCheckAnnouncement,
  projectionErrorMapping,
  projectionFieldLabel,
  projectionFieldSummary,
  projectionOtherFields,
  projectionStatusDescription,
  projectionStatusFromApi,
  projectionStatusLabel,
  projectionStatusTitle,
  projectionRepairedAnnouncement,
  validateProjectionRepairReason,
} from "./projection-health";

describe("MW-15 projection health helpers", () => {
  it("validates repair reason bounds 10-500 after trimming", () => {
    expect(PROJECTION_REASON_MIN).toBe(10);
    expect(PROJECTION_REASON_MAX).toBe(500);
    expect(validateProjectionRepairReason("")).toMatchObject({ ok: false });
    expect(validateProjectionRepairReason("   ")).toMatchObject({ ok: false });
    expect(validateProjectionRepairReason("nine char")).toMatchObject({
      ok: false,
    });
    expect(validateProjectionRepairReason(" 1234567890 ")).toEqual({
      ok: true,
      value: "1234567890",
      error: null,
    });
    const max = "x".repeat(PROJECTION_REASON_MAX);
    expect(validateProjectionRepairReason(max)).toEqual({
      ok: true,
      value: max,
      error: null,
    });
    expect(validateProjectionRepairReason("x".repeat(PROJECTION_REASON_MAX + 1)).ok).toBe(
      false,
    );
  });

  it("labels status cards with exact In sync / Drift detected / Not checked copy", () => {
    expect(projectionStatusLabel("in_sync")).toBe("In sync");
    expect(projectionStatusLabel("stale")).toBe("Drift detected");
    expect(projectionStatusLabel("unknown")).toBe("Not checked");
    expect(
      projectionStatusTitle({ state: "in_sync", driftCount: 0 }),
    ).toBe("In sync");
    expect(
      projectionStatusTitle({ state: "stale", driftCount: 1 }),
    ).toBe("Drift detected: 1 item");
    expect(
      projectionStatusTitle({ state: "stale", driftCount: 3 }),
    ).toBe("Drift detected: 3 items");
    expect(
      projectionStatusTitle({ state: "stale", driftCount: null }),
    ).toBe("Drift detected");
    expect(
      projectionStatusTitle({ state: "unknown", driftCount: null }),
    ).toBe("Not checked");
    expect(projectionStatusDescription({ state: "in_sync", driftCount: 0 })).toContain(
      "match the immutable ledger",
    );
    expect(projectionStatusDescription({ state: "unknown", driftCount: null })).toContain(
      "No drift check",
    );
    expect(projectionStatusDescription({ state: "stale", driftCount: 2 })).toContain(
      "never runs automatically",
    );
  });

  it("formats quantities, signed differences and field summaries", () => {
    expect(formatProjectionQuantity(5)).toBe("5");
    expect(formatProjectionQuantity(5.5)).toBe("5.5");
    expect(formatProjectionQuantity(5.25)).toBe("5.25");
    expect(formatProjectionDifference(3)).toBe("+3");
    expect(formatProjectionDifference(-95)).toBe("-95");
    expect(formatProjectionDifference(0)).toBe("0");
    expect(projectionFieldLabel("on_hand")).toBe("On hand");
    expect(projectionFieldLabel("proposed_signed")).toBe("Proposed");
    expect(projectionFieldLabel("custom_field")).toBe("Custom Field");
    expect(
      projectionFieldSummary({
        field: "on_hand",
        balance: 99,
        ledger: 4,
        difference: -95,
      }),
    ).toBe("On hand: projected 99 → ledger 4 (-95)");
    const item = {
      material_id: "m1",
      material_code: "MAT-1",
      location_id: "l1",
      location_code: "LOC-1",
      balance_on_hand: 99,
      ledger_on_hand: 4,
      balance_proposed: -1,
      ledger_proposed: 0,
      balance_new_quantity: 2,
      ledger_new_quantity: 4,
      balance_used_quantity: 3,
      ledger_used_quantity: 0,
      difference: -95,
      fields: [
        { field: "on_hand", balance: 99, ledger: 4, difference: -95 },
        { field: "proposed_signed", balance: -1, ledger: 0, difference: 1 },
      ],
    };
    expect(projectionOtherFields(item)).toBe(
      "Proposed: projected -1 → ledger 0 (+1)",
    );
    expect(
      projectionOtherFields({
        ...item,
        fields: [{ field: "on_hand", balance: 99, ledger: 4, difference: -95 }],
      }),
    ).toBe("—");
  });

  it("maps API status to panel state and announcements", () => {
    const api = {
      checked_at: "2026-12-20T10:00:00Z",
      in_sync: false,
      projection_status: "stale" as const,
      checked_materials: 4,
      checked_pairs: 5,
      drift_count: 2,
      drift_version: "abc123",
      items: [],
      next_offset: 2,
    };
    expect(projectionStatusFromApi(api)).toEqual({
      state: "stale",
      checkedAt: "2026-12-20T10:00:00Z",
      driftCount: 2,
      checkedMaterials: 4,
      checkedPairs: 5,
      driftVersion: "abc123",
      items: [],
      nextOffset: 2,
    });
    expect(projectionStatusFromApi(api).driftVersion).toBe("abc123");
    expect(initialProjectionStatus(undefined, undefined)).toMatchObject({
      state: "unknown",
      checkedAt: null,
      driftCount: null,
      items: [],
    });
    expect(initialProjectionStatus("stale", "2026-12-20T10:00:00Z")).toMatchObject({
      state: "stale",
      checkedAt: "2026-12-20T10:00:00Z",
    });
    expect(
      projectionCheckAnnouncement(initialProjectionStatus("in_sync", null)),
    ).toContain("in sync");
    expect(
      projectionCheckAnnouncement(
        projectionStatusFromApi({ ...api, drift_count: 1, next_offset: null }),
      ),
    ).toContain("1 material-location item.");
    expect(
      projectionRepairedAnnouncement({ corrected_balances: 1 }),
    ).toBe("Projection repaired — ledger unchanged; 1 balance corrected.");
    expect(
      projectionRepairedAnnouncement({ corrected_balances: 3 }),
    ).toBe("Projection repaired — ledger unchanged; 3 balances corrected.");
    expect(PROJECTION_CONSEQUENCE_COPY).toContain("ledger movements are not changed");
    expect(PROJECTION_CONSEQUENCE_COPY).toContain("audited");
  });

  it("maps backend errors to honest UI copy", () => {
    expect(
      projectionErrorMapping({ code: "DRIFT_CHANGED", message: "raw" }),
    ).toMatchObject({
      code: "DRIFT_CHANGED",
      message: expect.stringContaining("panel refreshed"),
    });
    expect(
      projectionErrorMapping({ code: "NO_DRIFT_DETECTED", message: "raw" }),
    ).toMatchObject({
      code: "NO_DRIFT_DETECTED",
      message: expect.stringContaining("No repair was needed"),
    });
    expect(
      projectionErrorMapping({
        code: "VALIDATION_FAILED",
        message: "raw",
        fields: [{ field: "reason", message: "Add a reason of 10–500 characters." }],
      }).message,
    ).toBe("Add a reason of 10–500 characters.");
    expect(
      projectionErrorMapping({ code: "FORBIDDEN", message: "raw" }).message,
    ).toContain("Only a system admin");
    expect(
      projectionErrorMapping({ code: "PROJECTION_REPAIR_FAILED", message: "raw" })
        .message,
    ).toContain("No changes were saved");
    expect(
      projectionErrorMapping({ code: "OTHER", message: "Backend detail" }).message,
    ).toBe("Backend detail");
    expect(INITIAL_PROJECTION_PANEL_STATE).toEqual({
      status: null,
      error: null,
      errorCode: null,
      repaired: null,
    });
  });
});

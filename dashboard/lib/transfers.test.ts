import { describe, expect, it } from "vitest";

import type { MaterialMaster } from "../domain/types";
import {
  cancelReasonValidation,
  exactTransferMaterialMatch,
  formatTransferQuantity,
  formatUnitQuantities,
  groupQuantitiesByUnit,
  normalizeTransferBackendField,
  parseSerialInput,
  remapTransferLineErrors,
  resolveTransferLinePreview,
  resolveTransferMaterialShortfalls,
  transferBackendFieldErrors,
  transferErrorMapping,
  transferFieldLabel,
  transferResolutionActions,
  validateTransferDraft,
  type TransferAvailabilityRow,
} from "./transfers";

describe("MW-19 transfer draft validation", () => {
  const base = {
    sourceId: "loc-source",
    destinationId: "loc-dest",
    reason: "Replenish van stock for the week",
    lines: [
      {
        materialId: "mat-1",
        quantity: "5",
        condition: "new" as const,
        serials: "",
        materialSerialised: false,
      },
    ],
  };

  it("builds a valid dispatch payload", () => {
    const result = validateTransferDraft(base);
    expect(result.errors).toEqual({});
    expect(result.values).toEqual({
      source_location_id: "loc-source",
      destination_location_id: "loc-dest",
      reason: "Replenish van stock for the week",
      lines: [
        {
          material_id: "mat-1",
          quantity: 5,
          condition: "new",
          part_serials: [],
        },
      ],
    });
  });

  it("rejects same source/destination, short reason and empty lines", () => {
    expect(
      validateTransferDraft({ ...base, destinationId: "loc-source" }).errors
        .destination_location_id,
    ).toContain("different from the source");
    expect(validateTransferDraft({ ...base, reason: "short" }).errors.reason).toBe(
      "Reason must be at least 10 characters.",
    );
    expect(validateTransferDraft({ ...base, lines: [] }).errors.lines).toBe(
      "Add at least one material line.",
    );
    const duplicate = validateTransferDraft({
      ...base,
      lines: [...base.lines, ...base.lines],
    });
    expect(duplicate.errors["lines.1.material_id"]).toContain("Duplicate");
  });

  it("validates quantities and serialised serial counts", () => {
    expect(
      validateTransferDraft({
        ...base,
        lines: [{ ...base.lines[0], quantity: "0" }],
      }).errors["lines.0.quantity"],
    ).toBeTruthy();
    const missing = validateTransferDraft({
      ...base,
      lines: [
        {
          materialId: "mat-serial",
          quantity: "2",
          condition: "new",
          serials: "",
          materialSerialised: true,
        },
      ],
    });
    expect(missing.values).toBeNull();
    expect(missing.errors["lines.0.serials"]).toContain("exactly 2");
    const duplicateSerial = validateTransferDraft({
      ...base,
      lines: [
        {
          materialId: "mat-serial",
          quantity: "2",
          condition: "new",
          serials: "SN-1 SN-1",
          materialSerialised: true,
        },
      ],
    });
    expect(duplicateSerial.errors["lines.0.serials"]).toContain("unique");
    const ok = validateTransferDraft({
      ...base,
      lines: [
        {
          materialId: "mat-serial",
          quantity: "2",
          condition: "used",
          serials: "SN-1, SN-2",
          materialSerialised: true,
        },
      ],
    });
    expect(ok.errors).toEqual({});
    expect(parseSerialInput("SN-1, SN-2\nSN-3")).toEqual([
      "SN-1",
      "SN-2",
      "SN-3",
    ]);
    expect(ok.values?.lines[0].part_serials).toEqual(["SN-1", "SN-2"]);
  });
});

describe("MW-19 cancel reason and error mapping", () => {
  it("requires a nonblank cancellation reason", () => {
    expect(cancelReasonValidation("   ")).toBe(
      "Explain why the transfer is being cancelled.",
    );
    expect(cancelReasonValidation("Vehicle unavailable")).toBeNull();
    expect(cancelReasonValidation("x".repeat(501))).toContain("500 characters");
  });

  it("maps transfer API errors to plain messages", () => {
    expect(
      transferErrorMapping({ code: "TRANSFER_SOURCE_INSUFFICIENT" }).message,
    ).toContain("Not enough available stock");
    expect(transferErrorMapping({ code: "SERIAL_NOT_AT_SOURCE" }).message).toContain(
      "not available at the source",
    );
    expect(transferErrorMapping({ code: "TRANSFER_ALREADY_RECEIVED" }).message).toContain(
      "already been received",
    );
    expect(transferErrorMapping({ code: "FORBIDDEN" }).message).toContain(
      "cannot dispatch, receive or cancel",
    );
    expect(
      transferErrorMapping({
        code: "VALIDATION_FAILED",
        fields: [{ field: "reason", message: "Value error, Add a reason." }],
      }).message,
    ).toBe("Add a reason.");
  });
});

describe("G04 transfer preview helpers (IU-015/IU-023/IU-035/IU-041/MDA-192)", () => {
  function row(
    overrides: Partial<TransferAvailabilityRow> = {},
  ): TransferAvailabilityRow {
    return {
      material_id: "mat-1",
      location_id: "loc-src",
      location_code: "LOC-SRC",
      unit: "pcs",
      on_hand: 52,
      available: 52,
      new_quantity: 50,
      used_collected_quantity: 2,
      ...overrides,
    };
  }

  const baseInput = {
    materialId: "mat-1",
    condition: "new" as const,
    quantity: "1",
    sourceId: "loc-src",
    destinationId: "loc-dst",
    sourceCode: "LOC-SRC",
    destinationCode: "LOC-DST",
    materialUnit: "pcs",
  };

  it("shows a typed shortfall instead of clamping the projection to zero", () => {
    const availability = [
      row(),
      row({
        location_id: "loc-dst",
        location_code: "LOC-DST",
        on_hand: 3,
        available: 3,
        new_quantity: 3,
        used_collected_quantity: 0,
      }),
    ];
    const preview = resolveTransferLinePreview({
      ...baseInput,
      quantity: "100",
      availability,
    });
    expect(preview.sourceConditionOnHand).toBe(50);
    expect(preview.sourceConditionAvailable).toBe(50);
    expect(preview.shortfall).toBe(50);
    expect(preview.blocked).toBe(true);
    expect(preview.sourceAfterDispatch).toBe(-50);
    expect(preview.destinationAfterReceipt).toBe(103);

    const allowed = resolveTransferLinePreview({
      ...baseInput,
      quantity: "50",
      availability,
    });
    expect(allowed.shortfall).toBe(0);
    expect(allowed.blocked).toBe(false);
    expect(allowed.sourceAfterDispatch).toBe(0);
  });

  it("uses total available as the cap when it is lower than the condition bucket", () => {
    const preview = resolveTransferLinePreview({
      ...baseInput,
      quantity: "30",
      availability: [row({ available: 20 })],
    });
    expect(preview.sourceConditionAvailable).toBe(20);
    expect(preview.shortfall).toBe(10);
    expect(preview.blocked).toBe(true);
  });

  it("is condition-aware: used dispatch cannot borrow new stock", () => {
    const availability = [row()];
    const used = resolveTransferLinePreview({
      ...baseInput,
      condition: "used",
      quantity: "30",
      availability,
    });
    expect(used.sourceConditionOnHand).toBe(2);
    expect(used.sourceTotalAvailable).toBe(52);
    expect(used.sourceConditionAvailable).toBe(2);
    expect(used.shortfall).toBe(28);
    expect(used.blocked).toBe(true);
    expect(used.sourceAfterDispatch).toBe(-28);

    const fresh = resolveTransferLinePreview({
      ...baseInput,
      condition: "new",
      quantity: "30",
      availability,
    });
    expect(fresh.sourceConditionOnHand).toBe(50);
    expect(fresh.sourceConditionAvailable).toBe(50);
    expect(fresh.shortfall).toBe(0);
    expect(fresh.blocked).toBe(false);
    expect(fresh.sourceAfterDispatch).toBe(20);
  });

  it("treats missing availability rows as zero at the selected locations", () => {
    const preview = resolveTransferLinePreview({
      ...baseInput,
      quantity: "5",
      availability: [],
    });
    expect(preview.sourceHasRow).toBe(false);
    expect(preview.sourceConditionOnHand).toBe(0);
    expect(preview.sourceConditionAvailable).toBe(0);
    expect(preview.sourceAfterDispatch).toBe(-5);
    expect(preview.shortfall).toBe(5);
    expect(preview.blocked).toBe(true);
    expect(preview.destinationHasRow).toBe(false);
    expect(preview.destinationOnHand).toBe(0);
    expect(preview.destinationAfterReceipt).toBe(5);
    expect(preview.destinationConditionAfterReceipt).toBe(5);
  });

  it("does not flag a shortfall before a source is selected", () => {
    const preview = resolveTransferLinePreview({
      ...baseInput,
      sourceId: "",
      quantity: "5",
      availability: [],
    });
    expect(preview.sourceSelected).toBe(false);
    expect(preview.blocked).toBe(false);
    expect(preview.shortfall).toBe(0);
  });

  it("aggregates total available per material across lines", () => {
    const availability = [
      row({
        on_hand: 6,
        available: 6,
        new_quantity: 5,
        used_collected_quantity: 5,
      }),
    ];
    const shortfalls = resolveTransferMaterialShortfalls({
      lines: [
        { materialId: "mat-1", quantity: "5" },
        { materialId: "mat-1", quantity: "5" },
      ],
      availability,
      sourceId: "loc-src",
      materialUnits: { "mat-1": "pcs" },
    });
    expect(shortfalls["mat-1"]).toEqual({
      materialId: "mat-1",
      available: 6,
      requested: 10,
      shortfall: 4,
      unit: "pcs",
    });
    expect(
      resolveTransferMaterialShortfalls({
        lines: [{ materialId: "mat-1", quantity: "5" }],
        availability,
        sourceId: "",
      }),
    ).toEqual({});
  });
});

describe("G04 mixed-unit quantity summaries (IU-028)", () => {
  it("groups quantities by unit instead of adding unlike units", () => {
    const totals = groupQuantitiesByUnit([
      { quantity: 2, unit: "pcs" },
      { quantity: 1.5, unit: "box" },
      { quantity: 3, unit: "pcs" },
    ]);
    expect(totals).toEqual([
      { unit: "box", quantity: 1.5 },
      { unit: "pcs", quantity: 5 },
    ]);
    expect(
      formatUnitQuantities([
        { quantity: 2, unit: "pcs" },
        { quantity: 1.5, unit: "box" },
        { quantity: 3, unit: "pcs" },
      ]),
    ).toBe("1.5 box · 5 pcs");
    expect(formatUnitQuantities([])).toBe("—");
    expect(formatTransferQuantity(5)).toBe("5");
    expect(formatTransferQuantity(2.125)).toBe("2.125");
  });
});


describe("G04 transfer P1 helpers", () => {
  const material = (
    id: string,
    code: string,
    overrides: Partial<MaterialMaster> = {},
  ): MaterialMaster =>
    ({
      id,
      code,
      name: `Material ${id}`,
      unit: "pcs",
      active: true,
      barcode: null,
      part_number: null,
      ...overrides,
    }) as MaterialMaster;

  it("normalises backend validation fields and maps allowed_actions", () => {
    expect(normalizeTransferBackendField("lines[0].part_serials")).toBe(
      "lines.0.serials",
    );
    expect(normalizeTransferBackendField("lines.2.quantity")).toBe(
      "lines.2.quantity",
    );
    expect(normalizeTransferBackendField("destination_location_id")).toBe(
      "destination_location_id",
    );
    expect(
      transferBackendFieldErrors([
        { field: "lines[0].quantity", message: "Value error, Reduce this line." },
        { field: "lines[0].quantity", message: "Duplicate ignored." },
        { field: "lines[1].part_serials", message: "Provide serials." },
        { field: "reason", message: "Add more detail." },
      ]),
    ).toEqual({
      "lines.0.quantity": "Reduce this line.",
      "lines.1.serials": "Provide serials.",
      reason: "Add more detail.",
    });

    const mapped = transferErrorMapping({
      code: "TRANSFER_SOURCE_INSUFFICIENT",
      message: "Only 1 pcs available.",
      fields: [{ field: "lines[0].quantity", message: "Reduce this line." }],
      allowedActions: ["reduce_quantity", "record_opening_stock"],
    });
    expect(mapped.message).toBe("Only 1 pcs available.");
    expect(mapped.fieldErrors).toEqual({
      "lines.0.quantity": "Reduce this line.",
    });
    expect(mapped.allowedActions).toEqual([
      "reduce_quantity",
      "record_opening_stock",
    ]);
    expect(
      transferErrorMapping({ code: "TRANSFER_SOURCE_INSUFFICIENT" })
        .allowedActions,
    ).toEqual(["reduce_quantity", "record_opening_stock", "adjust_stock"]);
    expect(transferErrorMapping({ code: "LOCATION_INACTIVE" }).allowedActions).toEqual([
      "activate_location",
      "choose_another_location",
    ]);
  });

  it("remaps line-indexed errors when a line is removed", () => {
    const errors = {
      "lines.0.quantity": "Line one error.",
      "lines.1.serials": "Line two serials.",
      "lines.2.material_id": "Line three material.",
      reason: "Reason error.",
      lines: "Lines error.",
      unrelated: "Keep me.",
    };
    expect(remapTransferLineErrors(errors, 1)).toEqual({
      "lines.0.quantity": "Line one error.",
      "lines.1.material_id": "Line three material.",
      reason: "Reason error.",
      lines: "Lines error.",
      unrelated: "Keep me.",
    });
    expect(remapTransferLineErrors(errors, 0)).toEqual({
      "lines.0.serials": "Line two serials.",
      "lines.1.material_id": "Line three material.",
      reason: "Reason error.",
      lines: "Lines error.",
      unrelated: "Keep me.",
    });
    expect(transferFieldLabel("lines.2.serials")).toBe("Line 3 serials");
    expect(transferFieldLabel("source_location_id")).toBe("Source location");
  });

  it("finds exact code, barcode, part-number or single-result material matches", () => {
    const items = [
      material("a", "FIL-01", { barcode: "8901234567890", part_number: "PN-1" }),
      material("b", "BOX-02"),
    ];
    expect(exactTransferMaterialMatch(items, "fil-01")?.id).toBe("a");
    expect(exactTransferMaterialMatch(items, "890-1234 567890")?.id).toBe("a");
    expect(exactTransferMaterialMatch(items, "pn-1")?.id).toBe("a");
    expect(exactTransferMaterialMatch([items[1]], "anything")?.id).toBe("b");
    expect(exactTransferMaterialMatch(items, "l-0")).toBeNull();
  });

  it("maps backend allowed_actions to working links and focus actions", () => {
    const context = {
      transferId: "tr-1",
      sourceId: "loc-src",
      firstMaterialId: "mat-a",
      firstLineIndex: 0,
      firstSerialisedIndex: 2,
    };
    const resolved = transferResolutionActions(
      [
        "reduce_quantity",
        "record_opening_stock",
        "adjust_stock",
        "activate_location",
        "choose_another_location",
        "view_location_stock",
        "scan_another_serial",
        "view_transfers",
        "view_transfer",
        "cancel_transfer",
        "create_adjustment",
        "reduce_quantity",
      ],
      context,
    );
    const byAction = Object.fromEntries(
      resolved.map((item) => [item.action, item]),
    );
    expect(resolved).toHaveLength(11);
    expect(byAction.reduce_quantity.focusId).toBe("transfer-line-0-qty");
    expect(byAction.record_opening_stock.href).toBe(
      "/inventory/new?kind=opening&material_id=mat-a&location_id=loc-src",
    );
    expect(byAction.adjust_stock.href).toBe(
      "/inventory/new?kind=adjustment_increase&material_id=mat-a&location_id=loc-src",
    );
    expect(byAction.activate_location.href).toBe("/inventory/locations");
    expect(byAction.choose_another_location.focusId).toBe("transfer-source");
    expect(byAction.view_location_stock.href).toBe("/inventory/locations");
    expect(byAction.scan_another_serial.focusId).toBe(
      "transfer-line-2-serials",
    );
    expect(byAction.view_transfers.href).toBe("/inventory/transfers");
    expect(byAction.view_transfer.href).toBe("/inventory/transfers/tr-1");
    expect(byAction.cancel_transfer.href).toBe(
      "/inventory/transfers/tr-1#transfer-cancel",
    );
    expect(byAction.create_adjustment.href).toContain(
      "/inventory/new?kind=adjustment_increase",
    );

    const noContext = Object.fromEntries(
      transferResolutionActions([
        "reduce_quantity",
        "record_opening_stock",
        "scan_another_serial",
        "view_transfer",
        "custom_action",
      ]).map((item) => [item.action, item]),
    );
    expect(noContext.reduce_quantity.focusId).toBe("transfer-material-search");
    expect(noContext.record_opening_stock.href).toBe(
      "/inventory/new?kind=opening",
    );
    expect(noContext.scan_another_serial.focusId).toBe(
      "transfer-material-search",
    );
    expect(noContext.view_transfer.href).toBe("/inventory/transfers");
    expect(noContext.custom_action.label).toBe("Custom action");
  });
});

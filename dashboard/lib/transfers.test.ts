import { describe, expect, it } from "vitest";

import {
  cancelReasonValidation,
  parseSerialInput,
  transferErrorMapping,
  validateTransferDraft,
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

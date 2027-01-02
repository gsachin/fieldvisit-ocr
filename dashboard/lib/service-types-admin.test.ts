import { describe, expect, it } from "vitest";

import {
  SERVICE_APPROVAL_HELP,
  SERVICE_CODE_HELP,
  SERVICE_STATUS_HELP,
  checklistItemError,
  checklistPreviewItems,
  cleanedChecklist,
  normalizeServiceCode,
  serviceApprovalEffectiveHint,
  serviceCodeError,
  serviceTypeChecklistFromFormData,
  serviceTypeDeactivationWarning,
  serviceTypeDirty,
  serviceTypeFormErrorState,
  serviceTypeSavedMessage,
  serviceTypeValidationSummary,
  suggestServiceCode,
  validateServiceTypeInput,
} from "./service-types-admin";

describe("G11 service-type admin helpers", () => {
  it("exposes copy matching backend behaviour", () => {
    expect(SERVICE_CODE_HELP).toContain("lower-case");
    expect(SERVICE_CODE_HELP).toContain("hyphens converted to underscores");
    expect(SERVICE_APPROVAL_HELP).toContain("Pending approval");
    expect(SERVICE_APPROVAL_HELP).toContain("unless an active approval rule");
    expect(SERVICE_STATUS_HELP).toContain("visit-purpose picker");
    expect(SERVICE_STATUS_HELP).toContain("existing tickets keep");
    expect(serviceApprovalEffectiveHint(true)).toContain("Pending approval");
    expect(serviceApprovalEffectiveHint(false)).toContain("Approved");
    expect(serviceTypeDeactivationWarning()).toBe(SERVICE_STATUS_HELP);
  });

  it("normalises codes like the backend and suggests from label", () => {
    expect(normalizeServiceCode("  Field-Install  ")).toBe("field_install");
    expect(normalizeServiceCode("Preventive  Maintenance")).toBe(
      "preventive_maintenance",
    );
    expect(suggestServiceCode("Calibration & Check")).toBe(
      "calibration_check",
    );
    expect(suggestServiceCode("  ")).toBe("");
    expect(serviceCodeError("")).toContain("Enter a service type code");
    expect(serviceCodeError("!!")).toContain("2-40 lower-case");
    expect(serviceCodeError("ok_code")).toBeNull();
    expect(serviceCodeError("Field-Install")).toBeNull();
  });

  it("validates checklist rows and builds the preview", () => {
    expect(checklistItemError("", 0, [""])).toBeNull();
    expect(checklistItemError("x".repeat(201), 0, ["x".repeat(201)])).toContain(
      "200 characters",
    );
    expect(
      checklistItemError("Check power", 1, ["Check  power", "Check power"]),
    ).toContain("Duplicate");
    expect(checklistItemError("Check power", 0, ["Check power"])).toBeNull();
    expect(
      cleanedChecklist(["  Check   power ", "", "Check power", "Check cable"]),
    ).toEqual(["Check power", "Check cable"]);
    expect(
      checklistPreviewItems(["Check   power", "Check power", "Check cable"]),
    ).toEqual(["Check power", "Check cable"]);
  });

  it("validates create/update input and maps errors", () => {
    const create = validateServiceTypeInput({
      mode: "create",
      code: "Field-Install",
      label: "Field install",
      checklist: ["Check power", "Check power"],
    });
    expect(create.fieldErrors.checklist).toContain("Duplicate");
    expect(create.normalizedCode).toBe("field_install");
    expect(create.cleanedChecklist).toEqual(["Check power"]);

    const missing = validateServiceTypeInput({
      mode: "create",
      code: "",
      label: "A",
      checklist: Array.from({ length: 51 }, (_, i) => `Item ${i}`),
    });
    expect(missing.fieldErrors.code).toContain("Enter a service type code");
    expect(missing.fieldErrors.label).toContain("2-120");
    expect(missing.fieldErrors.checklist).toContain("50 checklist items");

    const update = validateServiceTypeInput({
      mode: "update",
      label: "Calibration",
      checklist: [],
    });
    expect(update.fieldErrors).toEqual({});
    expect(update.normalizedCode).toBe("");

    expect(
      serviceTypeFormErrorState({
        code: "SERVICE_TYPE_ALREADY_EXISTS",
        message: "exists",
      }).fieldErrors.code,
    ).toContain("already exists");
    expect(
      serviceTypeFormErrorState({ code: "NOT_FOUND", message: "missing" }).error,
    ).toContain("no longer exists");
    expect(
      serviceTypeFormErrorState({ code: "FORBIDDEN", message: "no" }).error,
    ).toContain("role");
    expect(
      serviceTypeFormErrorState({
        code: "VALIDATION_FAILED",
        message: "bad",
        fields: [{ field: "checklist", message: "Keep each item to 200 characters or fewer." }],
      }).fieldErrors.checklist,
    ).toContain("200 characters");
  });

  it("exposes the exact service-type message table and mapped role/duplicate copy", () => {
    expect(serviceCodeError("")).toBe("Enter a service type code.");
    expect(serviceCodeError("!!")).toBe(
      "Use 2-40 lower-case letters, digits or underscores; spaces and hyphens become underscores.",
    );
    const labelBlank = validateServiceTypeInput({
      mode: "create",
      code: "valid_code",
      label: "",
      checklist: [],
    });
    expect(labelBlank.fieldErrors.label).toBe("Enter a service type label.");
    const labelLength = validateServiceTypeInput({
      mode: "update",
      label: "A",
      checklist: [],
    });
    expect(labelLength.fieldErrors.label).toBe(
      "Label must be 2-120 characters.",
    );
    expect(checklistItemError("x".repeat(201), 0, [])).toBe(
      "Keep each item to 200 characters or fewer.",
    );
    expect(
      validateServiceTypeInput({
        mode: "update",
        label: "Calibration",
        checklist: Array.from({ length: 51 }, (_, index) => `Item ${index}`),
      }).fieldErrors.checklist,
    ).toBe("Keep 50 checklist items or fewer.");
    expect(checklistItemError("Dup", 1, ["Dup", "Dup"])).toBe(
      "Duplicate item — remove one.",
    );
    expect(
      serviceTypeFormErrorState({
        code: "SERVICE_TYPE_ALREADY_EXISTS",
        message: "A service type with this code already exists.",
      }).fieldErrors.code,
    ).toBe("Code already exists — choose another.");
    const forbidden = serviceTypeFormErrorState({
      code: "FORBIDDEN",
      message: "no",
    }).error;
    expect(forbidden).toBe("Your role cannot manage service types.");
    expect(forbidden).not.toContain("403");
    expect(forbidden).not.toContain("FORBIDDEN");
  });

  it("builds singular and plural validation summaries excluding form errors", () => {
    expect(serviceTypeValidationSummary({})).toBeNull();
    expect(
      serviceTypeValidationSummary({ form: "General problem" }),
    ).toBeNull();
    const one = serviceTypeValidationSummary({
      label: "Enter a service type label.",
    });
    expect(one).toMatchObject({
      count: 1,
      title: "Changes not saved — 1 field needs attention.",
      detail:
        "Fix the highlighted field below and save again. Your other edits are kept.",
    });
    expect(one?.message).toBe(
      "Changes not saved — 1 field needs attention. Fix the highlighted field below and save again. Your other edits are kept.",
    );
    const two = serviceTypeValidationSummary({
      label: "Enter a service type label.",
      checklist: "Duplicate item — remove one.",
    });
    expect(two?.count).toBe(2);
    expect(two?.title).toBe("Changes not saved — 2 fields need attention.");
    expect(two?.detail).toBe(
      "Fix the highlighted fields below and save again. Your other edits are kept.",
    );
  });

  it("formats saved messages and detects dirty panels", () => {
    expect(serviceTypeSavedMessage("create", "Calibration")).toBe(
      "Calibration created.",
    );
    expect(serviceTypeSavedMessage("update", "Calibration")).toBe(
      "Calibration updated.",
    );
    const baseline = {
      label: "Calibration",
      active: true,
      requires_approval: true,
      checklist: ["Check one"],
    };
    expect(
      serviceTypeDirty({
        label: "Calibration",
        active: true,
        requiresApproval: true,
        checklist: [" Check  one "],
        baseline,
      }),
    ).toBe(false);
    expect(
      serviceTypeDirty({
        label: "Calibration",
        active: true,
        requiresApproval: true,
        checklist: ["Check one", "Check two"],
        baseline,
      }),
    ).toBe(true);
    expect(
      serviceTypeDirty({
        label: "Calibration",
        active: false,
        requiresApproval: true,
        checklist: ["Check one"],
        baseline,
      }),
    ).toBe(true);
  });

  it("reads structured checklist form data with newline fallback", () => {
    const structured = new FormData();
    structured.append("checklist", "One");
    structured.append("checklist", "Two");
    expect(serviceTypeChecklistFromFormData(structured)).toEqual([
      "One",
      "Two",
    ]);
    const legacy = new FormData();
    legacy.set("checklist", "One\nTwo");
    expect(serviceTypeChecklistFromFormData(legacy)).toEqual(["One", "Two"]);
  });
});

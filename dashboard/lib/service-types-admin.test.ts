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

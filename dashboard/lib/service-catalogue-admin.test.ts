import { describe, expect, it } from "vitest";

import type { ServiceCatalogue } from "@/domain/types";
import {
  CATALOGUE_CHARGE_HELP,
  CATALOGUE_GST_HELP,
  INITIAL_SERVICE_CATALOGUE_FORM_STATE,
  catalogueChargeInput,
  catalogueCodeError,
  catalogueGstInput,
  serviceCatalogueDirty,
  serviceCatalogueFormErrorState,
  serviceCatalogueSavedMessage,
  serviceCatalogueValidationSummary,
  validateServiceCatalogueInput,
} from "./service-catalogue-admin";

const service: ServiceCatalogue = {
  id: "srv-1",
  code: "SRV-CAL-CT",
  name: "CT scanner calibration",
  description: "On-site CT scanner calibration",
  sac_code: "998719",
  standard_charge_paise: 1250000,
  gst_rate_bp: 1800,
  active: true,
};

const validInput = {
  mode: "create" as const,
  code: "SRV-CAL-CT",
  name: "CT scanner calibration",
  description: "On-site calibration",
  sacCode: "998719",
  chargeRupees: "12500.00",
  gstPercent: "18",
};

describe("service catalogue validation and copy", () => {
  it("validates and normalises a valid create input", () => {
    const result = validateServiceCatalogueInput(validInput);
    expect(result.fieldErrors).toEqual({});
    expect(result.normalizedCode).toBe("SRV-CAL-CT");
    expect(result.name).toBe("CT scanner calibration");
    expect(result.sacCode).toBe("998719");
    expect(result.standardChargePaise).toBe(1250000);
    expect(result.gstRateBp).toBe(1800);
  });

  it("returns exact validation messages for every field", () => {
    expect(catalogueCodeError("")).toBe("Enter a service code.");
    expect(catalogueCodeError("X")).toBe(
      "Use 2-40 characters for the service code.",
    );
    expect(catalogueCodeError("X".repeat(41))).toBe(
      "Use 2-40 characters for the service code.",
    );
    const blank = validateServiceCatalogueInput({
      mode: "create",
      code: "",
      name: "",
      description: "",
      sacCode: "",
      chargeRupees: "",
      gstPercent: "",
    });
    expect(blank.fieldErrors).toMatchObject({
      code: "Enter a service code.",
      name: "Enter a service name.",
      standard_charge_paise: "Enter a standard charge.",
      gst_rate_bp: "Enter a GST rate.",
    });
    const bad = validateServiceCatalogueInput({
      mode: "update",
      name: "A",
      description: "x".repeat(2001),
      sacCode: "1".repeat(21),
      chargeRupees: "100000000.00",
      gstPercent: "150",
    });
    expect(bad.fieldErrors).toMatchObject({
      name: "Name must be 2-200 characters.",
      description: "Keep the description to 2000 characters or fewer.",
      sac_code: "Keep the SAC/HSN code to 20 characters or fewer.",
      standard_charge_paise: "The standard charge is too large.",
      gst_rate_bp: "GST rate must be between 0% and 100%.",
    });
  });

  it("exposes exact mapped duplicate/role/fallback errors and saved messages", () => {
    expect(
      serviceCatalogueFormErrorState({
        code: "SERVICE_CATALOGUE_ALREADY_EXISTS",
        message: "A service with this code already exists.",
      }).fieldErrors.code,
    ).toBe("Code already exists — choose another.");
    const forbidden = serviceCatalogueFormErrorState({
      code: "FORBIDDEN",
      message: "no",
    }).error;
    expect(forbidden).toBe("Your role cannot manage the Service Master.");
    expect(forbidden).not.toContain("403");
    expect(forbidden).not.toContain("FORBIDDEN");
    expect(
      serviceCatalogueFormErrorState({ code: "NOT_FOUND", message: "gone" })
        .error,
    ).toBe("This service no longer exists. Reload the list.");
    expect(serviceCatalogueSavedMessage("create", "CT scanner calibration")).toBe(
      "CT scanner calibration created.",
    );
    expect(serviceCatalogueSavedMessage("update", "CT scanner calibration")).toBe(
      "CT scanner calibration updated.",
    );
  });

  it("builds singular and plural validation summaries", () => {
    expect(serviceCatalogueValidationSummary({})).toBeNull();
    const one = serviceCatalogueValidationSummary({
      gst_rate_bp: "GST rate must be between 0% and 100%.",
    });
    expect(one).toMatchObject({
      count: 1,
      title: "Changes not saved — 1 field needs attention.",
      detail:
        "Fix the highlighted field below and save again. Your other edits are kept.",
    });
    const two = serviceCatalogueValidationSummary({
      name: "Enter a service name.",
      gst_rate_bp: "GST rate must be between 0% and 100%.",
      form: "ignored",
    });
    expect(two?.count).toBe(2);
    expect(two?.title).toBe("Changes not saved — 2 fields need attention.");
  });

  it("converts rupee/GST values and detects dirty edits", () => {
    expect(catalogueChargeInput(1250000)).toBe("12500.00");
    expect(catalogueGstInput(1800)).toBe("18");
    expect(CATALOGUE_CHARGE_HELP).toContain("Standard charge in rupees");
    expect(CATALOGUE_GST_HELP).toContain("GST rate applied to service lines");
    expect(INITIAL_SERVICE_CATALOGUE_FORM_STATE.error).toBeNull();
    expect(
      serviceCatalogueDirty({
        name: service.name,
        description: service.description ?? "",
        sacCode: service.sac_code ?? "",
        chargeRupees: "12500.00",
        gstPercent: "18",
        active: true,
        baseline: service,
      }),
    ).toBe(false);
    expect(
      serviceCatalogueDirty({
        name: service.name,
        description: service.description ?? "",
        sacCode: service.sac_code ?? "",
        chargeRupees: "12500.00",
        gstPercent: "20",
        active: true,
        baseline: service,
      }),
    ).toBe(true);
  });
});

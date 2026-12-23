import { describe, expect, it } from "vitest";

import {
  MODEL_BRAND_HELP,
  MODEL_CODE_HELP,
  MODEL_PUBLISH_HELP,
  MODEL_STATUS_HELP,
  buildModelListHref,
  modelDeactivationWarning,
  modelFormErrorState,
  modelSavedMessage,
  modelUsageLabel,
  parseModelListFilters,
  validateModelInput,
} from "./model-admin";
import type { Model } from "../domain/types";

const baseModel: Model = {
  id: "model-1",
  product_code: "ANITA-CT-64",
  name: "Anita CT 64",
  brand: "Anita",
  family: "CT",
  active: true,
  public_description: null,
  website_published: true,
  equipment_usage_count: 2,
};

describe("G11 model admin helpers", () => {
  it("exposes the verified consequence copy", () => {
    expect(MODEL_CODE_HELP).toContain("Permanent identifier");
    expect(MODEL_CODE_HELP).toContain("cannot be edited later");
    expect(MODEL_BRAND_HELP).toContain("when Make is blank");
    expect(MODEL_BRAND_HELP).toContain("existing Make is kept");
    expect(MODEL_STATUS_HELP).toContain("equipment entry");
    expect(MODEL_STATUS_HELP).toContain("model-review link picker");
    expect(MODEL_STATUS_HELP).toContain("existing equipment stays linked");
    expect(MODEL_PUBLISH_HELP).toContain("website catalogue");
    expect(MODEL_PUBLISH_HELP).toContain("not live yet");
  });

  it("parses URL-driven search and tabs into backend queries", () => {
    const all = parseModelListFilters({ q: "  Anita ", tab: "all" });
    expect(all.error).toBeNull();
    expect(all.filters).toEqual({ q: "Anita", tab: "all" });
    expect(all.query).toBe("limit=200&q=Anita&include_inactive=true");
    expect(parseModelListFilters({ tab: "active" }).query).toBe(
      "limit=200&active=true",
    );
    expect(parseModelListFilters({ tab: "inactive" }).query).toBe(
      "limit=200&active=false&include_inactive=true",
    );
    expect(parseModelListFilters({ tab: "published" }).query).toBe(
      "limit=200&include_inactive=true&website_published=true",
    );
    expect(parseModelListFilters({ tab: "bogus" }).error).toContain(
      "valid model filter",
    );
    expect(buildModelListHref({ q: "Anita", tab: "active" })).toBe(
      "/admin/models?q=Anita&tab=active",
    );
    expect(buildModelListHref({ q: "", tab: "all" })).toBe("/admin/models");
    expect(
      buildModelListHref(
        { q: "Anita", tab: "active" },
        { tab: "published" },
      ),
    ).toBe("/admin/models?q=Anita&tab=published");
  });

  it("validates create/update input and maps API errors", () => {
    expect(validateModelInput({ mode: "create", name: "" })).toEqual({
      product_code: "Enter a product code.",
      name: "Enter the model name.",
    });
    expect(
      validateModelInput({
        mode: "create",
        product_code: "X".repeat(81),
        name: "Name",
        brand: "B".repeat(121),
        family: "F".repeat(121),
      }),
    ).toMatchObject({
      product_code: expect.stringContaining("80"),
      brand: expect.stringContaining("120"),
      family: expect.stringContaining("120"),
    });
    expect(
      validateModelInput({ mode: "update", name: "Anita CT 64" }),
    ).toEqual({});

    const duplicate = modelFormErrorState({
      code: "MODEL_ALREADY_EXISTS",
      message: "A model with this product code already exists.",
    });
    expect(duplicate.fieldErrors.product_code).toContain("already exists");
    expect(duplicate.error).toBeNull();
    expect(
      modelFormErrorState({ code: "FORBIDDEN", message: "Forbidden" }).error,
    ).toContain("role");
    const fields = modelFormErrorState({
      code: "VALIDATION_FAILED",
      message: "Validation failed",
      fields: [
        { field: "name", message: "Enter the model name." },
        { field: "website_published", message: "Publish needs a description." },
      ],
    });
    expect(fields.fieldErrors.name).toBe("Enter the model name.");
    expect(fields.fieldErrors.website_published).toContain("description");
  });

  it("formats saved, usage and deactivation copy", () => {
    expect(modelSavedMessage("create", "Anita XRay 500")).toBe(
      "Anita XRay 500 created.",
    );
    expect(modelSavedMessage("update", "Anita XRay 500")).toBe(
      "Anita XRay 500 updated.",
    );
    expect(modelUsageLabel(1)).toBe("Used by 1 equipment record");
    expect(modelUsageLabel(2)).toBe("Used by 2 equipment records");
    const warning = modelDeactivationWarning(baseModel);
    expect(warning).toContain("Inactive hides this model");
    expect(warning).toContain("Used by 2 equipment records");
  });
});

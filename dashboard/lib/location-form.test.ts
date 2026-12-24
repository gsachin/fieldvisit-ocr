import { describe, expect, it } from "vitest";

import {
  INITIAL_LOCATION_FORM_STATE,
  LINK_MESSAGES,
  firstLocationFieldError,
  friendlyLocationFieldMessage,
  locationFormErrorState,
  locationLinkDisplay,
  normalizeLocationFieldName,
  validateLocationCreateInput,
  validateLocationUpdateInput,
} from "./location-form";

const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const STORE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

describe("validateLocationCreateInput", () => {
  it("requires code and name within backend lengths", () => {
    expect(
      validateLocationCreateInput({ code: " ", name: "", kind: "stores" }),
    ).toEqual({
      code: "Enter a location code.",
      name: "Enter a location name.",
    });
    expect(
      validateLocationCreateInput({
        code: "X".repeat(61),
        name: "N".repeat(121),
        kind: "stores",
      }),
    ).toEqual({
      code: "Location code must be 60 characters or fewer.",
      name: "Location name must be 120 characters or fewer.",
    });
    expect(
      validateLocationCreateInput({ code: "STORE-1", name: "Store", kind: "stores" }),
    ).toEqual({});
  });

  it("validates kind-specific link requirements and UUID shape", () => {
    expect(
      validateLocationCreateInput({ code: "E1", name: "Kit", kind: "engineer" }),
    ).toEqual({ userId: LINK_MESSAGES.missingEngineer });
    expect(
      validateLocationCreateInput({
        code: "E1",
        name: "Kit",
        kind: "engineer",
        userId: "not-a-uuid",
      }),
    ).toEqual({ userId: LINK_MESSAGES.malformedEngineer });
    expect(
      validateLocationCreateInput({
        code: "E1",
        name: "Kit",
        kind: "engineer",
        userId: USER_ID,
      }),
    ).toEqual({});

    expect(
      validateLocationCreateInput({ code: "V1", name: "Van", kind: "van" }),
    ).toEqual({ warehouseId: LINK_MESSAGES.missingWarehouse });
    expect(
      validateLocationCreateInput({
        code: "V1",
        name: "Van",
        kind: "van",
        warehouseId: "store-1",
      }),
    ).toEqual({ warehouseId: LINK_MESSAGES.malformedWarehouse });
    expect(
      validateLocationCreateInput({
        code: "V1",
        name: "Van",
        kind: "van",
        warehouseId: STORE_ID,
      }),
    ).toEqual({});

    expect(
      validateLocationCreateInput({ code: "S1", name: "Store", kind: "other" }),
    ).toEqual({ kind: "Choose stores, van or engineer." });
  });
});

describe("validateLocationUpdateInput", () => {
  it("validates name length, kind and kind-specific links without a code", () => {
    expect(validateLocationUpdateInput({ name: " ", kind: "stores" })).toEqual({
      name: "Enter a location name.",
    });
    expect(
      validateLocationUpdateInput({ name: "X".repeat(121), kind: "stores" }),
    ).toEqual({
      name: "Location name must be 120 characters or fewer.",
    });
    expect(validateLocationUpdateInput({ name: "Store", kind: "bad" })).toEqual({
      kind: "Choose stores, van or engineer.",
    });
    expect(
      validateLocationUpdateInput({ name: "Kit", kind: "engineer" }),
    ).toEqual({ userId: LINK_MESSAGES.missingEngineer });
    expect(
      validateLocationUpdateInput({
        name: "Kit",
        kind: "engineer",
        userId: "bad",
      }),
    ).toEqual({ userId: LINK_MESSAGES.malformedEngineer });
    expect(
      validateLocationUpdateInput({ name: "Van", kind: "van" }),
    ).toEqual({ warehouseId: LINK_MESSAGES.missingWarehouse });
    expect(
      validateLocationUpdateInput({
        name: "Van",
        kind: "van",
        warehouseId: "STORE-1",
      }),
    ).toEqual({ warehouseId: LINK_MESSAGES.malformedWarehouse });
    expect(
      validateLocationUpdateInput({
        name: "Store",
        kind: "stores",
        userId: "ignored",
      }),
    ).toEqual({});
    expect(
      validateLocationUpdateInput({
        name: "Kit",
        kind: "engineer",
        userId: USER_ID,
      }),
    ).toEqual({});
  });
});

describe("locationLinkDisplay", () => {
  it("renders linked user and warehouse display names instead of UUIDs", () => {
    expect(
      locationLinkDisplay({
        user_id: USER_ID,
        user_name: "Field User",
        warehouse_location_id: null,
      }),
    ).toEqual({ user: "Field User", warehouse: "—" });
    expect(
      locationLinkDisplay({
        user_id: null,
        warehouse_location_id: STORE_ID,
        warehouse_location_code: "STORE-1",
        warehouse_location_name: "Central Store",
      }),
    ).toEqual({ user: "—", warehouse: "STORE-1 · Central Store" });
  });

  it("uses readable fallbacks when display names are missing or partial", () => {
    expect(
      locationLinkDisplay({
        user_id: USER_ID,
        user_name: null,
        warehouse_location_id: STORE_ID,
        warehouse_location_code: null,
        warehouse_location_name: null,
      }),
    ).toEqual({ user: "Unknown user", warehouse: "Unknown location" });
    expect(
      locationLinkDisplay({
        user_id: USER_ID,
        user_name: "  ",
        warehouse_location_id: STORE_ID,
        warehouse_location_code: "STORE-1",
        warehouse_location_name: null,
      }),
    ).toEqual({ user: "Unknown user", warehouse: "STORE-1" });
    expect(
      locationLinkDisplay({
        user_id: null,
        warehouse_location_id: STORE_ID,
        warehouse_location_name: "Central Store",
      }),
    ).toEqual({ user: "—", warehouse: "Central Store" });
  });
});

describe("locationFormErrorState", () => {
  it("maps backend snake_case field errors to form fields", () => {
    expect(normalizeLocationFieldName("user_id")).toBe("userId");
    expect(normalizeLocationFieldName("body.warehouse_location_id")).toBe(
      "warehouseId",
    );
    expect(normalizeLocationFieldName("code")).toBe("code");
    expect(normalizeLocationFieldName("unexpected")).toBeNull();
  });

  it("keeps inactive and wrong-kind backend messages distinct inline", () => {
    const inactive = locationFormErrorState({
      code: "VALIDATION_FAILED",
      message: "One or more fields are invalid.",
      fields: [{ field: "user_id", message: "Choose an active user." }],
    });
    expect(inactive).toEqual({
      error: null,
      fieldErrors: { userId: "Choose an active user." },
      code: "VALIDATION_FAILED",
    });

    const wrongKind = locationFormErrorState({
      code: "VALIDATION_FAILED",
      message: "One or more fields are invalid.",
      fields: [
        {
          field: "warehouse_location_id",
          message: "Choose an active stores location.",
        },
      ],
    });
    expect(wrongKind.fieldErrors).toEqual({
      warehouseId: "Choose an active stores location.",
    });
    expect(wrongKind.error).toBeNull();
  });

  it("replaces raw Pydantic UUID parsing text with clear messages", () => {
    expect(
      friendlyLocationFieldMessage(
        "userId",
        "Input should be a valid UUID, invalid character: found `n` at 0",
      ),
    ).toBe(LINK_MESSAGES.malformedEngineer);
    const warehouse = locationFormErrorState({
      code: "VALIDATION_FAILED",
      fields: [
        {
          field: "warehouse_location_id",
          message: "Input should be a valid UUID, invalid length: found 3",
        },
      ],
    });
    expect(warehouse.fieldErrors).toEqual({
      warehouseId: LINK_MESSAGES.malformedWarehouse,
    });
  });

  it("attaches duplicate code and active-kit conflicts to fields", () => {
    expect(
      locationFormErrorState({
        code: "LOCATION_ALREADY_EXISTS",
        message: "A stock location with this code already exists.",
      }).fieldErrors,
    ).toEqual({
      code: "A stock location with this code already exists.",
    });
    expect(
      locationFormErrorState({
        code: "ENGINEER_KIT_ALREADY_EXISTS",
        message:
          "This engineer already has an active kit location. Deactivate the existing kit before creating another.",
      }).fieldErrors,
    ).toEqual({
      userId:
        "This engineer already has an active kit location. Deactivate the existing kit before creating another.",
    });
  });

  it("falls back to a general error for unmapped fields, forbidden roles and unknown failures", () => {
    expect(
      locationFormErrorState({
        code: "VALIDATION_FAILED",
        fields: [{ field: "unknown", message: "Something else is wrong." }],
      }),
    ).toEqual({
      error: "Something else is wrong.",
      fieldErrors: { form: "Something else is wrong." },
      code: "VALIDATION_FAILED",
    });
    expect(
      locationFormErrorState({ code: "FORBIDDEN", message: "Forbidden." }),
    ).toEqual({
      error: "Your role cannot manage stock locations.",
      fieldErrors: {},
      code: "FORBIDDEN",
    });
    expect(
      locationFormErrorState({
        message: "The location could not be created.",
      }),
    ).toEqual({
      error: "The location could not be created.",
      fieldErrors: {},
      code: null,
    });
  });

  it("picks the first invalid field in visual order", () => {
    expect(INITIAL_LOCATION_FORM_STATE.fieldErrors).toEqual({});
    expect(firstLocationFieldError({ userId: "Choose an active user." })).toBe(
      "userId",
    );
    expect(
      firstLocationFieldError({
        warehouseId: "Choose an active stores location.",
        code: "Enter a location code.",
      }),
    ).toBe("code");
    expect(firstLocationFieldError({ form: "General error." })).toBeNull();
  });
});

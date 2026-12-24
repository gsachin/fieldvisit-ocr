/**
 * G07 / MDA-003: location create action returns field-level validation and
 * backend `fields[]` state instead of discarding them into `?error=`.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class ApiError extends Error {
    status: number;
    code: string;
    fields: { field: string; message: string }[];
    allowedActions: string[];

    constructor(
      message: string,
      status = 500,
      code = "UNKNOWN",
      fields: { field: string; message: string }[] = [],
      allowedActions: string[] = [],
    ) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.code = code;
      this.fields = fields;
      this.allowedActions = allowedActions;
    }
  }
  return {
    apiPost: vi.fn(),
    apiPatch: vi.fn(),
    requireRole: vi.fn(),
    ApiError,
  };
});

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/infrastructure/auth", () => ({
  INVENTORY_ROLES: ["inventory_user", "master_data_admin", "system_admin"],
  requireRole: (...args: unknown[]) => mocks.requireRole(...args),
}));
vi.mock("@/infrastructure/api", () => ({
  ApiError: mocks.ApiError,
  apiPost: (...args: unknown[]) => mocks.apiPost(...args),
  apiPatch: (...args: unknown[]) => mocks.apiPatch(...args),
}));

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  createLocationAction,
  toggleLocationAction,
  updateLocationAction,
} from "./actions";
import { INITIAL_LOCATION_FORM_STATE } from "@/lib/location-form";

const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const STORE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function locationForm(extra: Record<string, string> = {}): FormData {
  const form = new FormData();
  form.set("code", "ENG-1");
  form.set("name", "Engineer Kit");
  form.set("kind", "engineer");
  form.set("userId", USER_ID);
  for (const [key, value] of Object.entries(extra)) form.set(key, value);
  return form;
}

async function captureRedirect(run: () => Promise<unknown>): Promise<string> {
  let target = "";
  vi.mocked(redirect).mockImplementation((url: string) => {
    target = url;
    throw new Error("NEXT_REDIRECT");
  });
  await expect(run()).rejects.toThrow("NEXT_REDIRECT");
  return target;
}

beforeEach(() => {
  mocks.requireRole.mockReset();
  mocks.requireRole.mockResolvedValue({
    phone: "+919876543210",
    roles: ["inventory_user"],
  });
  mocks.apiPost.mockReset();
  mocks.apiPatch.mockReset();
  vi.mocked(revalidatePath).mockClear();
  vi.mocked(redirect).mockReset();
});

describe("createLocationAction", () => {
  it("guards the action with the inventory role set", async () => {
    const result = await createLocationAction(
      INITIAL_LOCATION_FORM_STATE,
      locationForm({ code: "", name: "" }),
    );
    expect(mocks.requireRole).toHaveBeenCalledWith([
      "inventory_user",
      "master_data_admin",
      "system_admin",
    ]);
    expect(result.fieldErrors).toMatchObject({
      code: "Enter a location code.",
      name: "Enter a location name.",
    });
    expect(mocks.apiPost).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("returns inline field errors for missing or malformed links without calling the backend", async () => {
    const missing = await createLocationAction(
      INITIAL_LOCATION_FORM_STATE,
      locationForm({ userId: "" }),
    );
    expect(missing).toEqual({
      error: null,
      code: null,
      fieldErrors: { userId: "Choose the engineer's user ID." },
    });

    const malformed = await createLocationAction(
      INITIAL_LOCATION_FORM_STATE,
      locationForm({ userId: "not-a-uuid" }),
    );
    expect(malformed.fieldErrors).toEqual({
      userId: "Enter a valid UUID for the engineer user.",
    });

    const van = await createLocationAction(
      INITIAL_LOCATION_FORM_STATE,
      locationForm({ kind: "van", warehouseId: "" }),
    );
    expect(van.fieldErrors).toEqual({
      warehouseId: "Choose the stores location for this van.",
    });
    expect(mocks.apiPost).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("maps backend structured field errors back to the create form", async () => {
    mocks.apiPost.mockRejectedValue(
      new mocks.ApiError("One or more fields are invalid.", 422, "VALIDATION_FAILED", [
        { field: "user_id", message: "Choose an active user." },
      ]),
    );
    const result = await createLocationAction(
      INITIAL_LOCATION_FORM_STATE,
      locationForm(),
    );
    expect(result).toEqual({
      error: null,
      code: "VALIDATION_FAILED",
      fieldErrors: { userId: "Choose an active user." },
    });
    expect(redirect).not.toHaveBeenCalled();
  });

  it("turns Pydantic UUID parsing text into the same clear field message and attaches conflicts", async () => {
    mocks.apiPost.mockRejectedValueOnce(
      new mocks.ApiError("One or more fields are invalid.", 422, "VALIDATION_FAILED", [
        {
          field: "warehouse_location_id",
          message: "Input should be a valid UUID, invalid length: found 3",
        },
      ]),
    );
    const malformed = await createLocationAction(
      INITIAL_LOCATION_FORM_STATE,
      locationForm({ kind: "van", warehouseId: STORE_ID }),
    );
    expect(malformed.fieldErrors).toEqual({
      warehouseId: "Choose a valid stores location.",
    });

    mocks.apiPost.mockRejectedValueOnce(
      new mocks.ApiError(
        "A stock location with this code already exists.",
        409,
        "LOCATION_ALREADY_EXISTS",
      ),
    );
    const duplicate = await createLocationAction(
      INITIAL_LOCATION_FORM_STATE,
      locationForm({ kind: "stores", userId: "" }),
    );
    expect(duplicate.fieldErrors).toEqual({
      code: "A stock location with this code already exists.",
    });
    expect(duplicate.error).toBeNull();

    mocks.apiPost.mockRejectedValueOnce(
      new mocks.ApiError(
        "This engineer already has an active kit location. Deactivate the existing kit before creating another.",
        409,
        "ENGINEER_KIT_ALREADY_EXISTS",
      ),
    );
    const kitConflict = await createLocationAction(
      INITIAL_LOCATION_FORM_STATE,
      locationForm(),
    );
    expect(kitConflict.fieldErrors.userId).toBe(
      "This engineer already has an active kit location. Deactivate the existing kit before creating another.",
    );
    expect(redirect).not.toHaveBeenCalled();
  });

  it("sends the engineer link with an idempotency key and redirects on success", async () => {
    mocks.apiPost.mockResolvedValue({ id: "loc-1" });
    const target = await captureRedirect(() =>
      createLocationAction(
        INITIAL_LOCATION_FORM_STATE,
        locationForm({ code: "  ENG-1  ", name: "  Engineer Kit  " }),
      ),
    );
    expect(mocks.apiPost).toHaveBeenCalledTimes(1);
    const [path, body, phone, idempotencyKey] = mocks.apiPost.mock.calls[0] as [
      string,
      Record<string, unknown>,
      string,
      string,
    ];
    expect(path).toBe("/v1/stock-locations");
    expect(body).toEqual({
      code: "ENG-1",
      name: "Engineer Kit",
      kind: "engineer",
      active: true,
      user_id: USER_ID,
    });
    expect(phone).toBe("+919876543210");
    expect(typeof idempotencyKey).toBe("string");
    expect(idempotencyKey.length).toBeGreaterThan(10);
    expect(revalidatePath).toHaveBeenCalledWith("/inventory/locations");
    expect(target).toBe("/inventory/locations?created=1");
  });

  it("sends only the van warehouse link and omits links for stores", async () => {
    mocks.apiPost.mockResolvedValue({ id: "loc-2" });
    await captureRedirect(() =>
      createLocationAction(
        INITIAL_LOCATION_FORM_STATE,
        locationForm({ kind: "van", warehouseId: STORE_ID }),
      ),
    );
    expect(mocks.apiPost.mock.calls[0]?.[1]).toEqual({
      code: "ENG-1",
      name: "Engineer Kit",
      kind: "van",
      active: true,
      warehouse_location_id: STORE_ID,
    });

    mocks.apiPost.mockClear();
    vi.mocked(redirect).mockReset();
    await captureRedirect(() =>
      createLocationAction(
        INITIAL_LOCATION_FORM_STATE,
        locationForm({ kind: "stores", userId: USER_ID, warehouseId: STORE_ID }),
      ),
    );
    expect(mocks.apiPost.mock.calls[0]?.[1]).toEqual({
      code: "ENG-1",
      name: "Engineer Kit",
      kind: "stores",
      active: true,
    });
  });

  it("returns a general error for unknown failures without redirecting", async () => {
    mocks.apiPost.mockRejectedValue(new Error("network down"));
    const result = await createLocationAction(
      INITIAL_LOCATION_FORM_STATE,
      locationForm(),
    );
    expect(result).toEqual({
      error: "network down",
      code: null,
      fieldErrors: {},
    });
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("updateLocationAction", () => {
  function editForm(extra: Record<string, string> = {}): FormData {
    const form = new FormData();
    form.set("locationId", STORE_ID);
    form.set("previousKind", "engineer");
    form.set("name", "Engineer Kit");
    form.set("kind", "engineer");
    form.set("userId", USER_ID);
    for (const [key, value] of Object.entries(extra)) form.set(key, value);
    return form;
  }

  it("returns inline field errors without calling the backend", async () => {
    const result = await updateLocationAction(
      INITIAL_LOCATION_FORM_STATE,
      editForm({ name: "", kind: "engineer", userId: "" }),
    );
    expect(result).toEqual({
      error: null,
      code: null,
      fieldErrors: {
        name: "Enter a location name.",
        userId: "Choose the engineer's user ID.",
      },
    });
    expect(mocks.apiPatch).not.toHaveBeenCalled();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("maps backend field errors and conflicts back to the edit form", async () => {
    mocks.apiPatch.mockRejectedValueOnce(
      new mocks.ApiError("One or more fields are invalid.", 422, "VALIDATION_FAILED", [
        { field: "user_id", message: "Choose an active user." },
      ]),
    );
    const fieldError = await updateLocationAction(
      INITIAL_LOCATION_FORM_STATE,
      editForm(),
    );
    expect(fieldError).toEqual({
      error: null,
      code: "VALIDATION_FAILED",
      fieldErrors: { userId: "Choose an active user." },
    });

    mocks.apiPatch.mockRejectedValueOnce(
      new mocks.ApiError(
        "This engineer already has an active kit location. Deactivate the existing kit before creating another.",
        409,
        "ENGINEER_KIT_ALREADY_EXISTS",
      ),
    );
    const conflict = await updateLocationAction(
      INITIAL_LOCATION_FORM_STATE,
      editForm(),
    );
    expect(conflict.fieldErrors.userId).toBe(
      "This engineer already has an active kit location. Deactivate the existing kit before creating another.",
    );
    expect(conflict.error).toBeNull();
    expect(redirect).not.toHaveBeenCalled();
  });

  it("sends kind-appropriate links and clears conflicting links on kind changes", async () => {
    const cases: {
      label: string;
      form: Record<string, string>;
      body: Record<string, unknown>;
    }[] = [
      {
        label: "engineer unchanged keeps optional warehouse untouched",
        form: {},
        body: { name: "Engineer Kit", kind: "engineer", user_id: USER_ID },
      },
      {
        label: "engineer to van clears user and sets warehouse",
        form: {
          previousKind: "engineer",
          kind: "van",
          warehouseId: STORE_ID,
        },
        body: {
          name: "Engineer Kit",
          kind: "van",
          warehouse_location_id: STORE_ID,
          user_id: null,
        },
      },
      {
        label: "van to stores clears both links",
        form: {
          previousKind: "van",
          kind: "stores",
          userId: "",
        },
        body: {
          name: "Engineer Kit",
          kind: "stores",
          user_id: null,
          warehouse_location_id: null,
        },
      },
      {
        label: "stores to engineer clears warehouse and sets user",
        form: {
          previousKind: "stores",
          kind: "engineer",
          userId: USER_ID,
        },
        body: {
          name: "Engineer Kit",
          kind: "engineer",
          user_id: USER_ID,
          warehouse_location_id: null,
        },
      },
      {
        label: "stores unchanged preserves optional parent warehouse",
        form: {
          previousKind: "stores",
          kind: "stores",
          userId: "",
        },
        body: {
          name: "Engineer Kit",
          kind: "stores",
          user_id: null,
        },
      },
    ];

    for (const item of cases) {
      mocks.apiPatch.mockReset();
      mocks.apiPatch.mockResolvedValue({ id: STORE_ID });
      vi.mocked(redirect).mockReset();
      vi.mocked(revalidatePath).mockClear();
      const target = await captureRedirect(() =>
        updateLocationAction(INITIAL_LOCATION_FORM_STATE, editForm(item.form)),
      );
      expect(mocks.apiPatch, item.label).toHaveBeenCalledTimes(1);
      const [path, body, phone, idempotencyKey] = mocks.apiPatch.mock.calls[0] as [
        string,
        Record<string, unknown>,
        string,
        string,
      ];
      expect(path, item.label).toBe(`/v1/stock-locations/${STORE_ID}`);
      expect(body, item.label).toEqual(item.body);
      expect(phone, item.label).toBe("+919876543210");
      expect(typeof idempotencyKey, item.label).toBe("string");
      expect(revalidatePath, item.label).toHaveBeenCalledWith(
        "/inventory/locations",
      );
      expect(target, item.label).toBe("/inventory/locations?updated=1");
    }
  });

  it("returns a general error for unknown failures without redirecting", async () => {
    mocks.apiPatch.mockRejectedValue(new Error("network down"));
    const result = await updateLocationAction(
      INITIAL_LOCATION_FORM_STATE,
      editForm(),
    );
    expect(result).toEqual({
      error: "network down",
      code: null,
      fieldErrors: {},
    });
    expect(redirect).not.toHaveBeenCalled();
  });
});

describe("toggleLocationAction", () => {
  function toggleForm(extra: Record<string, string> = {}): FormData {
    const form = new FormData();
    form.set("locationId", STORE_ID);
    form.set("active", "true");
    for (const [key, value] of Object.entries(extra)) form.set(key, value);
    return form;
  }

  it("carries blocked-deactivation code and allowed actions for resolution links", async () => {
    mocks.apiPatch.mockRejectedValue(
      new mocks.ApiError(
        "STORE-1 still holds stock or pending movements. Transfer or adjust the stock before deactivating the location.",
        409,
        "LOCATION_HAS_STOCK",
        [],
        ["view_location_stock", "transfer_stock"],
      ),
    );
    const target = await captureRedirect(() =>
      toggleLocationAction(toggleForm()),
    );
    expect(mocks.apiPatch).toHaveBeenCalledTimes(1);
    const [path, body, phone, idempotencyKey] = mocks.apiPatch.mock.calls[0] as [
      string,
      Record<string, unknown>,
      string,
      string,
    ];
    expect(path).toBe(`/v1/stock-locations/${STORE_ID}`);
    expect(body).toEqual({ active: false });
    expect(phone).toBe("+919876543210");
    expect(typeof idempotencyKey).toBe("string");
    expect(target).toBe(
      `/inventory/locations?blocked=LOCATION_HAS_STOCK&blocked_location=${STORE_ID}&action=view_location_stock&action=transfer_stock`,
    );
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("maps in-transit transfer blocks to the view_transfers action", async () => {
    mocks.apiPatch.mockRejectedValue(
      new mocks.ApiError(
        "STORE-1 has stock in transit on a dispatched transfer.",
        409,
        "LOCATION_HAS_TRANSIT",
        [],
        ["view_transfers"],
      ),
    );
    const target = await captureRedirect(() =>
      toggleLocationAction(toggleForm()),
    );
    expect(target).toBe(
      `/inventory/locations?blocked=LOCATION_HAS_TRANSIT&blocked_location=${STORE_ID}&action=view_transfers`,
    );
  });

  it("keeps the ordinary error redirect for other failures and redirects on success", async () => {
    mocks.apiPatch.mockRejectedValueOnce(
      new mocks.ApiError("Stock location not found.", 404, "NOT_FOUND"),
    );
    let target = await captureRedirect(() => toggleLocationAction(toggleForm()));
    expect(target).toBe(
      "/inventory/locations?error=Stock%20location%20not%20found.",
    );

    mocks.apiPatch.mockReset();
    mocks.apiPatch.mockResolvedValue({ id: STORE_ID });
    vi.mocked(revalidatePath).mockClear();
    vi.mocked(redirect).mockReset();
    target = await captureRedirect(() => toggleLocationAction(toggleForm()));
    expect(revalidatePath).toHaveBeenCalledWith("/inventory/locations");
    expect(target).toBe("/inventory/locations?updated=1");
  });
});

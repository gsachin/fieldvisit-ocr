// @vitest-environment jsdom
/**
 * G07 / MDA-003: location create form maps backend field errors inline,
 * highlights/focuses the invalid link and preserves typed values.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actionMocks = vi.hoisted(() => ({
  createLocationAction: vi.fn(),
}));

vi.mock("@/app/(app)/inventory/locations/actions", () => actionMocks);

import { LOCATION_LINK_HELP } from "@/lib/location-form";
import { LocationCreateForm } from "./LocationCreateForm";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const STORE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const LOCATIONS = [
  {
    id: STORE_ID,
    code: "STORE-1",
    name: "Central Store",
    kind: "stores",
    active: true,
    user_id: null,
    warehouse_location_id: null,
  },
];

const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const NEW_USER_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ENGINEERS = [
  { id: USER_ID, name: "Field User", employee_code: "EMP-01" },
  { id: NEW_USER_ID, name: "Second Engineer", employee_code: null },
];

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  actionMocks.createLocationAction.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

function input(id: string): HTMLInputElement {
  const element = container.querySelector(`#${id}`);
  if (!element) throw new Error(`missing input ${id}`);
  return element as HTMLInputElement;
}

async function renderForm() {
  await act(async () => {
    root.render(
      createElement(LocationCreateForm, {
        locations: LOCATIONS,
        engineers: ENGINEERS,
      }),
    );
  });
}

async function typeInput(id: string, value: string) {
  const target = input(id);
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(target, value);
    target.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function selectValue(id: string, value: string) {
  const target = container.querySelector(`#${id}`) as HTMLSelectElement;
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(target, value);
    target.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function submitForm() {
  const form = container.querySelector("form.location-create-form");
  if (!form) throw new Error("missing form");
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("LocationCreateForm", () => {
  it("shows kind-dependent required user and warehouse controls", async () => {
    await renderForm();

    const kind = container.querySelector<HTMLSelectElement>("#location-kind");
    expect(kind).not.toBeNull();

    await selectValue("location-kind", "van");

    const warehouse = container.querySelector<HTMLSelectElement>("#location-warehouse");
    expect(warehouse?.required).toBe(true);
    expect(container.textContent).toContain("STORE-1 · Central Store");

    await selectValue("location-kind", "engineer");

    const user = container.querySelector<HTMLSelectElement>("#location-user");
    expect(user?.tagName).toBe("SELECT");
    expect(user?.required).toBe(true);
    const userOptions = Array.from(user?.querySelectorAll("option") ?? []);
    expect(userOptions[0]?.textContent).toBe("Choose an active engineer");
    expect(userOptions[1]?.textContent).toBe("Field User (EMP-01)");
    expect(userOptions[1]?.value).toBe(USER_ID);
    expect(userOptions[2]?.textContent).toBe("Second Engineer");
  });

  it("explains each kind's link field and removes code-vs-UUID confusion", async () => {
    await renderForm();

    // Stores: no link inputs, explicit no-link guidance.
    expect(container.querySelector("#location-kind-hint")?.textContent).toBe(
      LOCATION_LINK_HELP.stores,
    );
    expect(container.querySelector("#location-user")).toBeNull();
    expect(container.querySelector("#location-warehouse")).toBeNull();

    // Engineer: selectable active engineers by name/employee code, no UUID typing.
    await selectValue("location-kind", "engineer");
    expect(container.querySelector("#location-kind-hint")).toBeNull();
    const user = container.querySelector<HTMLSelectElement>("#location-user");
    expect(user?.tagName).toBe("SELECT");
    expect(user?.getAttribute("aria-describedby")).toContain("location-user-hint");
    expect(container.querySelector("#location-user-hint")?.textContent).toBe(
      LOCATION_LINK_HELP.engineer,
    );
    expect(LOCATION_LINK_HELP.engineer).toContain("active engineer");
    expect(LOCATION_LINK_HELP.engineer).not.toContain("UUID");
    expect(container.textContent).toContain("Field User (EMP-01)");

    // Van: warehouse is a select of active Stores by code · name (not typed ID).
    await selectValue("location-kind", "van");
    const warehouse = container.querySelector<HTMLSelectElement>("#location-warehouse");
    expect(warehouse?.tagName).toBe("SELECT");
    expect(container.querySelector("#location-warehouse-hint")?.textContent).toBe(
      LOCATION_LINK_HELP.van,
    );
    expect(LOCATION_LINK_HELP.van).toContain("ND-STORE");
    expect(warehouse?.getAttribute("aria-describedby")).toBe(
      "location-warehouse-hint",
    );
    const options = Array.from(warehouse?.querySelectorAll("option") ?? []);
    expect(options[0]?.textContent).toBe("Choose an active stores location");
    expect(options[1]?.textContent).toBe("STORE-1 · Central Store");
    expect(options[1]?.value).toBe(STORE_ID);
  });

  it("validates the engineer link inline, focuses the invalid field and preserves values", async () => {
    await renderForm();
    await typeInput("location-code", "ENG-1");
    await typeInput("location-name", "Engineer Kit");
    await selectValue("location-kind", "engineer");

    await submitForm();

    expect(actionMocks.createLocationAction).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Choose the engineer's user ID.");
    const user = container.querySelector<HTMLSelectElement>("#location-user");
    expect(user?.getAttribute("aria-invalid")).toBe("true");
    expect(user?.getAttribute("aria-describedby")).toContain("location-user-error");
    expect(user?.getAttribute("aria-describedby")).toContain("location-user-hint");
    expect(container.querySelector("#location-user-error")?.textContent).toBe(
      "Choose the engineer's user ID.",
    );
    expect(document.activeElement).toBe(user);
    expect(input("location-code").value).toBe("ENG-1");
    expect(input("location-name").value).toBe("Engineer Kit");
  });

  it("shows server field errors inline beside the picker, focuses it and keeps selected values", async () => {
    actionMocks.createLocationAction.mockResolvedValue({
      error: null,
      code: "VALIDATION_FAILED",
      fieldErrors: { userId: "Choose an active user." },
    });
    await renderForm();
    await typeInput("location-code", "ENG-2");
    await typeInput("location-name", "Engineer Kit 2");
    await selectValue("location-kind", "engineer");
    await selectValue("location-user", USER_ID);

    await submitForm();
    await flush();

    expect(actionMocks.createLocationAction).toHaveBeenCalledTimes(1);
    const formData = actionMocks.createLocationAction.mock.calls[0]?.[1] as FormData;
    expect(formData.get("code")).toBe("ENG-2");
    expect(formData.get("name")).toBe("Engineer Kit 2");
    expect(formData.get("kind")).toBe("engineer");
    expect(formData.get("userId")).toBe(USER_ID);
    expect(formData.has("warehouseId")).toBe(false);

    const user = container.querySelector<HTMLSelectElement>("#location-user");
    expect(container.querySelector("#location-user-error")?.textContent).toBe(
      "Choose an active user.",
    );
    expect(user?.getAttribute("aria-invalid")).toBe("true");
    expect(user?.getAttribute("aria-describedby")).toBe(
      "location-user-hint location-user-error",
    );
    expect(document.activeElement).toBe(user);
    expect(input("location-code").value).toBe("ENG-2");
    expect(input("location-name").value).toBe("Engineer Kit 2");
    expect(user?.value).toBe(USER_ID);

    // Choosing another engineer clears the stale server error inline.
    await selectValue("location-user", NEW_USER_ID);
    expect(container.querySelector("#location-user-error")).toBeNull();
    expect(user?.getAttribute("aria-invalid")).toBe("false");
    expect(user?.value).toBe(NEW_USER_ID);
  });

  it("keeps van kind, warehouse selection and typed values across local and backend failures", async () => {
    actionMocks.createLocationAction.mockResolvedValue({
      error: null,
      code: "VALIDATION_FAILED",
      fieldErrors: { warehouseId: "Choose an active stores location." },
    });
    await renderForm();
    await typeInput("location-code", "VAN-9");
    await typeInput("location-name", "North Van");
    await selectValue("location-kind", "van");

    // Local failure: missing warehouse inline, all values and kind stay put.
    await submitForm();
    expect(actionMocks.createLocationAction).not.toHaveBeenCalled();
    expect(container.querySelector("#location-warehouse-error")?.textContent).toBe(
      "Choose the stores location for this van.",
    );
    expect(input("location-code").value).toBe("VAN-9");
    expect(input("location-name").value).toBe("North Van");
    expect(
      container.querySelector<HTMLSelectElement>("#location-kind")?.value,
    ).toBe("van");

    // Backend link rejection: warehouse selection and typed values still stay.
    await selectValue("location-warehouse", STORE_ID);
    await submitForm();
    await flush();

    expect(actionMocks.createLocationAction).toHaveBeenCalledTimes(1);
    const formData = actionMocks.createLocationAction.mock.calls[0]?.[1] as FormData;
    expect(formData.get("kind")).toBe("van");
    expect(formData.get("warehouseId")).toBe(STORE_ID);
    expect(formData.has("userId")).toBe(false);
    expect(input("location-code").value).toBe("VAN-9");
    expect(input("location-name").value).toBe("North Van");
    expect(
      container.querySelector<HTMLSelectElement>("#location-kind")?.value,
    ).toBe("van");
    const warehouse = container.querySelector<HTMLSelectElement>("#location-warehouse");
    expect(warehouse?.value).toBe(STORE_ID);
    expect(warehouse?.getAttribute("aria-invalid")).toBe("true");
    expect(warehouse?.getAttribute("aria-describedby")).toBe(
      "location-warehouse-hint location-warehouse-error",
    );
    expect(container.querySelector("#location-warehouse-error")?.textContent).toBe(
      "Choose an active stores location.",
    );
    expect(document.activeElement).toBe(warehouse);
  });

  it("keeps engineer kind and user id when the backend rejects a duplicate code", async () => {
    actionMocks.createLocationAction.mockResolvedValue({
      error: null,
      code: "LOCATION_ALREADY_EXISTS",
      fieldErrors: { code: "A stock location with this code already exists." },
    });
    await renderForm();
    await typeInput("location-code", "ENG-7");
    await typeInput("location-name", "Engineer Kit 7");
    await selectValue("location-kind", "engineer");
    await selectValue("location-user", USER_ID);

    await submitForm();
    await flush();

    expect(actionMocks.createLocationAction).toHaveBeenCalledTimes(1);
    expect(input("location-code").value).toBe("ENG-7");
    expect(input("location-name").value).toBe("Engineer Kit 7");
    expect(
      container.querySelector<HTMLSelectElement>("#location-kind")?.value,
    ).toBe("engineer");
    expect(
      container.querySelector<HTMLSelectElement>("#location-user")?.value,
    ).toBe(USER_ID);
    expect(input("location-code").getAttribute("aria-invalid")).toBe("true");
    expect(container.querySelector("#location-code-error")?.textContent).toBe(
      "A stock location with this code already exists.",
    );
    expect(document.activeElement).toBe(input("location-code"));
  });

  it("shows a general error banner without losing the submitted values", async () => {
    actionMocks.createLocationAction.mockResolvedValue({
      error: "The location could not be created.",
      code: "UNKNOWN",
      fieldErrors: {},
    });
    await renderForm();
    await typeInput("location-code", "STORE-2");
    await typeInput("location-name", "Backup Store");

    await submitForm();
    await flush();

    expect(container.textContent).toContain("The location could not be created.");
    expect(container.querySelector("#location-code-error")).toBeNull();
    expect(input("location-code").value).toBe("STORE-2");
    expect(input("location-name").value).toBe("Backup Store");
  });
});

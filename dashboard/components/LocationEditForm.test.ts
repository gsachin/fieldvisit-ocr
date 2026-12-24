// @vitest-environment jsdom
/**
 * G07 / MDA-012: per-row location edit form switches link selectors by Kind,
 * maps validation/API errors inline, focuses the first invalid field and
 * preserves entered values.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { StockLocation } from "@/domain/types";
import { LOCATION_LINK_HELP, type LocationFormState } from "@/lib/location-form";
import { LocationEditForm } from "./LocationEditForm";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

const STORE_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const VAN_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const ENGINEER_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const USER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const NEW_USER_ID = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const INACTIVE_USER_ID = "99999999-9999-4999-8999-999999999999";
const ENGINEERS = [
  { id: USER_ID, name: "Field User", employee_code: "EMP-01" },
  { id: NEW_USER_ID, name: "Second Engineer", employee_code: null },
];

const STORE: StockLocation = {
  id: STORE_ID,
  code: "STORE-1",
  name: "Central Store",
  kind: "stores",
  active: true,
  user_id: null,
  warehouse_location_id: null,
  user_name: null,
  warehouse_location_code: null,
  warehouse_location_name: null,
};

const VAN: StockLocation = {
  id: VAN_ID,
  code: "VAN-1",
  name: "North Van",
  kind: "van",
  active: true,
  user_id: null,
  warehouse_location_id: STORE_ID,
  user_name: null,
  warehouse_location_code: "STORE-1",
  warehouse_location_name: "Central Store",
};

const ENGINEER: StockLocation = {
  id: ENGINEER_ID,
  code: "ENG-1",
  name: "Engineer Kit",
  kind: "engineer",
  active: true,
  user_id: USER_ID,
  warehouse_location_id: null,
  user_name: "Field User",
  warehouse_location_code: null,
  warehouse_location_name: null,
};

const LOCATIONS = [STORE, VAN, ENGINEER];

let container: HTMLDivElement;
let root: Root;
let action: ReturnType<typeof vi.fn>;

beforeEach(() => {
  action = vi.fn();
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

function select(id: string): HTMLSelectElement {
  const element = container.querySelector(`#${id}`);
  if (!element) throw new Error(`missing select ${id}`);
  return element as HTMLSelectElement;
}

async function renderForm(location: StockLocation) {
  await act(async () => {
    root.render(
      createElement(LocationEditForm, {
        key: location.id,
        location,
        locations: LOCATIONS,
        engineers: ENGINEERS,
        action: action as unknown as (
          state: LocationFormState,
          formData: FormData,
        ) => Promise<LocationFormState>,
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
  const target = select(id);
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
  const form = container.querySelector("form.location-edit-form");
  if (!form) throw new Error("missing edit form");
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("LocationEditForm", () => {
  it("renders immutable code, kind-specific link controls and current names", async () => {
    await renderForm(ENGINEER);
    expect(container.textContent).toContain(
      "Location code ENG-1 cannot be changed.",
    );
    expect(input(`location-edit-${ENGINEER_ID}-name`).value).toBe("Engineer Kit");
    const user = select(`location-edit-${ENGINEER_ID}-user`);
    expect(user.value).toBe(USER_ID);
    expect(user.required).toBe(true);
    const userOptions = Array.from(user.querySelectorAll("option"));
    expect(userOptions[0]?.textContent).toBe("Choose an active engineer");
    expect(userOptions[1]?.textContent).toBe("Field User (EMP-01)");
    expect(userOptions[1]?.value).toBe(USER_ID);
    expect(userOptions[2]?.textContent).toBe("Second Engineer");
    expect(userOptions.some((option) => option.value === INACTIVE_USER_ID)).toBe(
      false,
    );
    const userHint = container.querySelector(
      `#location-edit-${ENGINEER_ID}-user-hint`,
    )?.textContent;
    expect(userHint).toContain(LOCATION_LINK_HELP.engineer);
    expect(userHint).not.toContain("UUID");
    expect(userHint).toContain("Current link: Field User.");
    expect(container.querySelector(`#location-edit-${ENGINEER_ID}-warehouse`)).toBeNull();

    await renderForm(VAN);
    const warehouse = select(`location-edit-${VAN_ID}-warehouse`);
    expect(warehouse.value).toBe(STORE_ID);
    expect(warehouse.required).toBe(true);
    const options = Array.from(warehouse.querySelectorAll("option"));
    expect(options[1]?.textContent).toBe("STORE-1 · Central Store");
    const vanHint = container.querySelector(
      `#location-edit-${VAN_ID}-warehouse-hint`,
    )?.textContent;
    expect(vanHint).toContain(LOCATION_LINK_HELP.van);
    expect(vanHint).toContain("Current link: STORE-1 · Central Store.");
    expect(container.querySelector(`#location-edit-${VAN_ID}-user`)).toBeNull();

    await renderForm(STORE);
    expect(container.querySelector(`#location-edit-${STORE_ID}-user`)).toBeNull();
    expect(
      container.querySelector(`#location-edit-${STORE_ID}-warehouse`),
    ).toBeNull();
    expect(
      container.querySelector(`#location-edit-${STORE_ID}-kind-hint`)?.textContent,
    ).toBe(LOCATION_LINK_HELP.stores);
  });

  it("switches link inputs when Kind changes and submits the new kind payload", async () => {
    action.mockResolvedValue({
      error: null,
      code: null,
      fieldErrors: {},
    });
    await renderForm(STORE);

    await selectValue(`location-edit-${STORE_ID}-kind`, "engineer");
    const user = select(`location-edit-${STORE_ID}-user`);
    expect(user.required).toBe(true);
    expect(container.querySelector(`#location-edit-${STORE_ID}-warehouse`)).toBeNull();

    await selectValue(`location-edit-${STORE_ID}-kind`, "van");
    expect(select(`location-edit-${STORE_ID}-warehouse`).required).toBe(true);
    expect(container.querySelector(`#location-edit-${STORE_ID}-user`)).toBeNull();

    await selectValue(`location-edit-${STORE_ID}-kind`, "engineer");
    await selectValue(`location-edit-${STORE_ID}-user`, NEW_USER_ID);
    await submitForm();
    await flush();

    expect(action).toHaveBeenCalledTimes(1);
    const formData = action.mock.calls[0]?.[1] as FormData;
    expect(formData.get("locationId")).toBe(STORE_ID);
    expect(formData.get("previousKind")).toBe("stores");
    expect(formData.get("kind")).toBe("engineer");
    expect(formData.get("userId")).toBe(NEW_USER_ID);
    expect(formData.has("warehouseId")).toBe(false);
    expect(formData.get("name")).toBe("Central Store");
  });

  it("shows inline field errors, focuses the invalid field and preserves values", async () => {
    await renderForm(ENGINEER);
    await typeInput(`location-edit-${ENGINEER_ID}-name`, "Engineer Kit Renamed");
    await selectValue(`location-edit-${ENGINEER_ID}-user`, "");

    await submitForm();

    expect(action).not.toHaveBeenCalled();
    const user = select(`location-edit-${ENGINEER_ID}-user`);
    expect(container.querySelector(`#location-edit-${ENGINEER_ID}-user-error`)?.textContent).toBe(
      "Choose the engineer's user ID.",
    );
    expect(user.getAttribute("aria-invalid")).toBe("true");
    expect(user.getAttribute("aria-describedby")).toBe(
      `location-edit-${ENGINEER_ID}-user-hint location-edit-${ENGINEER_ID}-user-error`,
    );
    expect(document.activeElement).toBe(user);
    expect(input(`location-edit-${ENGINEER_ID}-name`).value).toBe(
      "Engineer Kit Renamed",
    );

    await selectValue(`location-edit-${ENGINEER_ID}-kind`, "van");
    await submitForm();
    expect(action).not.toHaveBeenCalled();
    const warehouse = select(`location-edit-${ENGINEER_ID}-warehouse`);
    expect(
      container.querySelector(`#location-edit-${ENGINEER_ID}-warehouse-error`)?.textContent,
    ).toBe("Choose the stores location for this van.");
    expect(document.activeElement).toBe(warehouse);
    expect(input(`location-edit-${ENGINEER_ID}-name`).value).toBe(
      "Engineer Kit Renamed",
    );
  });

  it("keeps the current linked engineer selectable when inactive or missing from active options", async () => {
    await renderForm({
      ...ENGINEER,
      user_id: INACTIVE_USER_ID,
      user_name: "Former Engineer",
    });
    const user = select(`location-edit-${ENGINEER_ID}-user`);
    expect(user.value).toBe(INACTIVE_USER_ID);
    const options = Array.from(user.querySelectorAll("option"));
    const current = options.find((option) => option.value === INACTIVE_USER_ID);
    expect(current?.textContent).toContain("Former Engineer");
    expect(current?.textContent).toContain("(inactive or unavailable)");
    const hint = container.querySelector(
      `#location-edit-${ENGINEER_ID}-user-hint`,
    )?.textContent;
    expect(hint).toContain("Current link: Former Engineer.");
  });

  it("maps server field errors inline beside the link and preserves edited values", async () => {
    action.mockResolvedValue({
      error: null,
      code: "VALIDATION_FAILED",
      fieldErrors: { warehouseId: "Choose an active stores location." },
    });
    await renderForm(VAN);
    await typeInput(`location-edit-${VAN_ID}-name`, "Renamed Van");

    await submitForm();
    await flush();

    expect(action).toHaveBeenCalledTimes(1);
    const formData = action.mock.calls[0]?.[1] as FormData;
    expect(formData.get("locationId")).toBe(VAN_ID);
    expect(formData.get("previousKind")).toBe("van");
    expect(formData.get("name")).toBe("Renamed Van");
    expect(formData.get("kind")).toBe("van");
    expect(formData.get("warehouseId")).toBe(STORE_ID);

    const warehouse = select(`location-edit-${VAN_ID}-warehouse`);
    expect(
      container.querySelector(`#location-edit-${VAN_ID}-warehouse-error`)?.textContent,
    ).toBe("Choose an active stores location.");
    expect(warehouse.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(warehouse);
    expect(input(`location-edit-${VAN_ID}-name`).value).toBe("Renamed Van");
    expect(warehouse.value).toBe(STORE_ID);

    // Editing the highlighted link clears the stale server error inline.
    await selectValue(`location-edit-${VAN_ID}-warehouse`, "");
    expect(
      container.querySelector(`#location-edit-${VAN_ID}-warehouse-error`),
    ).toBeNull();
    expect(warehouse.getAttribute("aria-invalid")).toBe("false");
  });
});

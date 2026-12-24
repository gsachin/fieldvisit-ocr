// @vitest-environment jsdom

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/(app)/inventory/locations/actions", () => ({
  createLocationAction: vi.fn(),
}));

import { LocationCreateForm } from "./LocationCreateForm";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe("LocationCreateForm", () => {
  it("shows kind-dependent required user and warehouse controls", async () => {
    await act(async () => {
      root.render(createElement(LocationCreateForm, {
        locations: [{
          id: "store-1",
          code: "STORE-1",
          name: "Central Store",
          kind: "stores",
          active: true,
          user_id: null,
          warehouse_location_id: null,
        }],
      }));
    });

    const kind = container.querySelector<HTMLSelectElement>("#location-kind");
    expect(kind).not.toBeNull();

    await act(async () => {
      kind!.value = "van";
      kind!.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const warehouse = container.querySelector<HTMLSelectElement>("#location-warehouse");
    expect(warehouse?.required).toBe(true);
    expect(container.textContent).toContain("STORE-1 · Central Store");

    await act(async () => {
      kind!.value = "engineer";
      kind!.dispatchEvent(new Event("change", { bubbles: true }));
    });

    const user = container.querySelector<HTMLInputElement>("#location-user");
    expect(user?.required).toBe(true);
    expect(user?.getAttribute("placeholder")).toBe("Active user UUID");
  });
});

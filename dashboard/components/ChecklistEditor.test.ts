// @vitest-environment jsdom
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ChecklistEditor } from "./ChecklistEditor";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

function Harness({ initial }: { initial: string[] }) {
  const [items, setItems] = useState(initial);
  return createElement(ChecklistEditor, {
    idPrefix: "test",
    items,
    onChange: setItems,
  });
}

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

async function render(initial: string[]) {
  await act(async () => {
    root.render(createElement(Harness, { initial }));
  });
}

function button(text: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll("button")).find(
    (candidate) => candidate.textContent?.trim() === text,
  );
  if (!found) throw new Error(`missing button ${text}`);
  return found;
}

function buttonByLabel(label: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll("button")).find(
    (candidate) => candidate.getAttribute("aria-label") === label,
  );
  if (!found) throw new Error(`missing aria button ${label}`);
  return found;
}

async function click(element: HTMLElement) {
  await act(async () => {
    element.click();
  });
}

describe("ChecklistEditor Flow 17", () => {
  it("shows Checklist items legend, exact hint, blank-ignored count and preview", async () => {
    await render(["Check power", "   ", "Check network"]);
    const editor = container.querySelector("fieldset.checklist-editor") as HTMLElement;
    expect(editor.querySelector("legend")?.textContent).toBe("Checklist items");
    expect(editor.textContent).toContain(
      "Engineers tick these items before completing a visit. Up to 50 items, 200 characters each. Blank rows are ignored.",
    );
    expect(editor.textContent).toContain("2 items · max 50");
    expect(editor.textContent).toContain("☐ Check power");
    expect(editor.textContent).toContain("☐ Check network");
    await act(async () => {
      const row = editor.querySelectorAll("input")[1] as HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      )?.set;
      setter?.call(row, "Check cable");
      row.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(editor.textContent).toContain("3 items · max 50");
    await click(button("Add item"));
    expect(editor.textContent).toContain("3 items · max 50");
  });

  it("disables Add item at 50 non-empty items and re-enables after removal", async () => {
    await render(Array.from({ length: 50 }, (_, index) => `Item ${index + 1}`));
    const editor = container.querySelector("fieldset.checklist-editor") as HTMLElement;
    expect(editor.textContent).toContain("50 items · max 50 (limit reached)");
    const add = button("Add item");
    expect(add.disabled).toBe(true);
    await click(add);
    expect(editor.querySelectorAll(".checklist-row").length).toBe(50);
    await click(buttonByLabel("Remove item 50"));
    expect(editor.querySelectorAll(".checklist-row").length).toBe(49);
    expect(button("Add item").disabled).toBe(false);
  });

  it("shows 200-character and duplicate errors and reorders/removes values", async () => {
    await render(["x".repeat(201), "Same", "Same"]);
    const editor = container.querySelector("fieldset.checklist-editor") as HTMLElement;
    expect(editor.textContent).toContain(
      "Keep each item to 200 characters or fewer.",
    );
    expect(editor.textContent).toContain("Duplicate item — remove one.");
    expect(editor.querySelector(".field-error[role='alert']")?.textContent).toContain(
      "Fix the highlighted checklist items before saving.",
    );

    await act(async () => root.unmount());
    root = createRoot(container);
    await render(["A", "B", "C"]);
    await click(buttonByLabel("Move item 2 down"));
    let values = Array.from(
      container.querySelectorAll<HTMLInputElement>(".checklist-row input"),
    ).map((input) => input.value);
    expect(values).toEqual(["A", "C", "B"]);
    await click(buttonByLabel("Remove item 3"));
    values = Array.from(
      container.querySelectorAll<HTMLInputElement>(".checklist-row input"),
    ).map((input) => input.value);
    expect(values).toEqual(["A", "C"]);
  });
});

// @vitest-environment jsdom
/**
 * G10 / MDA-017..019, MDA-022, MDA-027, MDA-293: equipment model review form
 * uses three explained radio options with no default decision, a searchable
 * brand-grouped model combobox shown only for Link, single-match preselect,
 * reject confirmation, inline backend errors and stable idempotency keys.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  reviewModelAction: vi.fn(),
}));

vi.mock("@/app/(app)/equipment/review/actions", () => ({
  reviewModelAction: (...args: unknown[]) => mocks.reviewModelAction(...args),
}));

import type { Model } from "@/domain/types";
import type { ModelReviewState } from "@/lib/model-review";
import { ModelReviewForm } from "./ModelReviewForm";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

if (typeof HTMLDialogElement !== "undefined") {
  HTMLDialogElement.prototype.showModal = function showModal(
    this: HTMLDialogElement,
  ) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
}

const models: Model[] = [
  {
    id: "m1",
    product_code: "ANITA-CT-64",
    name: "Anita CT 64",
    brand: "Anita",
    family: "CT",
    active: true,
    public_description: null,
    website_published: true,
  },
  {
    id: "m2",
    product_code: "SIEMENS-MR-1",
    name: "Siemens MR 1",
    brand: "Siemens",
    family: "MRI",
    active: true,
    public_description: null,
    website_published: false,
  },
  {
    id: "m3",
    product_code: "ANITA-MRI-3T",
    name: "Anita MRI 3T",
    brand: "Anita",
    family: "MRI",
    active: true,
    public_description: null,
    website_published: false,
  },
  {
    id: "m4",
    product_code: "INACTIVE",
    name: "Inactive model",
    brand: "Anita",
    family: "CT",
    active: false,
    public_description: null,
    website_published: false,
  },
];

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  mocks.reviewModelAction.mockReset();
  mocks.reviewModelAction.mockResolvedValue({
    error: null,
    fieldErrors: {},
  } satisfies ModelReviewState);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function render(props: Partial<Parameters<typeof ModelReviewForm>[0]> = {}) {
  await act(async () => {
    root.render(
      createElement(ModelReviewForm, {
        equipmentId: "eq-1",
        models,
        equipmentMake: "Anita",
        equipmentLabel: "Anita · CT 64 · SN ANITA-1",
        returnTo: "/equipment/review?q=Anita",
        ...props,
      }),
    );
  });
}

function inputEl(id: string): HTMLInputElement {
  const element = container.querySelector(`#${id}`) as HTMLInputElement | null;
  if (!element) throw new Error(`missing input ${id}`);
  return element;
}

function buttonByText(label: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll("button")).find(
    (button) => button.textContent?.trim() === label,
  );
  if (!found) throw new Error(`missing button ${label}`);
  return found as HTMLButtonElement;
}

function radio(value: string): HTMLInputElement {
  const found = container.querySelector(
    `input[type="radio"][value="${value}"]`,
  ) as HTMLInputElement | null;
  if (!found) throw new Error(`missing radio ${value}`);
  return found;
}

async function chooseDecision(value: string) {
  const input = radio(value);
  await act(async () => {
    input.click();
  });
}

async function setInput(id: string, value: string) {
  const element = inputEl(id);
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function clickOption(predicate: (text: string) => boolean) {
  const option = Array.from(
    container.querySelectorAll<HTMLElement>('[role="option"]'),
  ).find((item) => predicate(item.textContent ?? ""));
  if (!option) {
    throw new Error(
      `missing option; options: ${Array.from(
        container.querySelectorAll('[role="option"]'),
      )
        .map((item) => item.textContent)
        .join(" | ")}`,
    );
  }
  await act(async () => {
    option.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

async function submitForm() {
  const form = container.querySelector("form.model-review-form");
  if (!form) throw new Error("missing form");
  await act(async () => {
    form.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });
}

function rejectDialog(): HTMLDialogElement {
  const dialog = container.querySelector(
    "dialog.confirm-dialog",
  ) as HTMLDialogElement | null;
  if (!dialog) throw new Error("missing reject dialog");
  return dialog;
}

function lastFormData(): FormData {
  const call = mocks.reviewModelAction.mock.calls.at(-1) as [
    ModelReviewState,
    FormData,
  ];
  return call[1];
}

describe("ModelReviewForm G10", () => {
  it("offers three explained radio decisions with no default and no model picker until Link is chosen", async () => {
    await render();
    const radios = Array.from(
      container.querySelectorAll<HTMLInputElement>('input[type="radio"]'),
    );
    expect(radios).toHaveLength(3);
    expect(radios.every((item) => !item.checked)).toBe(true);
    expect(container.textContent).toContain(
      "Link to catalogue model — replace printed text",
    );
    expect(container.textContent).toContain(
      "Approve printed text — keep free text, no catalogue link",
    );
    expect(container.textContent).toContain(
      "Reject printed text — flag for correction",
    );
    expect(container.textContent).toContain(
      "Replaces the printed model text with the selected catalogue model name",
    );
    const submit = buttonByText("Choose a decision");
    expect(submit.disabled).toBe(true);
    expect(container.querySelector("#model-review-eq-1-model")).toBeNull();

    await chooseDecision("approve_text");
    expect(buttonByText("Approve printed text").disabled).toBe(false);
    expect(container.querySelector("#model-review-eq-1-model")).toBeNull();
    expect(container.textContent).toContain(
      "Keeps the free-text model printed on the nameplate",
    );

    await chooseDecision("reject");
    expect(container.querySelector("#model-review-eq-1-model")).toBeNull();
    expect(container.textContent).toContain("Review note (required)");
    expect(buttonByText("Reject printed text…").disabled).toBe(false);

    await chooseDecision("link");
    expect(container.querySelector("#model-review-eq-1-model")).not.toBeNull();
    expect(buttonByText("Link catalogue model & approve").disabled).toBe(false);
  });

  it("blocks submit without a choice even if a submit event is dispatched", async () => {
    await render();
    await submitForm();
    expect(mocks.reviewModelAction).not.toHaveBeenCalled();
    expect(container.textContent).toContain(
      "Choose a review decision before submitting.",
    );
  });

  it("preselects an obvious single model match for Link and submits it", async () => {
    await render({ suggestedModelId: "m1" });
    await chooseDecision("link");
    const picker = inputEl("model-review-eq-1-model");
    expect(picker.value).toBe("Anita CT 64 (ANITA-CT-64)");
    expect(container.textContent).toContain(
      "Selected: Anita CT 64 (ANITA-CT-64)",
    );
    await submitForm();
    expect(mocks.reviewModelAction).toHaveBeenCalledTimes(1);
    const data = lastFormData();
    expect(data.get("decision")).toBe("link");
    expect(data.get("modelId")).toBe("m1");
  });

  it("searches brand-grouped models, can show all brands and selects via option click", async () => {
    await render();
    await chooseDecision("link");
    const picker = inputEl("model-review-eq-1-model");
    await act(async () => {
      picker.focus();
    });
    expect(container.querySelector("#model-review-eq-1-model-listbox")).not.toBeNull();
    expect(container.textContent).toContain("Anita");
    expect(container.textContent).not.toContain("SIEMENS-MR-1");
    expect(container.textContent).toContain(
      "Showing 2 of 2 Anita models matching this equipment's make.",
    );

    await act(async () => {
      buttonByText("Show all brands (3)").click();
    });
    expect(container.textContent).toContain("SIEMENS-MR-1");

    await setInput("model-review-eq-1-model", "siemens");
    await clickOption((text) => text.includes("Siemens MR 1"));
    expect(inputEl("model-review-eq-1-model").value).toBe(
      "Siemens MR 1 (SIEMENS-MR-1)",
    );
    await submitForm();
    expect(lastFormData().get("modelId")).toBe("m2");
  });

  it("supports keyboard selection in the model combobox", async () => {
    await render();
    await chooseDecision("link");
    const picker = inputEl("model-review-eq-1-model");
    await act(async () => {
      picker.focus();
      picker.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
      );
    });
    await act(async () => {
      picker.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    expect(inputEl("model-review-eq-1-model").value).toContain("(");
    await submitForm();
    expect(["m1", "m3"]).toContain(lastFormData().get("modelId"));
  });

  it("validates link requires a model before submitting and keeps typed values", async () => {
    await render();
    await chooseDecision("link");
    await setInput("model-review-eq-1-note", "Checked nameplate photo");
    await setInput("model-review-eq-1-model", "no such model");
    await submitForm();
    expect(mocks.reviewModelAction).not.toHaveBeenCalled();
    expect(container.textContent).toContain(
      "Choose a catalogue model to link.",
    );
    expect(inputEl("model-review-eq-1-model").getAttribute("aria-invalid")).toBe(
      "true",
    );
    expect(inputEl("model-review-eq-1-note").value).toBe(
      "Checked nameplate photo",
    );
    expect(radio("link").checked).toBe(true);
  });

  it("blocks reject without a note and opens no confirmation", async () => {
    await render();
    await chooseDecision("reject");
    await submitForm();
    expect(mocks.reviewModelAction).not.toHaveBeenCalled();
    expect(container.textContent).toContain(
      "Add a note explaining why the printed model text is rejected.",
    );
    expect(rejectDialog().hasAttribute("open")).toBe(false);
  });

  it("requires reject confirmation, preserves values after a server error and reuses the idempotency key", async () => {
    const first = deferred<ModelReviewState>();
    mocks.reviewModelAction.mockImplementationOnce(() => first.promise);

    await render();
    await chooseDecision("reject");
    await setInput("model-review-eq-1-note", "Not an Anita model.");
    await submitForm();
    expect(mocks.reviewModelAction).not.toHaveBeenCalled();
    const dialog = rejectDialog();
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.textContent).toContain("Reject printed model text?");
    expect(dialog.textContent).toContain("Anita · CT 64 · SN ANITA-1");
    expect(dialog.textContent).toContain("Not an Anita model.");

    await act(async () => {
      buttonByText("Confirm rejection").click();
    });
    expect(dialog.hasAttribute("open")).toBe(false);
    expect(mocks.reviewModelAction).toHaveBeenCalledTimes(1);
    const data = lastFormData();
    expect(data.get("equipmentId")).toBe("eq-1");
    expect(data.get("decision")).toBe("reject");
    expect(data.get("modelId")).toBe("");
    expect(data.get("note")).toBe("Not an Anita model.");
    expect(data.get("returnTo")).toBe("/equipment/review?q=Anita");
    expect(data.get("equipmentLabel")).toBeNull();
    const firstKey = data.get("idempotencyKey");
    expect(typeof firstKey).toBe("string");
    expect(firstKey).toBeTruthy();

    await act(async () => {
      first.resolve({
        error: null,
        fieldErrors: { note: "Backend wants more detail." },
      });
    });
    expect(container.textContent).toContain("Backend wants more detail.");
    expect(inputEl("model-review-eq-1-note").value).toBe("Not an Anita model.");
    expect(radio("reject").checked).toBe(true);

    await submitForm();
    expect(rejectDialog().hasAttribute("open")).toBe(true);
    await act(async () => {
      buttonByText("Confirm rejection").click();
    });
    expect(mocks.reviewModelAction).toHaveBeenCalledTimes(2);
    const retryData = lastFormData();
    expect(retryData.get("idempotencyKey")).toBe(firstKey);
    expect(retryData.get("note")).toBe("Not an Anita model.");
  });

  it("renders inline server field errors and keeps the chosen model", async () => {
    mocks.reviewModelAction.mockResolvedValueOnce({
      error: null,
      fieldErrors: { modelId: "Choose an active model." },
    });
    await render();
    await chooseDecision("link");
    await setInput("model-review-eq-1-model", "Anita");
    await clickOption((text) => text.includes("Anita MRI 3T"));
    await submitForm();
    expect(mocks.reviewModelAction).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("Choose an active model.");
    expect(inputEl("model-review-eq-1-model").value).toBe(
      "Anita MRI 3T (ANITA-MRI-3T)",
    );
    expect(inputEl("model-review-eq-1-model").getAttribute("aria-invalid")).toBe(
      "true",
    );

    await setInput("model-review-eq-1-model", "Anita CT");
    expect(container.textContent).not.toContain("Choose an active model.");
    await clickOption((text) => text.includes("Anita CT 64"));
    expect(inputEl("model-review-eq-1-model").value).toBe(
      "Anita CT 64 (ANITA-CT-64)",
    );
  });

  it("sends no model id when approving printed text even if a model was selected", async () => {
    await render({ suggestedModelId: "m1" });
    await chooseDecision("link");
    await chooseDecision("approve_text");
    await setInput("model-review-eq-1-note", "Nameplate checked.");
    await submitForm();
    expect(mocks.reviewModelAction).toHaveBeenCalledTimes(1);
    const data = lastFormData();
    expect(data.get("decision")).toBe("approve_text");
    expect(data.get("modelId")).toBe("");
    expect(data.get("note")).toBe("Nameplate checked.");
  });

  it("disables Link and explains why when the catalogue could not be loaded", async () => {
    await render({ modelsUnavailable: true, models: [] });
    expect(radio("link").disabled).toBe(true);
    expect(radio("approve_text").disabled).toBe(false);
    await chooseDecision("approve_text");
    await submitForm();
    expect(lastFormData().get("decision")).toBe("approve_text");
    expect(lastFormData().get("modelId")).toBe("");
  });
});

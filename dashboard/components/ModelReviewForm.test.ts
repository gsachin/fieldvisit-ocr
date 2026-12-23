// @vitest-environment jsdom
/**
 * G10 / MDA-017..019: equipment model review form preserves values on errors,
 * validates link/reject before submit, requires reject confirmation, disables
 * the catalogue picker outside Link, and states each decision's consequence.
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
    product_code: "ANITA-MRI-3T",
    name: "Anita MRI 3T",
    brand: "Anita",
    family: "MRI",
    active: true,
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

async function render() {
  await act(async () => {
    root.render(
      createElement(ModelReviewForm, {
        equipmentId: "eq-1",
        models,
        equipmentLabel: "Anita · CT 64 · SN ANITA-1",
        returnTo: "/equipment/review?q=Anita",
      }),
    );
  });
}

function selectEl(id: string): HTMLSelectElement {
  const element = container.querySelector(`#${id}`) as HTMLSelectElement | null;
  if (!element) throw new Error(`missing select ${id}`);
  return element;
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

async function setSelect(id: string, value: string) {
  const element = selectEl(id);
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(element, value);
    element.dispatchEvent(new Event("change", { bubbles: true }));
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

async function submitForm() {
  const form = container.querySelector("form.decision-form");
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

describe("ModelReviewForm G10", () => {
  it("states decision consequences and disables the model picker outside Link", async () => {
    await render();
    const decision = selectEl("model-review-eq-1-decision");
    const modelSelect = selectEl("model-review-eq-1-model");
    expect(Array.from(decision.options).map((option) => option.textContent)).toEqual([
      "Link to catalogue model — replace printed text",
      "Approve printed text — keep free text, no catalogue link",
      "Reject printed text — flag for correction",
    ]);
    expect(decision.value).toBe("link");
    expect(modelSelect.disabled).toBe(false);
    expect(container.textContent).toContain(
      "Replaces the printed model text with the selected catalogue model name",
    );
    expect(buttonByText("Link catalogue model & approve")).toBeTruthy();

    await setSelect("model-review-eq-1-decision", "approve_text");
    expect(modelSelect.disabled).toBe(true);
    expect(modelSelect.getAttribute("aria-disabled")).toBe("true");
    expect(container.textContent).toContain(
      "Keeps the free-text model printed on the nameplate",
    );
    expect(buttonByText("Approve printed text")).toBeTruthy();

    await setSelect("model-review-eq-1-decision", "reject");
    expect(modelSelect.disabled).toBe(true);
    expect(container.textContent).toContain(
      "Flags the printed model text as rejected",
    );
    expect(container.textContent).toContain("Review note (required)");
    expect(buttonByText("Reject printed text…")).toBeTruthy();
  });

  it("validates link requires a model before submitting and keeps typed values", async () => {
    await render();
    await setInput("model-review-eq-1-note", "Checked nameplate photo");
    await submitForm();
    expect(mocks.reviewModelAction).not.toHaveBeenCalled();
    expect(container.textContent).toContain(
      "Choose a catalogue model to link.",
    );
    expect(selectEl("model-review-eq-1-model").getAttribute("aria-invalid")).toBe(
      "true",
    );
    expect(selectEl("model-review-eq-1-decision").value).toBe("link");
    expect(inputEl("model-review-eq-1-note").value).toBe(
      "Checked nameplate photo",
    );
  });

  it("blocks reject without a note and opens no confirmation", async () => {
    await render();
    await setSelect("model-review-eq-1-decision", "reject");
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
    await setSelect("model-review-eq-1-decision", "reject");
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
    const [, formData] = mocks.reviewModelAction.mock.calls[0] as [
      ModelReviewState,
      FormData,
    ];
    expect(formData.get("equipmentId")).toBe("eq-1");
    expect(formData.get("decision")).toBe("reject");
    expect(formData.get("modelId")).toBe("");
    expect(formData.get("note")).toBe("Not an Anita model.");
    expect(formData.get("returnTo")).toBe("/equipment/review?q=Anita");
    expect(formData.get("equipmentLabel")).toBe("Anita · CT 64 · SN ANITA-1");
    const firstKey = formData.get("idempotencyKey");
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
    expect(selectEl("model-review-eq-1-decision").value).toBe("reject");

    await submitForm();
    expect(rejectDialog().hasAttribute("open")).toBe(true);
    await act(async () => {
      buttonByText("Confirm rejection").click();
    });
    expect(mocks.reviewModelAction).toHaveBeenCalledTimes(2);
    const [, retryFormData] = mocks.reviewModelAction.mock.calls[1] as [
      ModelReviewState,
      FormData,
    ];
    expect(retryFormData.get("idempotencyKey")).toBe(firstKey);
    expect(retryFormData.get("note")).toBe("Not an Anita model.");
  });

  it("renders inline server field errors and keeps the chosen model", async () => {
    mocks.reviewModelAction.mockResolvedValueOnce({
      error: null,
      fieldErrors: { modelId: "Choose an active model." },
    });
    await render();
    await setSelect("model-review-eq-1-model", "m2");
    await submitForm();
    expect(mocks.reviewModelAction).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("Choose an active model.");
    expect(selectEl("model-review-eq-1-model").value).toBe("m2");
    expect(selectEl("model-review-eq-1-model").getAttribute("aria-invalid")).toBe(
      "true",
    );
    // Editing clears the field error and keeps the new choice.
    await setSelect("model-review-eq-1-model", "m1");
    expect(container.textContent).not.toContain("Choose an active model.");
    expect(selectEl("model-review-eq-1-model").value).toBe("m1");
  });

  it("sends no model id when approving printed text even if a model was selected", async () => {
    await render();
    await setSelect("model-review-eq-1-model", "m1");
    await setSelect("model-review-eq-1-decision", "approve_text");
    await setInput("model-review-eq-1-note", "Nameplate checked.");
    await submitForm();
    expect(mocks.reviewModelAction).toHaveBeenCalledTimes(1);
    const [, formData] = mocks.reviewModelAction.mock.calls[0] as [
      ModelReviewState,
      FormData,
    ];
    expect(formData.get("decision")).toBe("approve_text");
    expect(formData.get("modelId")).toBe("");
    expect(formData.get("modelLabel")).toBe("");
    expect(formData.get("note")).toBe("Nameplate checked.");
  });

  it("sends the selected model label and streams link decisions", async () => {
    await render();
    await setSelect("model-review-eq-1-model", "m1");
    await setInput("model-review-eq-1-note", "Matched nameplate.");
    await submitForm();
    expect(mocks.reviewModelAction).toHaveBeenCalledTimes(1);
    const [, formData] = mocks.reviewModelAction.mock.calls[0] as [
      ModelReviewState,
      FormData,
    ];
    expect(formData.get("decision")).toBe("link");
    expect(formData.get("modelId")).toBe("m1");
    expect(formData.get("modelLabel")).toBe("Anita CT 64 (ANITA-CT-64)");
  });
});

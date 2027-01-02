// @vitest-environment jsdom
/**
 * G11 / MDA-037..039, MDA-041: model create/edit forms show consequence copy,
 * validate/preserve values inline and guard deactivation with usage count.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actionMocks = vi.hoisted(() => ({
  createModelAction: vi.fn(),
  updateModelAction: vi.fn(),
}));

vi.mock("@/app/(app)/admin/models/actions", () => actionMocks);

import type { Model } from "@/domain/types";
import type { ModelFormState } from "@/lib/model-admin";
import { ModelCreateForm } from "./ModelCreateForm";
import { ModelEditForm } from "./ModelEditForm";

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

const model: Model = {
  id: "model-1",
  product_code: "ANITA-XR-500",
  name: "Anita XRay 500",
  brand: "Anita",
  family: "XR",
  active: true,
  public_description: "Digital X-ray",
  website_published: false,
  equipment_usage_count: 2,
};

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
  actionMocks.createModelAction.mockReset();
  actionMocks.updateModelAction.mockReset();
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function renderCreate(initialName = "") {
  await act(async () => {
    root.render(createElement(ModelCreateForm, { initialName }));
  });
}

async function renderEdit(target: Model = model) {
  await act(async () => {
    root.render(createElement(ModelEditForm, { model: target }));
  });
}

function input(id: string): HTMLInputElement | HTMLTextAreaElement {
  const element = container.querySelector(`#${id}`) as
    | HTMLInputElement
    | HTMLTextAreaElement
    | null;
  if (!element) throw new Error(`missing input ${id}`);
  return element;
}

function selectEl(id: string): HTMLSelectElement {
  const element = container.querySelector(`#${id}`) as HTMLSelectElement | null;
  if (!element) throw new Error(`missing select ${id}`);
  return element;
}

function buttonByText(label: string, scope: ParentNode = container): HTMLButtonElement {
  const found = Array.from(scope.querySelectorAll("button")).find(
    (button) => button.textContent?.trim() === label,
  );
  if (!found) throw new Error(`missing button ${label}`);
  return found as HTMLButtonElement;
}

async function setValue(
  element: HTMLInputElement | HTMLTextAreaElement,
  value: string,
) {
  const proto =
    element instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  await act(async () => {
    setter?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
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

async function submitForm() {
  const form = container.querySelector("form.model-admin-form");
  if (!form) throw new Error("missing form");
  await act(async () => {
    form.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });
}

function deactivateDialog(): HTMLDialogElement {
  const dialog = container.querySelector(
    "dialog.confirm-dialog",
  ) as HTMLDialogElement | null;
  if (!dialog) throw new Error("missing dialog");
  return dialog;
}

describe("ModelCreateForm G11", () => {
  it("shows inline consequence copy for every field", async () => {
    await renderCreate("Anita XRay 500");
    expect(input("model-create-name").value).toBe("Anita XRay 500");
    expect(container.textContent).toContain(
      "Permanent identifier; appears as Name · Code in pickers",
    );
    expect(container.textContent).toContain(
      "Used as equipment Make when linking when Make is blank",
    );
    expect(container.textContent).toContain(
      "Inactive hides this model from equipment entry and the model-review link picker",
    );
    expect(container.textContent).toContain(
      "Saves the flag and description for the website catalogue; the public catalogue is not live yet.",
    );
  });

  it("validates client-side and preserves typed values inline", async () => {
    await renderCreate();
    await setValue(input("model-create-name"), "Anita XRay 500");
    await submitForm();
    expect(actionMocks.createModelAction).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Enter a product code.");
    expect(input("model-create-name").value).toBe("Anita XRay 500");
  });

  it("submits, shows <Name> created. and resets for the next model", async () => {
    actionMocks.createModelAction.mockResolvedValueOnce({
      error: null,
      fieldErrors: {},
      savedMessage: "Anita XRay 500 created.",
      model: { ...model, id: "model-new", equipment_usage_count: 0 },
    } satisfies ModelFormState);
    await renderCreate();
    await setValue(input("model-create-code"), "ANITA-XR-500");
    await setValue(input("model-create-name"), "Anita XRay 500");
    await setValue(input("model-create-brand"), "Anita");
    await submitForm();
    expect(actionMocks.createModelAction).toHaveBeenCalledTimes(1);
    const [, data] = actionMocks.createModelAction.mock.calls[0] as [
      unknown,
      FormData,
    ];
    expect(data.get("product_code")).toBe("ANITA-XR-500");
    expect(data.get("name")).toBe("Anita XRay 500");
    expect(data.get("active")).toBe("true");
    expect(container.textContent).toContain("Anita XRay 500 created.");
    const savedBanner = container.querySelector(".banner-ok") as HTMLElement;
    expect(savedBanner.getAttribute("role")).toBe("status");
    expect(savedBanner.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(savedBanner);
    expect(input("model-create-code").value).toBe("");
    expect(input("model-create-name").value).toBe("");
  });

  it("keeps values and shows duplicate-code inline error", async () => {
    actionMocks.createModelAction.mockResolvedValueOnce({
      error: null,
      fieldErrors: {
        product_code: "A model with this product code already exists.",
      },
      savedMessage: null,
      model: null,
    } satisfies ModelFormState);
    await renderCreate();
    await setValue(input("model-create-code"), "DUP");
    await setValue(input("model-create-name"), "Duplicate model");
    await submitForm();
    expect(container.textContent).toContain("already exists");
    expect(container.querySelector(".validation-summary")?.textContent).toContain(
      "Changes not saved — 1 field needs attention.",
    );
    expect(input("model-create-code").value).toBe("DUP");
    expect(input("model-create-name").value).toBe("Duplicate model");
    await setValue(input("model-create-code"), "NEW");
    expect(container.textContent).not.toContain("already exists");
  });

  it("shows a validation summary before saving", async () => {
    await renderCreate();
    await submitForm();
    expect(container.textContent).toContain(
      "Changes not saved — 2 fields need attention.",
    );
    expect(container.textContent).toContain(
      "Fix the highlighted fields below and save again. Your other edits are kept.",
    );
  });

  it("shows the live publish-rule warning inline before submit and blocks inactive+published", async () => {
    await renderCreate();
    await setValue(input("model-create-code"), "PRESTIGE-XR-505");
    await setValue(input("model-create-name"), "Prestige X-Ray 505");
    await setSelect("model-create-active", "false");
    const published = container.querySelector(
      'input[name="website_published"]',
    ) as HTMLInputElement;
    expect(container.textContent).not.toContain(
      "An inactive model cannot be published to the website.",
    );
    await act(async () => {
      published.click();
    });
    expect(container.textContent).toContain(
      "An inactive model cannot be published to the website. Unpublish it or keep it active.",
    );
    expect(published.getAttribute("aria-invalid")).toBe("true");
    expect(published.getAttribute("aria-describedby")).toContain(
      "model-create-publish-error",
    );
    await submitForm();
    expect(actionMocks.createModelAction).not.toHaveBeenCalled();
    expect(container.querySelector(".validation-summary")?.textContent).toContain(
      "Changes not saved — 1 field needs attention.",
    );
    expect(container.querySelector(".validation-summary")?.textContent).toContain(
      "Unpublish the website flag or keep the model active, then save again.",
    );
    expect(input("model-create-code").value).toBe("PRESTIGE-XR-505");
    expect(published.checked).toBe(true);
  });

  it("shows required markers, field-row groups and Website published label; Cancel resets new model fields", async () => {
    await renderCreate();
    expect(container.querySelectorAll(".req")).toHaveLength(2);
    expect(container.querySelectorAll(".field-row")).toHaveLength(3);
    expect(container.textContent).toContain("Product code");
    expect(container.textContent).toContain("Name");
    expect(container.textContent).toContain("Website published");
    expect(container.textContent).not.toContain("Publish to the website");
    expect(container.textContent).toContain("0/2000 characters");
    await setValue(input("model-create-code"), "ANITA-XR-505");
    await setValue(input("model-create-name"), "Prestige X-Ray 505");
    await setValue(input("model-create-brand"), "Prestige Medical");
    await setValue(input("model-create-family"), "X-Ray");
    await setValue(input("model-create-description"), "Floor-standing X-ray");
    await setSelect("model-create-active", "false");
    const published = container.querySelector(
      'input[name="website_published"]',
    ) as HTMLInputElement;
    await act(async () => {
      published.click();
    });
    expect(published.checked).toBe(true);
    await act(async () => {
      buttonByText("Cancel").click();
    });
    expect(input("model-create-code").value).toBe("");
    expect(input("model-create-name").value).toBe("");
    expect(input("model-create-brand").value).toBe("");
    expect(input("model-create-family").value).toBe("");
    expect(input("model-create-description").value).toBe("");
    expect(selectEl("model-create-active").value).toBe("true");
    expect(published.checked).toBe(false);
  });
});

describe("ModelEditForm G11", () => {
  it("shows consequence copy, saves inline with named feedback and keeps position", async () => {
    actionMocks.updateModelAction.mockResolvedValueOnce({
      error: null,
      fieldErrors: {},
      savedMessage: "Anita XRay 500 Prime updated.",
      model: { ...model, name: "Anita XRay 500 Prime" },
    } satisfies ModelFormState);
    await renderEdit();
    expect(container.textContent).toContain("Used by 2 equipment records");
    expect(container.textContent).toContain(
      "Product code (cannot be changed)",
    );
    expect(container.textContent).toContain("ANITA-XR-500");
    expect(container.textContent).toContain(
      "cannot be edited later",
    );
    expect(container.textContent).toContain("not live yet");
    await setValue(input("model-model-1-name"), "Anita XRay 500 Prime");
    expect(container.textContent).toContain("Unsaved changes");
    await submitForm();
    expect(actionMocks.updateModelAction).toHaveBeenCalledTimes(1);
    const [, data] = actionMocks.updateModelAction.mock.calls[0] as [
      unknown,
      FormData,
    ];
    expect(data.get("modelId")).toBe("model-1");
    expect(data.get("name")).toBe("Anita XRay 500 Prime");
    expect(data.get("active")).toBe("true");
    expect(container.textContent).toContain("Anita XRay 500 Prime updated.");
    const savedBanner = container.querySelector(".banner-ok") as HTMLElement;
    expect(savedBanner.getAttribute("role")).toBe("status");
    expect(savedBanner.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(savedBanner);
    expect(input("model-model-1-name").value).toBe("Anita XRay 500 Prime");
    expect(container.textContent).not.toContain("Unsaved changes");
  });

  it("guards deactivation with usage count; Cancel leaves the model active", async () => {
    await renderEdit();
    await setSelect("model-model-1-active", "false");
    await submitForm();
    const dialog = deactivateDialog();
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.textContent).toContain("Deactivate Anita XRay 500?");
    expect(dialog.textContent).toContain("Used by 2 equipment records");
    expect(dialog.textContent).toContain("Inactive hides this model");
    expect(actionMocks.updateModelAction).not.toHaveBeenCalled();

    await act(async () => {
      buttonByText("Keep active").click();
    });
    expect(dialog.hasAttribute("open")).toBe(false);
    expect(selectEl("model-model-1-active").value).toBe("true");
    expect(actionMocks.updateModelAction).not.toHaveBeenCalled();

    const pending = deferred<ModelFormState>();
    actionMocks.updateModelAction.mockImplementationOnce(() => pending.promise);
    await setSelect("model-model-1-active", "false");
    await submitForm();
    await act(async () => {
      buttonByText("Deactivate model").click();
    });
    expect(actionMocks.updateModelAction).toHaveBeenCalledTimes(1);
    const [, data] = actionMocks.updateModelAction.mock.calls[0] as [
      unknown,
      FormData,
    ];
    expect(data.get("active")).toBe("false");
    await act(async () => {
      pending.resolve({
        error: null,
        fieldErrors: {},
        savedMessage: "Anita XRay 500 updated.",
        model: { ...model, active: false },
      });
    });
    expect(selectEl("model-model-1-active").value).toBe("false");
  });

  it("renders server field errors inline and preserves typed values", async () => {
    actionMocks.updateModelAction.mockResolvedValueOnce({
      error: null,
      fieldErrors: { name: "Enter the model name." },
      savedMessage: null,
      model: null,
    } satisfies ModelFormState);
    await renderEdit();
    await setValue(input("model-model-1-name"), "Draft name");
    await submitForm();
    expect(container.textContent).toContain("Enter the model name.");
    expect(container.querySelector(".validation-summary")?.textContent).toContain(
      "Changes not saved — 1 field needs attention.",
    );
    expect(input("model-model-1-name").value).toBe("Draft name");
    expect(input("model-model-1-brand").value).toBe("Anita");
  });

  it("blocks inactive+published on edit with inline rule and validation summary", async () => {
    await renderEdit();
    await setSelect("model-model-1-active", "false");
    const published = container.querySelector(
      'input[name="website_published"]',
    ) as HTMLInputElement;
    if (!published.checked) {
      await act(async () => {
        published.click();
      });
    }
    expect(container.textContent).toContain(
      "An inactive model cannot be published to the website.",
    );
    await submitForm();
    expect(actionMocks.updateModelAction).not.toHaveBeenCalled();
    expect(container.querySelector(".validation-summary")?.textContent).toContain(
      "Changes not saved — 1 field needs attention.",
    );
    expect(container.querySelector(".validation-summary")?.textContent).toContain(
      "Unpublish the website flag or keep the model active, then save again.",
    );
  });
});

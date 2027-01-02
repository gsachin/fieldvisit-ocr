// @vitest-environment jsdom
/**
 * G11 / MDA-053..057: service-type forms show backend-matching helper copy,
 * row checklist editor with limits/preview, preserve values inline, guard
 * deactivation and keep other unsaved panels intact.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actionMocks = vi.hoisted(() => ({
  createServiceTypeAction: vi.fn(),
  updateServiceTypeAction: vi.fn(),
}));

vi.mock("@/app/(app)/admin/service-types/actions", () => actionMocks);

import type { ServiceType } from "@/domain/types";
import type { ServiceTypeFormState } from "@/lib/service-types-admin";
import { ServiceTypeCreateForm } from "./ServiceTypeCreateForm";
import { ServiceTypeEditForm } from "./ServiceTypeEditForm";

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

const serviceTypeA: ServiceType = {
  id: "st-a",
  code: "calibration",
  label: "Calibration",
  active: true,
  requires_approval: true,
  checklist: ["Zero the scale"],
};
const serviceTypeB: ServiceType = {
  id: "st-b",
  code: "install",
  label: "Installation",
  active: true,
  requires_approval: false,
  checklist: ["Check power", "Check network"],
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
  actionMocks.createServiceTypeAction.mockReset();
  actionMocks.updateServiceTypeAction.mockReset();
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function render(node: React.ReactElement) {
  await act(async () => {
    root.render(node);
  });
}

function input(id: string): HTMLInputElement {
  const element = container.querySelector(`#${id}`) as HTMLInputElement | null;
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

function buttonByLabel(label: string, scope: ParentNode = container): HTMLButtonElement {
  const found = Array.from(scope.querySelectorAll("button")).find(
    (button) => button.getAttribute("aria-label") === label,
  );
  if (!found) throw new Error(`missing aria button ${label}`);
  return found as HTMLButtonElement;
}

async function setValue(element: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set;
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

async function click(element: HTMLElement) {
  await act(async () => {
    element.click();
  });
}

async function submitForm(formId: string) {
  const form = container.querySelector(`#${formId}`);
  if (!form) throw new Error(`missing form ${formId}`);
  await act(async () => {
    form.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });
}

function confirmDialog(): HTMLDialogElement {
  const dialog = container.querySelector(
    "dialog.confirm-dialog",
  ) as HTMLDialogElement | null;
  if (!dialog) throw new Error("missing dialog");
  return dialog;
}

describe("ServiceTypeCreateForm G11", () => {
  it("marks required fields and focuses the first invalid field on submit", async () => {
    await render(createElement(ServiceTypeCreateForm));
    expect(container.querySelectorAll(".req")).toHaveLength(2);
    await submitForm("new-service-type-form");
    await act(async () => {
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
    });
    expect(document.activeElement).toBe(input("new-code"));
    expect(container.textContent).toContain("Enter a service type code.");
    expect(container.textContent).toContain("Enter a service type label.");
  });

  it("matches backend helper copy, suggests code from label and previews normalisation", async () => {
    await render(createElement(ServiceTypeCreateForm));
    expect(container.textContent).toContain(
      "saved lower-case with spaces and hyphens converted to underscores",
    );
    expect(container.textContent).toContain(
      "On: new tickets start as Pending approval",
    );
    expect(container.textContent).toContain(
      "An active approval rule may still require approval",
    );
    expect(container.textContent).toContain("Engineers will see:");

    await setValue(input("new-label"), "Calibration & Check");
    expect(input("new-code").value).toBe("calibration_check");
    expect(container.textContent).toContain("Saved as");
    expect(container.textContent).not.toContain("Will be saved as");
    expect(container.querySelector("#new-code-preview code")?.textContent).toBe(
      "calibration_check",
    );
    // Manual code editing is normalised in the live preview.
    await setValue(input("new-code"), " Field-Install ");
    expect(container.querySelector("#new-code-preview code")?.textContent).toBe(
      "field_install",
    );
    await setValue(input("new-code"), "!!");
    expect(container.textContent).toContain("2-40 lower-case letters");
  });

  it("supports checklist rows, add/remove/reorder, Enter-adds-row, counters and preview", async () => {
    await render(createElement(ServiceTypeCreateForm));
    const editor = container.querySelector("fieldset.checklist-editor") as HTMLElement;
    expect(container.textContent).toContain("0 items · max 50");
    await click(buttonByText("Add item", editor));
    await click(buttonByText("Add item", editor));
    expect(editor.querySelectorAll(".checklist-row").length).toBe(3);
    await setValue(input("new-service-type-checklist-row-0"), "Check power");
    await setValue(input("new-service-type-checklist-row-1"), "Check network");
    expect(editor.textContent).toContain("2 items · max 50");
    expect(editor.textContent).toContain("☐ Check power");
    expect(editor.textContent).toContain("☐ Check network");

    // Enter in a row inserts a new row directly after it.
    await act(async () => {
      input("new-service-type-checklist-row-0").dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );
    });
    expect(editor.querySelectorAll(".checklist-row").length).toBe(4);
    await setValue(input("new-service-type-checklist-row-1"), "Check cable");

    // Move the second item down swaps it with the third.
    await click(buttonByLabel("Move item 2 down", editor));
    expect(input("new-service-type-checklist-row-1").value).toBe(
      "Check network",
    );
    expect(input("new-service-type-checklist-row-2").value).toBe("Check cable");

    await click(buttonByLabel("Remove item 3", editor));
    expect(editor.querySelectorAll(".checklist-row").length).toBe(3);
    expect(
      input("new-service-type-checklist-row-0").value,
    ).toBe("Check power");
    expect(input("new-service-type-checklist-row-1").value).toBe(
      "Check network",
    );

    // Duplicate rows are visible before submit and block submission.
    await setValue(input("new-service-type-checklist-row-1"), "Check power");
    expect(editor.textContent).toContain("Duplicate item — remove one.");
    await setValue(input("new-label"), "Calibration");
    await submitForm("new-service-type-form");
    expect(actionMocks.createServiceTypeAction).not.toHaveBeenCalled();

    // Oversized row shows the limit inline.
    await setValue(input("new-service-type-checklist-row-0"), "x".repeat(201));
    expect(editor.textContent).toContain("Keep each item to 200 characters or fewer.");
  });

  it("submits structured checklist + idempotency key, disables while pending and resets after success", async () => {
    const pending = deferred<ServiceTypeFormState>();
    actionMocks.createServiceTypeAction.mockImplementationOnce(
      () => pending.promise,
    );
    await render(createElement(ServiceTypeCreateForm));
    await setValue(input("new-label"), "Preventive Maintenance");
    const editor = container.querySelector("fieldset.checklist-editor") as HTMLElement;
    await click(buttonByText("Add item", editor));
    await setValue(input("new-service-type-checklist-row-0"), "Check belts");
    await setValue(input("new-service-type-checklist-row-1"), "Check belts");
    await click(buttonByLabel("Remove item 2", editor));
    await click(buttonByText("Add item", editor));
    await setValue(input("new-service-type-checklist-row-1"), "Lubricate");
    const submit = buttonByText("Create service type");
    await click(submit);
    expect(actionMocks.createServiceTypeAction).toHaveBeenCalledTimes(1);
    const [, data] = actionMocks.createServiceTypeAction.mock.calls[0] as [
      unknown,
      FormData,
    ];
    expect(data.get("code")).toBe("preventive_maintenance");
    expect(data.get("label")).toBe("Preventive Maintenance");
    expect(data.get("requires_approval")).toBe("on");
    expect(data.getAll("checklist")).toEqual(["Check belts", "Lubricate"]);
    const key = data.get("idempotencyKey");
    expect(typeof key).toBe("string");
    expect(key).toBeTruthy();
    expect(buttonByText("Creating…").disabled).toBe(true);

    await act(async () => {
      pending.resolve({
        error: null,
        fieldErrors: {},
        savedMessage: "Preventive Maintenance created.",
        serviceType: {
          id: "st-new",
          code: "preventive_maintenance",
          label: "Preventive Maintenance",
          active: true,
          requires_approval: true,
          checklist: ["Check belts", "Lubricate"],
        },
      });
    });
    expect(container.textContent).toContain("Preventive Maintenance created.");
    const savedBanner = container.querySelector(".banner-ok") as HTMLElement;
    expect(savedBanner.getAttribute("role")).toBe("status");
    expect(savedBanner.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(savedBanner);
    expect(input("new-label").value).toBe("");
    expect(input("new-code").value).toBe("");
    expect(
      container.querySelectorAll(".checklist-row").length,
    ).toBe(1);
  });

  it("resets label, code, checklist, approval and client errors on Cancel", async () => {
    await render(createElement(ServiceTypeCreateForm));
    await submitForm("new-service-type-form");
    expect(container.textContent).toContain("Enter a service type label.");
    await setValue(input("new-label"), "Calibration");
    const editor = container.querySelector("fieldset.checklist-editor") as HTMLElement;
    await click(buttonByText("Add item", editor));
    await setValue(input("new-service-type-checklist-row-0"), "Check power");
    const approval = container.querySelector(
      'input[name="requires_approval"]',
    ) as HTMLInputElement;
    await click(approval);
    expect(approval.checked).toBe(false);
    await click(buttonByText("Cancel"));
    expect(input("new-label").value).toBe("");
    expect(input("new-code").value).toBe("");
    expect(editor.querySelectorAll(".checklist-row").length).toBe(1);
    expect((container.querySelector('input[name="requires_approval"]') as HTMLInputElement).checked).toBe(true);
    expect(container.querySelector(".field-error")).toBeNull();
    expect(container.textContent).not.toContain("Enter a service type label.");
  });

  it("preserves typed values and shows duplicate-code error inline", async () => {
    actionMocks.createServiceTypeAction.mockResolvedValueOnce({
      error: null,
      fieldErrors: { code: "Code already exists — choose another." },
      savedMessage: null,
      serviceType: null,
    } satisfies ServiceTypeFormState);
    await render(createElement(ServiceTypeCreateForm));
    await setValue(input("new-label"), "Calibration");
    const editor = container.querySelector("fieldset.checklist-editor") as HTMLElement;
    await click(buttonByText("Add item", editor));
    await setValue(input("new-service-type-checklist-row-0"), "Zero scale");
    await submitForm("new-service-type-form");
    expect(container.textContent).toContain("Code already exists");
    expect(input("new-label").value).toBe("Calibration");
    expect(input("new-code").value).toBe("calibration");
    expect(input("new-service-type-checklist-row-0").value).toBe("Zero scale");
  });
});

describe("ServiceTypeEditForm G11", () => {
  it("shows helper copy, dirty state and beforeunload warning; saving one panel keeps another panel's unsaved edits", async () => {
    const addSpy = vi.spyOn(window, "addEventListener");
    actionMocks.updateServiceTypeAction.mockResolvedValueOnce({
      error: null,
      fieldErrors: {},
      savedMessage: "Calibration updated.",
      serviceType: { ...serviceTypeA, label: "Calibration updated" },
    });
    await render(
      createElement(
        "div",
        null,
        createElement(ServiceTypeEditForm, { serviceType: serviceTypeA }),
        createElement(ServiceTypeEditForm, { serviceType: serviceTypeB }),
      ),
    );
    const formA = container.querySelector("#service-type-st-a") as HTMLElement;
    const formB = container.querySelector("#service-type-st-b") as HTMLElement;
    expect(formA.textContent).toContain(
      "Inactive hides this service type from the field app's visit-purpose picker",
    );
    expect(formA.textContent).toContain("An active approval rule may still require approval");
    expect(formA.textContent).toContain("Change impact");
    expect(formA.querySelector('[aria-describedby*="label-help"]')).not.toBeNull();

    await setValue(input("service-type-st-b-label"), "Installation revised");
    expect(formB.textContent).toContain("Unsaved changes");
    expect(addSpy).toHaveBeenCalledWith("beforeunload", expect.any(Function));

    await setValue(input("service-type-st-a-label"), "Calibration updated");
    expect(formA.textContent).toContain("Unsaved changes");
    await submitForm("service-type-st-a");
    expect(actionMocks.updateServiceTypeAction).toHaveBeenCalledTimes(1);
    const [, data] = actionMocks.updateServiceTypeAction.mock.calls[0] as [
      unknown,
      FormData,
    ];
    expect(data.get("serviceTypeId")).toBe("st-a");
    expect(data.get("label")).toBe("Calibration updated");
    expect(data.getAll("checklist")).toEqual(["Zero the scale"]);
    expect(formA.textContent).toContain("Calibration updated.");
    const savedBanner = formA.querySelector(".banner-ok") as HTMLElement;
    expect(savedBanner.getAttribute("role")).toBe("status");
    expect(savedBanner.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(savedBanner);
    expect(formA.textContent).not.toContain("Unsaved changes");
    // The other panel keeps its unsaved typed value and dirty marker.
    expect(input("service-type-st-b-label").value).toBe("Installation revised");
    expect(formB.textContent).toContain("Unsaved changes");
    addSpy.mockRestore();
  });

  it("reloads inactive baseline with saved updated banner after Deactivate confirmation", async () => {
    const pending = deferred<ServiceTypeFormState>();
    actionMocks.updateServiceTypeAction.mockImplementationOnce(
      () => pending.promise,
    );
    await render(createElement(ServiceTypeEditForm, { serviceType: serviceTypeA }));
    const editor = container.querySelector("fieldset.checklist-editor") as HTMLElement;
    expect(editor.textContent).toContain("Engineers tick these items before completing a visit.");
    await setSelect("service-type-st-a-active", "false");
    await submitForm("service-type-st-a");
    const dialog = confirmDialog();
    expect(dialog.hasAttribute("open")).toBe(true);
    await click(buttonByText("Deactivate service type"));
    expect(actionMocks.updateServiceTypeAction).toHaveBeenCalledTimes(1);
    const [, data] = actionMocks.updateServiceTypeAction.mock.calls[0] as [
      unknown,
      FormData,
    ];
    expect(data.get("active")).toBe("false");
    await act(async () => {
      pending.resolve({
        error: null,
        fieldErrors: {},
        savedMessage: "Calibration updated.",
        serviceType: { ...serviceTypeA, active: false },
      });
    });
    const savedBanner = container.querySelector(".banner-ok") as HTMLElement;
    expect(savedBanner.textContent).toBe("Calibration updated.");
    expect(savedBanner.getAttribute("role")).toBe("status");
    expect(savedBanner.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(savedBanner);
    expect(selectEl("service-type-st-a-active").value).toBe("false");
    expect(container.textContent).not.toContain("Unsaved changes");
    expect(container.textContent).toContain(
      "Inactive hides this service type from the field app's visit-purpose picker",
    );
  });

  it("guards active -> inactive with a confirmation; Cancel keeps it active", async () => {
    actionMocks.updateServiceTypeAction.mockResolvedValue({
      error: null,
      fieldErrors: {},
      savedMessage: "Calibration updated.",
      serviceType: { ...serviceTypeA, active: false },
    });
    await render(createElement(ServiceTypeEditForm, { serviceType: serviceTypeA }));
    await setSelect("service-type-st-a-active", "false");
    await submitForm("service-type-st-a");
    const dialog = confirmDialog();
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.textContent).toContain("Deactivate Calibration?");
    expect(dialog.textContent).toContain("visit-purpose picker");
    expect(actionMocks.updateServiceTypeAction).not.toHaveBeenCalled();

    await click(buttonByText("Keep active"));
    expect(dialog.hasAttribute("open")).toBe(false);
    expect(selectEl("service-type-st-a-active").value).toBe("true");
    expect(actionMocks.updateServiceTypeAction).not.toHaveBeenCalled();

    await setSelect("service-type-st-a-active", "false");
    await submitForm("service-type-st-a");
    await click(buttonByText("Deactivate service type"));
    expect(actionMocks.updateServiceTypeAction).toHaveBeenCalledTimes(1);
    const [, data] = actionMocks.updateServiceTypeAction.mock.calls[0] as [
      unknown,
      FormData,
    ];
    expect(data.get("active")).toBe("false");
    expect(selectEl("service-type-st-a-active").value).toBe("false");
  });

  it("keeps values and shows inline server errors", async () => {
    actionMocks.updateServiceTypeAction.mockResolvedValueOnce({
      error: null,
      fieldErrors: { label: "Label must be 2-120 characters." },
      savedMessage: null,
      serviceType: null,
    } satisfies ServiceTypeFormState);
    await render(createElement(ServiceTypeEditForm, { serviceType: serviceTypeA }));
    await setValue(input("service-type-st-a-label"), "X");
    await submitForm("service-type-st-a");
    expect(container.textContent).toContain("Label must be 2-120 characters.");
    expect(input("service-type-st-a-label").value).toBe("X");
    expect(input("service-type-st-a-checklist-row-0").value).toBe(
      "Zero the scale",
    );
  });

  it("shows validation summary for client and server field errors and resets on Cancel", async () => {
    await render(createElement(ServiceTypeEditForm, { serviceType: serviceTypeA }));
    expect(container.textContent).toContain("Code (cannot be changed)");
    expect(container.textContent).toContain("calibration");
    await setValue(input("service-type-st-a-label"), "");
    await submitForm("service-type-st-a");
    const summary = container.querySelector(".validation-summary") as HTMLElement;
    expect(summary.getAttribute("role")).toBe("alert");
    expect(summary.textContent).toContain(
      "Changes not saved — 1 field needs attention.",
    );
    expect(summary.textContent).toContain(
      "Fix the highlighted field below and save again. Your other edits are kept.",
    );
    const label = input("service-type-st-a-label");
    expect(label.getAttribute("aria-invalid")).toBe("true");
    expect(
      container.querySelector("#service-type-st-a-label-error")?.textContent,
    ).toBe("Enter a service type label.");
    expect(actionMocks.updateServiceTypeAction).not.toHaveBeenCalled();

    await setValue(label, "Calibration revised");
    await click(buttonByText("Add item"));
    await setValue(input("service-type-st-a-checklist-row-1"), "Record reading");
    await setSelect("service-type-st-a-active", "false");
    await click(buttonByText("Cancel"));
    expect(input("service-type-st-a-label").value).toBe("Calibration");
    expect(selectEl("service-type-st-a-active").value).toBe("true");
    expect(
      container.querySelectorAll(".checklist-row").length,
    ).toBe(1);
    expect(input("service-type-st-a-checklist-row-0").value).toBe(
      "Zero the scale",
    );
    expect(container.querySelector(".validation-summary")).toBeNull();
    expect(container.textContent).not.toContain("Unsaved changes");

    actionMocks.updateServiceTypeAction.mockResolvedValueOnce({
      error: null,
      fieldErrors: { label: "Label must be 2-120 characters." },
      savedMessage: null,
      serviceType: null,
    } satisfies ServiceTypeFormState);
    await setValue(input("service-type-st-a-label"), "Valid label");
    await submitForm("service-type-st-a");
    expect(actionMocks.updateServiceTypeAction).toHaveBeenCalledTimes(1);
    expect(container.querySelector(".validation-summary")?.textContent).toContain(
      "Changes not saved — 1 field needs attention.",
    );
    expect(container.textContent).toContain("Label must be 2-120 characters.");
    expect(input("service-type-st-a-label").value).toBe("Valid label");
  });

  it("edits checklist rows inline and sends the structured list", async () => {
    actionMocks.updateServiceTypeAction.mockResolvedValueOnce({
      error: null,
      fieldErrors: {},
      savedMessage: "Calibration updated.",
      serviceType: serviceTypeA,
    } satisfies ServiceTypeFormState);
    await render(createElement(ServiceTypeEditForm, { serviceType: serviceTypeA }));
    const editor = container.querySelector("fieldset.checklist-editor") as HTMLElement;
    await click(buttonByText("Add item", editor));
    await setValue(input("service-type-st-a-checklist-row-1"), "Record reading");
    await submitForm("service-type-st-a");
    const [, data] = actionMocks.updateServiceTypeAction.mock.calls[0] as [
      unknown,
      FormData,
    ];
    expect(data.getAll("checklist")).toEqual([
      "Zero the scale",
      "Record reading",
    ]);
  });
});

// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actionMocks = vi.hoisted(() => ({
  createServiceCatalogueAction: vi.fn(),
  updateServiceCatalogueAction: vi.fn(),
}));

vi.mock("@/app/(app)/admin/services/actions", () => actionMocks);

import type { ServiceCatalogue } from "@/domain/types";
import {
  CATALOGUE_CHARGE_HELP,
  CATALOGUE_GST_HELP,
  CATALOGUE_NAME_HELP,
  type ServiceCatalogueFormState,
} from "@/lib/service-catalogue-admin";
import { ServiceCatalogueCreateForm } from "./ServiceCatalogueCreateForm";
import { ServiceCatalogueEditForm } from "./ServiceCatalogueEditForm";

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

const service: ServiceCatalogue = {
  id: "srv-1",
  code: "SRV-CAL-CT",
  name: "CT scanner calibration",
  description: "On-site CT scanner calibration",
  sac_code: "998719",
  standard_charge_paise: 1250000,
  gst_rate_bp: 1800,
  active: true,
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  actionMocks.createServiceCatalogueAction.mockReset();
  actionMocks.updateServiceCatalogueAction.mockReset();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function renderCreate() {
  await act(async () => {
    root.render(createElement(ServiceCatalogueCreateForm));
  });
}

async function renderEdit() {
  await act(async () => {
    root.render(createElement(ServiceCatalogueEditForm, { service }));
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

function select(id: string): HTMLSelectElement {
  const element = container.querySelector(`#${id}`) as HTMLSelectElement | null;
  if (!element) throw new Error(`missing select ${id}`);
  return element;
}

function button(text: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll("button")).find(
    (candidate) => candidate.textContent?.trim() === text,
  );
  if (!found) throw new Error(`missing button ${text}`);
  return found;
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

async function setSelect(element: HTMLSelectElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(element, value);
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function submitForm(id: string) {
  const form = container.querySelector(`#${id}`);
  if (!form) throw new Error(`missing form ${id}`);
  await act(async () => {
    form.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });
}

describe("ServiceCatalogueCreateForm Flow 17", () => {
  it("renders fields/hints/required markers, no Status field and Cancel", async () => {
    await renderCreate();
    expect(input("new-service-name").required).toBe(true);
    expect(input("new-service-code").required).toBe(true);
    expect(input("new-service-charge").required).toBe(true);
    expect(input("new-service-gst").required).toBe(true);
    expect(container.querySelectorAll(".req")).toHaveLength(4);
    expect(container.querySelector('select[name="active"]')).toBeNull();
    expect(container.textContent).not.toContain("Status");
    expect(container.textContent).toContain(CATALOGUE_NAME_HELP);
    expect(container.textContent).toContain(CATALOGUE_CHARGE_HELP);
    expect(container.textContent).toContain(CATALOGUE_GST_HELP);
    expect(container.querySelectorAll(".field-row")).toHaveLength(1);
    expect(container.textContent).toContain("Create service");
    expect(container.textContent).toContain("Cancel");
  });

  it("uses the Service name label, required markers and focuses the first invalid field", async () => {
    await renderCreate();
    expect(container.textContent).toContain("Service name");
    expect(container.querySelectorAll(".req")).toHaveLength(4);
    await submitForm("new-service-form");
    await act(async () => {
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
    });
    expect(document.activeElement).toBe(input("new-service-code"));
    expect(container.textContent).toContain("Enter a service code.");
    expect(container.textContent).toContain("Enter a service name.");
  });

  it("blocks invalid GST with inline error + validation summary and keeps values", async () => {
    await renderCreate();
    await setValue(input("new-service-name"), "CT scanner calibration");
    await setValue(input("new-service-code"), "SRV-CAL-CT");
    await setValue(input("new-service-sac"), "998719");
    await setValue(input("new-service-charge"), "12500.00");
    await setValue(input("new-service-gst"), "150");
    await submitForm("new-service-form");
    expect(actionMocks.createServiceCatalogueAction).not.toHaveBeenCalled();
    const summary = container.querySelector(".validation-summary") as HTMLElement;
    expect(summary.getAttribute("role")).toBe("alert");
    expect(summary.textContent).toContain(
      "Changes not saved — 1 field needs attention.",
    );
    expect(summary.textContent).toContain(
      "Fix the highlighted field below and save again. Your other edits are kept.",
    );
    expect(container.textContent).toContain(
      "GST rate must be between 0% and 100%.",
    );
    expect(input("new-service-gst").getAttribute("aria-invalid")).toBe("true");
    expect(input("new-service-name").value).toBe("CT scanner calibration");
    expect(input("new-service-code").value).toBe("SRV-CAL-CT");
    expect(input("new-service-gst").value).toBe("150");
  });

  it("shows <name> created. saved banner as focused status and resets the form", async () => {
    actionMocks.createServiceCatalogueAction.mockResolvedValueOnce({
      error: null,
      fieldErrors: {},
      savedMessage: "Flow 17 Calibration created.",
      serviceCatalogue: {
        ...service,
        id: "srv-new",
        code: "FLOW17-CAL",
        name: "Flow 17 Calibration",
      },
    } satisfies ServiceCatalogueFormState);
    await renderCreate();
    await setValue(input("new-service-name"), "Flow 17 Calibration");
    await setValue(input("new-service-code"), "FLOW17-CAL");
    await setValue(input("new-service-charge"), "12500.00");
    await setValue(input("new-service-gst"), "18");
    await submitForm("new-service-form");
    const banner = container.querySelector(".banner-ok") as HTMLElement;
    expect(banner.textContent).toBe("Flow 17 Calibration created.");
    expect(banner.getAttribute("role")).toBe("status");
    expect(banner.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(banner);
    expect(input("new-service-name").value).toBe("");
    expect(input("new-service-code").value).toBe("");
    expect(input("new-service-charge").value).toBe("");
    expect(input("new-service-gst").value).toBe("");
  });

  it("submits create payload without status and resets all fields on Cancel", async () => {
    actionMocks.createServiceCatalogueAction.mockResolvedValueOnce({
      error: null,
      fieldErrors: {},
      savedMessage: null,
      serviceCatalogue: null,
    } satisfies ServiceCatalogueFormState);
    await renderCreate();
    await setValue(input("new-service-name"), "CT scanner calibration");
    await setValue(input("new-service-code"), "SRV-CAL-CT");
    await setValue(input("new-service-description"), "On-site calibration");
    await setValue(input("new-service-sac"), "998719");
    await setValue(input("new-service-charge"), "12500.00");
    await setValue(input("new-service-gst"), "18");
    await submitForm("new-service-form");
    expect(actionMocks.createServiceCatalogueAction).toHaveBeenCalledTimes(1);
    const [, data] = actionMocks.createServiceCatalogueAction.mock.calls[0] as [
      unknown,
      FormData,
    ];
    expect(data.get("code")).toBe("SRV-CAL-CT");
    expect(data.get("name")).toBe("CT scanner calibration");
    expect(data.get("sac_code")).toBe("998719");
    expect(data.get("standard_charge_rupees")).toBe("12500.00");
    expect(data.get("gst_percent")).toBe("18");
    expect(data.get("active")).toBeNull();
    expect(data.get("idempotencyKey")).toBeTruthy();
    await setValue(input("new-service-gst"), "150");
    await submitForm("new-service-form");
    expect(actionMocks.createServiceCatalogueAction).toHaveBeenCalledTimes(1);
    await act(async () => {
      button("Cancel").click();
    });
    expect(input("new-service-name").value).toBe("");
    expect(input("new-service-code").value).toBe("");
    expect(input("new-service-description").value).toBe("");
    expect(input("new-service-sac").value).toBe("");
    expect(input("new-service-charge").value).toBe("");
    expect(input("new-service-gst").value).toBe("");
    expect(container.querySelector(".validation-summary")).toBeNull();
  });
});

describe("ServiceCatalogueEditForm Flow 17", () => {
  it("renders edit fields, locked code, Status, grouped rows, hints and Cancel", async () => {
    await renderEdit();
    expect(input("service-srv-1-name").value).toBe("CT scanner calibration");
    expect(input("service-srv-1-description").value).toBe(
      "On-site CT scanner calibration",
    );
    expect(input("service-srv-1-sac").value).toBe("998719");
    expect(input("service-srv-1-charge").value).toBe("12500.00");
    expect(input("service-srv-1-gst").value).toBe("18");
    expect(select("service-srv-1-active").value).toBe("true");
    expect(container.querySelectorAll(".field-row")).toHaveLength(2);
    const text = container.textContent ?? "";
    expect(text).toContain("Code (cannot be changed)");
    expect(text).toContain("SRV-CAL-CT");
    expect(text).toContain(CATALOGUE_NAME_HELP);
    expect(text).toContain(CATALOGUE_CHARGE_HELP);
    expect(text).toContain(CATALOGUE_GST_HELP);
    expect(text).toContain("Save changes");
    expect(text).toContain("Cancel");
  });

  it("shows GST validation summary inline, preserves values and guards deactivation", async () => {
    actionMocks.updateServiceCatalogueAction.mockResolvedValue({
      error: null,
      fieldErrors: {},
      savedMessage: "CT scanner calibration updated.",
      serviceCatalogue: { ...service, active: false },
    } satisfies ServiceCatalogueFormState);
    await renderEdit();
    await setValue(input("service-srv-1-gst"), "150");
    await submitForm("service-srv-1");
    expect(actionMocks.updateServiceCatalogueAction).not.toHaveBeenCalled();
    const summary = container.querySelector(".validation-summary") as HTMLElement;
    expect(summary.textContent).toContain(
      "Changes not saved — 1 field needs attention.",
    );
    expect(container.textContent).toContain(
      "GST rate must be between 0% and 100%.",
    );
    expect(input("service-srv-1-gst").value).toBe("150");
    expect(input("service-srv-1-name").value).toBe("CT scanner calibration");
    await act(async () => {
      button("Cancel").click();
    });
    expect(container.querySelector(".validation-summary")).toBeNull();
    expect(input("service-srv-1-gst").value).toBe("18");
    await setSelect(select("service-srv-1-active"), "false");
    await submitForm("service-srv-1");
    const dialog = container.querySelector("dialog.confirm-dialog") as HTMLDialogElement;
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(actionMocks.updateServiceCatalogueAction).not.toHaveBeenCalled();
    await act(async () => {
      button("Keep active").click();
    });
    expect(select("service-srv-1-active").value).toBe("true");
    await setSelect(select("service-srv-1-active"), "false");
    await submitForm("service-srv-1");
    await act(async () => {
      button("Deactivate service").click();
    });
    expect(actionMocks.updateServiceCatalogueAction).toHaveBeenCalledTimes(1);
    const [, data] = actionMocks.updateServiceCatalogueAction.mock.calls[0] as [
      unknown,
      FormData,
    ];
    expect(data.get("serviceId")).toBe("srv-1");
    expect(data.get("active")).toBe("false");
    expect(data.get("standard_charge_rupees")).toBe("12500.00");
    expect(data.get("gst_percent")).toBe("18");
    const savedBanner = container.querySelector(".banner-ok") as HTMLElement;
    expect(savedBanner.getAttribute("role")).toBe("status");
    expect(savedBanner.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(savedBanner);
    expect(savedBanner.textContent).toBe("CT scanner calibration updated.");
  });

  it("shows server GST error with summary and keeps typed values", async () => {
    actionMocks.updateServiceCatalogueAction.mockResolvedValueOnce({
      error: null,
      fieldErrors: {
        gst_rate_bp: "GST rate must be between 0% and 100%.",
      },
      savedMessage: null,
      serviceCatalogue: null,
    } satisfies ServiceCatalogueFormState);
    await renderEdit();
    await setValue(input("service-srv-1-name"), "CT calibration updated");
    await setValue(input("service-srv-1-gst"), "18");
    await submitForm("service-srv-1");
    expect(container.querySelector(".validation-summary")?.textContent).toContain(
      "Changes not saved — 1 field needs attention.",
    );
    expect(container.textContent).toContain(
      "GST rate must be between 0% and 100%.",
    );
    expect(input("service-srv-1-name").value).toBe("CT calibration updated");
  });
});

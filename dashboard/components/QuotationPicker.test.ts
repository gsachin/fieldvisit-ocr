// @vitest-environment jsdom
/**
 * CQW Phase 5: searchable material/service pickers with master prefill.
 * Covers T5.2 (debounced server search, explicit error + retry, no raw-UUID
 * fallback, pinned free-text service option) and T5.3 (prefill on select,
 * masked-price handling, re-prefill on change, legacy echo option).
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actionMock = vi.hoisted(() => ({
  searchQuotationMaterialsAction: vi.fn(),
  searchQuotationServicesAction: vi.fn(),
  createQuotationAction: vi.fn(),
  updateQuotationAction: vi.fn(),
}));

vi.mock("@/app/(app)/commercial/quotations/actions", () => ({
  searchQuotationMaterialsAction: actionMock.searchQuotationMaterialsAction,
  searchQuotationServicesAction: actionMock.searchQuotationServicesAction,
}));
vi.mock("@/app/(app)/commercial/quotations/[id]/actions", () => ({
  createQuotationAction: actionMock.createQuotationAction,
  updateQuotationAction: actionMock.updateQuotationAction,
}));

import { INITIAL_COMMERCIAL_ACTION_STATE } from "@/lib/commercial-actions";
import { QuotationForm } from "./QuotationForm";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

const MATERIAL_FILTER = {
  id: "11111111-1111-4111-8111-111111111111",
  label: "FIL-01 · CT filter",
  name: "CT filter",
  description: "CT filter 0.2 micron",
  unit: "pcs",
  hsn_sac: "8481",
  gst_rate_bp: 1800,
  unit_price_minor: 10000,
  price_visible: true,
};

const MATERIAL_MASKED = {
  id: "22222222-2222-4222-8222-222222222222",
  label: "MASK-1 · Masked part",
  name: "Masked part",
  description: "Masked part description",
  unit: "box",
  hsn_sac: "9018",
  gst_rate_bp: null,
  unit_price_minor: null,
  price_visible: false,
};

const SERVICE_INSTALL = {
  id: "33333333-3333-4333-8333-333333333333",
  label: "SRV-01 · Installation",
  name: "Installation",
  description: "On-site installation",
  hsn_sac: "9987",
  sac_code: "9987",
  gst_rate_bp: 1800,
  standard_charge_paise: 50000,
  price_visible: true,
};

const initial = {
  ticketId: "ticket-1",
  customerGstin: "",
  validUntil: "2026-12-30",
  terms: "Net 15",
  contingency: "",
  description: "",
  lines: [
    {
      kind: "part" as const,
      material_id: "",
      service_id: "",
      description: "CT filter",
      hsn_sac: "8481",
      quantity: "1",
      unit: "pcs",
      rate: "100.00",
      discount: "",
      gst: "18",
    },
    {
      kind: "service" as const,
      material_id: "",
      service_id: "",
      description: "Installation",
      hsn_sac: "9987",
      quantity: "1",
      unit: "job",
      rate: "50.00",
      discount: "",
      gst: "18",
    },
  ],
};

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  for (const fn of Object.values(actionMock)) fn.mockReset();
  actionMock.createQuotationAction.mockResolvedValue(
    INITIAL_COMMERCIAL_ACTION_STATE,
  );
  actionMock.updateQuotationAction.mockResolvedValue(
    INITIAL_COMMERCIAL_ACTION_STATE,
  );
  actionMock.searchQuotationMaterialsAction.mockResolvedValue({
    items: [MATERIAL_FILTER],
    error: null,
    code: null,
  });
  actionMock.searchQuotationServicesAction.mockResolvedValue({
    items: [SERVICE_INSTALL],
    error: null,
    code: null,
  });
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function wait(ms: number) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
  await flush();
}

async function render(overrides: Partial<typeof initial> = {}) {
  await act(async () => {
    root.render(
      createElement(QuotationForm, {
        mode: "create",
        initial: { ...initial, ...overrides },
        tickets: [{ id: "ticket-1", label: "TKT-1 · Centre" }],
      }),
    );
  });
}

function inputById(id: string): HTMLInputElement {
  const element = container.querySelector(`#${id}`) as HTMLInputElement | null;
  if (!element) throw new Error(`missing input ${id}`);
  return element;
}

async function setInput(id: string, value: string) {
  const element = inputById(id);
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function clickButton(label: string) {
  const found = Array.from(container.querySelectorAll<HTMLButtonElement>("button")).find(
    (element) => element.textContent?.trim() === label,
  );
  if (!found) throw new Error(`missing button ${label}`);
  await act(async () => {
    found.click();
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
    option.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    option.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await flush();
}

async function submit() {
  await clickButton("Create draft quotation");
  await flush();
}

function submittedLines(): Record<string, unknown>[] {
  const call = actionMock.createQuotationAction.mock.calls.at(-1);
  if (!call) throw new Error("create action was not called");
  const formData = call[1] as FormData;
  return JSON.parse(String(formData.get("linesJson"))) as Record<string, unknown>[];
}

describe("T5.2 searchable quotation pickers", () => {
  it("debounces material search and fires one request per pause", async () => {
    await render();
    await setInput("quotation-form-new-line-0-material", "C");
    await wait(80);
    await setInput("quotation-form-new-line-0-material", "CT");
    await wait(120);
    expect(actionMock.searchQuotationMaterialsAction).not.toHaveBeenCalled();
    await wait(260);
    expect(actionMock.searchQuotationMaterialsAction).toHaveBeenCalledTimes(1);
    expect(actionMock.searchQuotationMaterialsAction).toHaveBeenCalledWith("CT");
    expect(container.textContent).toContain("FIL-01 · CT filter");
  });

  it("shows a service error banner with inline Retry and no raw UUID fallback", async () => {
    await render();
    expect(container.querySelector('input[placeholder="Material UUID"]')).toBeNull();
    expect(
      container.querySelector('input[placeholder*="Service UUID"]'),
    ).toBeNull();
    const materialInput = inputById("quotation-form-new-line-0-material");
    expect(materialInput.getAttribute("role")).toBe("combobox");

    actionMock.searchQuotationMaterialsAction
      .mockResolvedValueOnce({
        items: [],
        error: "Material search failed. Check your connection and try again.",
        code: "UNKNOWN",
      })
      .mockResolvedValueOnce({
        items: [MATERIAL_FILTER],
        error: null,
        code: null,
      });
    await setInput("quotation-form-new-line-0-material", "FIL");
    await wait(360);
    expect(container.textContent).toContain(
      "Material search failed. Check your connection and try again.",
    );
    await clickButton("Retry");
    await flush();
    expect(actionMock.searchQuotationMaterialsAction).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("FIL-01 · CT filter");
  });

  it("selects a material search result and keeps the linked id in the payload", async () => {
    await render();
    await setInput("quotation-form-new-line-0-material", "FIL");
    await wait(360);
    await clickOption((text) => text.includes("FIL-01"));
    await submit();
    const lines = submittedLines();
    expect(lines[0]).toMatchObject({
      kind: "part",
      material_id: MATERIAL_FILTER.id,
    });
  });

  it("renders a service picker with a pinned free-text option that clears service_id", async () => {
    await render({
      lines: [
        { ...initial.lines[0], material_id: MATERIAL_FILTER.id },
        {
          ...initial.lines[1],
          service_id: "33333333-3333-4333-8333-333333333333",
        },
      ],
    });
    const serviceLabel = Array.from(container.querySelectorAll("label")).find(
      (label) => label.htmlFor === "quotation-form-new-line-1-service",
    );
    expect(serviceLabel?.textContent).toBe("Service (optional)");
    const serviceInput = inputById("quotation-form-new-line-1-service");
    await act(async () => {
      serviceInput.focus();
    });
    expect(container.textContent).toContain("Free-text line (no service master)");
    await clickOption((text) => text.includes("Free-text line (no service master)"));
    await submit();
    const lines = submittedLines();
    expect(lines[1]).toMatchObject({ kind: "service", service_id: null });
  });
});

describe("T5.3 prefill on select", () => {
  it("prefills description, HSN, unit, rate and GST from the chosen material", async () => {
    await render();
    await setInput("quotation-form-new-line-0-material", "FIL");
    await wait(360);
    await clickOption((text) => text.includes("FIL-01"));
    expect(inputById("quotation-form-new-line-0-desc").value).toBe(
      "CT filter 0.2 micron",
    );
    expect(inputById("quotation-form-new-line-0-hsn").value).toBe("8481");
    expect(inputById("quotation-form-new-line-0-unit").value).toBe("pcs");
    expect(inputById("quotation-form-new-line-0-rate").value).toBe("100.00");
    expect(inputById("quotation-form-new-line-0-gst").value).toBe("18");
    expect(container.textContent).toContain(
      "Selected: FIL-01 · CT filter — rate, HSN and GST filled from master. Edit them before saving.",
    );
  });

  it("leaves money blank when the master response is masked", async () => {
    actionMock.searchQuotationMaterialsAction.mockResolvedValue({
      items: [MATERIAL_MASKED],
      error: null,
      code: null,
    });
    await render();
    await setInput("quotation-form-new-line-0-material", "MASK");
    await wait(360);
    await clickOption((text) => text.includes("MASK-1"));
    expect(inputById("quotation-form-new-line-0-desc").value).toBe(
      "Masked part description",
    );
    expect(inputById("quotation-form-new-line-0-hsn").value).toBe("9018");
    expect(inputById("quotation-form-new-line-0-unit").value).toBe("box");
    expect(inputById("quotation-form-new-line-0-rate").value).toBe("");
    expect(inputById("quotation-form-new-line-0-gst").value).toBe("");
    expect(container.textContent).toContain(
      "Price not visible in master — enter the rate.",
    );
  });

  it("prefills service lines and re-prefills when the selection changes", async () => {
    actionMock.searchQuotationServicesAction
      .mockResolvedValueOnce({
        items: [SERVICE_INSTALL],
        error: null,
        code: null,
      })
      .mockResolvedValueOnce({
        items: [
          {
            ...SERVICE_INSTALL,
            id: "44444444-4444-4444-8444-444444444444",
            label: "SRV-02 · Calibration",
            name: "Calibration",
            description: "Calibration service",
            sac_code: "9988",
            hsn_sac: "9988",
            standard_charge_paise: 25000,
            gst_rate_bp: 1200,
          },
        ],
        error: null,
        code: null,
      });
    await render();
    await setInput("quotation-form-new-line-1-service", "SRV");
    await wait(360);
    await clickOption((text) => text.includes("SRV-01"));
    expect(inputById("quotation-form-new-line-1-desc").value).toBe("Installation");
    expect(inputById("quotation-form-new-line-1-hsn").value).toBe("9987");
    expect(inputById("quotation-form-new-line-1-rate").value).toBe("500.00");
    expect(inputById("quotation-form-new-line-1-gst").value).toBe("18");

    await setInput("quotation-form-new-line-1-service", "CAL");
    await wait(360);
    await clickOption((text) => text.includes("SRV-02"));
    expect(inputById("quotation-form-new-line-1-desc").value).toBe("Calibration");
    expect(inputById("quotation-form-new-line-1-hsn").value).toBe("9988");
    expect(inputById("quotation-form-new-line-1-rate").value).toBe("250.00");
    expect(inputById("quotation-form-new-line-1-gst").value).toBe("12");
  });

  it("keeps a legacy linked id as an echo option marked not in current master search", async () => {
    await render({
      lines: [
        {
          ...initial.lines[0],
          material_id: "99999999-9999-4999-8999-999999999999",
        },
        initial.lines[1],
      ],
    });
    const materialInput = inputById("quotation-form-new-line-0-material");
    expect(materialInput.value).toContain(
      "99999999-9999-4999-8999-999999999999 (not in current master search)",
    );
    await submit();
    expect(submittedLines()[0]).toMatchObject({
      material_id: "99999999-9999-4999-8999-999999999999",
    });
  });
});

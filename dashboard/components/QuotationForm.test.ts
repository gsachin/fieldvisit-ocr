// @vitest-environment jsdom
/**
 * T14/§12: web quotation preparation form submits parsed lines and converts
 * contingency rupees to integer paise for create and edit modes.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actionMock = vi.hoisted(() => ({
  createQuotationAction: vi.fn(),
  updateQuotationAction: vi.fn(),
}));

vi.mock("@/app/(app)/commercial/quotations/[id]/actions", () => actionMock);
vi.mock("@/app/(app)/commercial/quotations/actions", () => ({
  searchQuotationMaterialsAction: vi.fn(),
  searchQuotationServicesAction: vi.fn(),
}));

import { INITIAL_COMMERCIAL_ACTION_STATE } from "@/lib/commercial-actions";
import { QuotationForm } from "./QuotationForm";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  actionMock.createQuotationAction.mockReset();
  actionMock.updateQuotationAction.mockReset();
  actionMock.createQuotationAction.mockResolvedValue(
    INITIAL_COMMERCIAL_ACTION_STATE,
  );
  actionMock.updateQuotationAction.mockResolvedValue(
    INITIAL_COMMERCIAL_ACTION_STATE,
  );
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

function button(label: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll("button")).find(
    (element) => element.textContent?.trim() === label,
  );
  if (!found) throw new Error(`missing button ${label}`);
  return found as HTMLButtonElement;
}

const initial = {
  ticketId: "ticket-1",
  customerGstin: ["27", "ABCPE", "1234F", "1ZB"].join(""),
  validUntil: "2026-12-30",
  terms: "Net 15",
  description: "Internal reviewer note",
  contingency: "125.50",
  lines: [
    {
      kind: "part" as const,
      material_id: "11111111-1111-4111-8111-111111111111",
      service_id: "",
      description: "CT filter",
      hsn_sac: "8481",
      quantity: "2",
      unit: "pcs",
      rate: "100.00",
      discount: "1.20",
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
      discount: "0.00",
      gst: "18",
    },
  ],
};

describe("T14 QuotationForm", () => {
  it("creates a draft with parsed lines and contingency in paise", async () => {
    await act(async () => {
      root.render(
        createElement(QuotationForm, {
          mode: "create",
          initial,
          tickets: [{ id: "ticket-1", label: "TKT-1 · Centre" }],
        }),
      );
    });
    await act(async () => {
      button("Create draft quotation").click();
    });
    await flush();
    expect(actionMock.createQuotationAction).toHaveBeenCalledTimes(1);
    const formData = actionMock.createQuotationAction.mock.calls[0][1] as FormData;
    expect(formData.get("ticketId")).toBe("ticket-1");
    expect(formData.get("contingency")).toBe("125.50");
    expect(formData.get("description")).toBe("Internal reviewer note");
    expect(formData.get("customerGstin")).toBe(["27", "ABCPE", "1234F", "1ZB"].join(""));
    const lines = JSON.parse(String(formData.get("linesJson")));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({
      kind: "part",
      material_id: "11111111-1111-4111-8111-111111111111",
      description: "CT filter",
      rate_paise: 10000,
      discount_paise: 120,
      gst_rate_bp: 1800,
    });
    expect(lines[1]).toMatchObject({
      kind: "service",
      service_id: null,
      description: "Installation",
      rate_paise: 5000,
    });
  });

  it("saves an edited draft through the update action", async () => {
    await act(async () => {
      root.render(
        createElement(QuotationForm, {
          mode: "edit",
          quotationId: "quote-1",
          initial,
        }),
      );
    });
    await act(async () => {
      button("Save draft changes").click();
    });
    await flush();
    expect(actionMock.updateQuotationAction).toHaveBeenCalledTimes(1);
    const formData = actionMock.updateQuotationAction.mock.calls[0][1] as FormData;
    expect(formData.get("quotationId")).toBe("quote-1");
    expect(formData.get("contingency")).toBe("125.50");
    expect(JSON.parse(String(formData.get("linesJson")))).toHaveLength(2);
  });

  it("omits blank money keys and keeps explicit zero values in the line payload", async () => {
    const blankLineInitial = {
      ...initial,
      lines: [
        {
          ...initial.lines[0],
          rate: "",
          discount: "",
          gst: "",
        },
        {
          ...initial.lines[1],
          rate: "0",
          discount: "0",
          gst: "0",
        },
      ],
    };
    await act(async () => {
      root.render(
        createElement(QuotationForm, {
          mode: "create",
          initial: blankLineInitial,
          tickets: [{ id: "ticket-1", label: "TKT-1 · Centre" }],
        }),
      );
    });
    await act(async () => {
      button("Create draft quotation").click();
    });
    await flush();
    const formData = actionMock.createQuotationAction.mock.calls[0][1] as FormData;
    const lines = JSON.parse(String(formData.get("linesJson"))) as Record<string, unknown>[];
    expect(lines[0]).not.toHaveProperty("rate_paise");
    expect(lines[0]).not.toHaveProperty("discount_paise");
    expect(lines[0]).not.toHaveProperty("gst_rate_bp");
    expect(lines[1]).toMatchObject({
      rate_paise: 0,
      discount_paise: 0,
      gst_rate_bp: 0,
    });
  });

  it("blocks an invalid contingency locally without calling the action", async () => {
    await act(async () => {
      root.render(
        createElement(QuotationForm, {
          mode: "create",
          initial: { ...initial, contingency: "abc" },
          tickets: [{ id: "ticket-1", label: "TKT-1" }],
        }),
      );
    });
    await act(async () => {
      button("Create draft quotation").click();
    });
    await flush();
    expect(container.textContent).toContain("Enter the contingency in rupees");
    expect(actionMock.createQuotationAction).not.toHaveBeenCalled();
  });
});

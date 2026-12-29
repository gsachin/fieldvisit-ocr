// @vitest-environment jsdom
/**
 * CQW Phase 5 (T5.5): quotation context — optional internal note (<=2000
 * characters) on the preparer form and read-only attachment chips.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actionMock = vi.hoisted(() => ({
  createQuotationAction: vi.fn(),
  updateQuotationAction: vi.fn(),
  searchQuotationMaterialsAction: vi.fn(),
  searchQuotationServicesAction: vi.fn(),
}));

vi.mock("@/app/(app)/commercial/quotations/[id]/actions", () => ({
  createQuotationAction: actionMock.createQuotationAction,
  updateQuotationAction: actionMock.updateQuotationAction,
}));
vi.mock("@/app/(app)/commercial/quotations/actions", () => ({
  searchQuotationMaterialsAction: actionMock.searchQuotationMaterialsAction,
  searchQuotationServicesAction: actionMock.searchQuotationServicesAction,
}));

import { INITIAL_COMMERCIAL_ACTION_STATE } from "@/lib/commercial-actions";
import { AttachmentGrid } from "./AttachmentGrid";
import { QuotationForm } from "./QuotationForm";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

const initial = {
  ticketId: "ticket-1",
  customerGstin: "",
  validUntil: "2026-12-30",
  terms: "Net 15",
  description: "",
  contingency: "",
  lines: [
    {
      kind: "part" as const,
      material_id: "11111111-1111-4111-8111-111111111111",
      service_id: "",
      description: "CT filter",
      hsn_sac: "8481",
      quantity: "1",
      unit: "pcs",
      rate: "",
      discount: "",
      gst: "",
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

async function setTextarea(id: string, value: string) {
  const element = container.querySelector(`#${id}`) as HTMLTextAreaElement | null;
  if (!element) throw new Error(`missing textarea ${id}`);
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function submit() {
  const button = Array.from(container.querySelectorAll("button")).find(
    (candidate) => candidate.textContent?.trim() === "Create draft quotation",
  );
  if (!button) throw new Error("missing submit button");
  await act(async () => {
    button.click();
  });
  await flush();
}

describe("CQW Quotation context (T5.5)", () => {
  it("renders the optional internal note textarea after Terms and submits exactly 2000 characters", async () => {
    await act(async () => {
      root.render(
        createElement(QuotationForm, {
          mode: "create",
          initial,
          tickets: [{ id: "ticket-1", label: "TKT-1 · Centre" }],
        }),
      );
    });
    const fields = Array.from(container.querySelectorAll("label"));
    const terms = fields.find((label) => label.textContent === "Terms");
    const note = fields.find(
      (label) => label.textContent === "Internal note for reviewers (optional)",
    );
    expect(terms).toBeDefined();
    expect(note).toBeDefined();
    expect(
      terms && note
        ? terms.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING
        : 0,
    ).toBeTruthy();
    expect(container.textContent).toContain(
      "Internal context for the approval team — never printed on the customer's PDF.",
    );
    const textarea = container.querySelector(
      "#quotation-form-new-description",
    ) as HTMLTextAreaElement | null;
    expect(textarea?.getAttribute("maxlength")).toBe("2000");

    const description = "N".repeat(2000);
    await setTextarea("quotation-form-new-description", description);
    await submit();
    expect(actionMock.createQuotationAction).toHaveBeenCalledTimes(1);
    const formData = actionMock.createQuotationAction.mock.calls[0][1] as FormData;
    expect(formData.get("description")).toBe(description);
  });

  it("rejects a 2001-character internal note client-side without calling the action", async () => {
    await act(async () => {
      root.render(
        createElement(QuotationForm, {
          mode: "create",
          initial,
          tickets: [{ id: "ticket-1", label: "TKT-1 · Centre" }],
        }),
      );
    });
    await setTextarea("quotation-form-new-description", "N".repeat(2001));
    await submit();
    expect(container.textContent).toContain(
      "Keep the internal note under 2000 characters.",
    );
    expect(actionMock.createQuotationAction).not.toHaveBeenCalled();
  });

  it("renders context attachment chips linking to /api/attachments/[id]", async () => {
    await act(async () => {
      root.render(
        createElement(AttachmentGrid, {
          items: [
            {
              id: "att-q-1",
              filename: "site-photo.png",
              mime: "image/png",
              size_bytes: 2048,
              created_at: "2026-12-01T10:00:00Z",
            },
            {
              id: "att-q-2",
              filename: "wiring.pdf",
              mime: "application/pdf",
              size_bytes: 4096,
              created_at: "2026-12-01T10:01:00Z",
            },
          ],
          emptyText: "No files were attached by the field engineer.",
        }),
      );
    });
    const photo = container.querySelector('a[href="/api/attachments/att-q-1"]');
    expect(photo).not.toBeNull();
    expect(photo?.textContent).toContain("Quotation context");
    const file = container.querySelector('a[href="/api/attachments/att-q-2"]');
    expect(file?.textContent).toContain("wiring.pdf");
  });

  it("keeps the legacy attachment-grid empty copy as the default", async () => {
    await act(async () => {
      root.render(createElement(AttachmentGrid, { items: [] }));
    });
    expect(container.textContent).toContain("No evidence uploaded.");
  });
});

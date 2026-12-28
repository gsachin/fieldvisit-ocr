// @vitest-environment jsdom
/**
 * G12 / RM-041: PO capture/edit, mismatch exception approval confirmation and
 * release/reversal client forms validate locally, preserve values on errors
 * and submit the expected payloads.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const actionMock = vi.hoisted(() => ({
  savePurchaseOrderAction: vi.fn(),
  approvePurchaseOrderAction: vi.fn(),
  createReleaseAction: vi.fn(),
  reverseReleaseAction: vi.fn(),
}));

vi.mock("@/app/(app)/commercial/quotations/[id]/actions", () => actionMock);

import {
  INITIAL_COMMERCIAL_ACTION_STATE,
  emptyPurchaseOrderLine,
  type PurchaseOrderFormValues,
} from "@/lib/commercial-actions";
import { PurchaseOrderApproveForm } from "./PurchaseOrderApproveForm";
import { PurchaseOrderForm } from "./PurchaseOrderForm";
import { ReleasePanel } from "./ReleasePanel";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

beforeAll(() => {
  if (typeof HTMLDialogElement !== "undefined") {
    HTMLDialogElement.prototype.showModal = function showModal(
      this: HTMLDialogElement,
    ) {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
      this.removeAttribute("open");
      this.dispatchEvent(new Event("close"));
    };
  }
});

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  for (const fn of Object.values(actionMock)) fn.mockReset();
  actionMock.savePurchaseOrderAction.mockResolvedValue(
    INITIAL_COMMERCIAL_ACTION_STATE,
  );
  actionMock.approvePurchaseOrderAction.mockResolvedValue(
    INITIAL_COMMERCIAL_ACTION_STATE,
  );
  actionMock.createReleaseAction.mockResolvedValue(
    INITIAL_COMMERCIAL_ACTION_STATE,
  );
  actionMock.reverseReleaseAction.mockResolvedValue(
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

async function setInput(selector: string, value: string) {
  const input = container.querySelector(selector) as
    | HTMLInputElement
    | HTMLTextAreaElement;
  const proto =
    input instanceof HTMLTextAreaElement
      ? window.HTMLTextAreaElement.prototype
      : window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  await act(async () => {
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const poInitial: PurchaseOrderFormValues = {
  poNumber: "",
  poDate: "",
  billingAddress: "",
  deliveryAddress: "",
  pan: "",
  gstin: ["27", "ABCPE", "1234F", "1ZB"].join(""),
  contact: "",
  terms: "",
  documentAttachmentId: "",
  lines: [
    {
      description: "CT filter",
      hsn_sac: "8481",
      quantity: "2",
      rate: "500.00",
      discount: "50.00",
      gst: "18",
    },
  ],
};

describe("G12 commercial workspace forms", () => {
  it("validates PO capture fields, builds paise payload and preserves values on error", async () => {
    actionMock.savePurchaseOrderAction.mockResolvedValue({
      error: "PO number already exists.",
      fieldErrors: { po_number: "PO number already exists." },
      success: null,
      code: "VALIDATION_FAILED",
      requestId: "ref-po-1",
    });
    await act(async () => {
      root.render(
        createElement(PurchaseOrderForm, {
          mode: "create",
          quotationId: "quote-1",
          initial: poInitial,
        }),
      );
    });
    await act(async () => {
      button("Capture purchase order").click();
    });
    expect(container.textContent).toContain("Enter the customer PO number.");
    expect(actionMock.savePurchaseOrderAction).not.toHaveBeenCalled();

    await setInput("#po-form-new-number", "PO-100");
    await act(async () => {
      button("Capture purchase order").click();
    });
    await flush();
    expect(actionMock.savePurchaseOrderAction).toHaveBeenCalledTimes(1);
    const formData = actionMock.savePurchaseOrderAction.mock
      .calls[0][1] as FormData;
    expect(formData.get("poNumber")).toBe("PO-100");
    expect(formData.get("gstin")).toBe(["27", "ABCPE", "1234F", "1ZB"].join(""));
    const lines = JSON.parse(String(formData.get("linesJson")));
    expect(lines).toEqual([
      {
        description: "CT filter",
        hsn_sac: "8481",
        quantity: 2,
        rate_paise: 50000,
        discount_paise: 5000,
        gst_rate_bp: 1800,
      },
    ]);
    expect((container.querySelector("#po-form-new-number") as HTMLInputElement).value).toBe(
      "PO-100",
    );
    expect(container.textContent).toContain("PO number already exists.");
    expect(container.textContent).toContain("ref-po-1");
  });

  it("requires exception reason and confirms mismatch PO approval", async () => {
    await act(async () => {
      root.render(
        createElement(PurchaseOrderApproveForm, {
          quotationId: "quote-1",
          poId: "po-1",
          poValuePaise: 114600,
          quotationTotalPaise: 112100,
          mismatchPaise: 2500,
        }),
      );
    });
    expect(container.textContent).toContain("PO higher by ₹25.00");
    await act(async () => {
      button("Approve PO with exception…").click();
    });
    expect(container.textContent).toContain(
      "Add an exception reason for approving a PO",
    );
    expect(actionMock.approvePurchaseOrderAction).not.toHaveBeenCalled();

    await setInput("#po-approve-po-1-reason", "Customer revised scope on call.");
    await act(async () => {
      button("Approve PO with exception…").click();
    });
    expect(container.textContent).toContain(
      "Approve PO with a mismatch exception?",
    );
    await act(async () => {
      button("Confirm approval with exception").click();
    });
    await flush();
    const formData = actionMock.approvePurchaseOrderAction.mock
      .calls[0][1] as FormData;
    expect(formData.get("poId")).toBe("po-1");
    expect(formData.get("exceptionReason")).toBe(
      "Customer revised scope on call.",
    );
  });

  it("requires exception reason without approved PO and submits release lines", async () => {
    await act(async () => {
      root.render(
        createElement(ReleasePanel, {
          quotationId: "quote-1",
          quotationStatus: "accepted",
          partLines: [
            { lineNo: 1, description: "CT filter", remaining: "1" },
            { lineNo: 2, description: "Done line", remaining: "0" },
          ],
          approvedPoId: null,
          releases: [],
          canRelease: true,
        }),
      );
    });
    await setInput("#release-qty-1", "1");
    await act(async () => {
      button("Record parts release").click();
    });
    expect(container.textContent).toContain(
      "Record why parts are released without an approved PO",
    );
    expect(actionMock.createReleaseAction).not.toHaveBeenCalled();

    await setInput("#release-exception-reason", "Covered under warranty");
    await act(async () => {
      button("Record parts release").click();
    });
    await flush();
    const formData = actionMock.createReleaseAction.mock
      .calls[0][1] as FormData;
    expect(formData.get("purchaseOrderId")).toBe("");
    expect(formData.get("exceptionType")).toBe("warranty");
    expect(formData.get("exceptionReason")).toBe("Covered under warranty");
    expect(JSON.parse(String(formData.get("linesJson")))).toEqual([
      { line_no: 1, quantity: 1 },
    ]);
  });

  it("submits reversal reason for an approved release", async () => {
    await act(async () => {
      root.render(
        createElement(ReleasePanel, {
          quotationId: "quote-1",
          quotationStatus: "accepted",
          partLines: [{ lineNo: 1, description: "CT filter", remaining: "1" }],
          approvedPoId: "11111111-1111-4111-8111-111111111111",
          approvedPoNumber: "PO-100",
          releases: [
            {
              id: "release-1",
              materialId: "mat-1",
              quantity: 1,
              releasedAt: "2026-12-03T10:00:00Z",
              quotationLineId: "line-1",
            },
          ],
          canRelease: true,
        }),
      );
    });
    expect(container.textContent).toContain("Releasing against approved PO PO-100.");
    expect(container.textContent).toContain(
      "restores unconsumed issued stock",
    );
    await setInput("#reverse-reason-release-1", "Returned by engineer");
    await act(async () => {
      button("Reverse release").click();
    });
    await flush();
    const formData = actionMock.reverseReleaseAction.mock
      .calls[0][1] as FormData;
    expect(formData.get("releaseId")).toBe("release-1");
    expect(formData.get("reason")).toBe("Returned by engineer");
  });

  it("exposes add/remove lines in the PO form", async () => {
    await act(async () => {
      root.render(
        createElement(PurchaseOrderForm, {
          mode: "create",
          quotationId: "quote-1",
          initial: poInitial,
        }),
      );
    });
    await act(async () => {
      button("Add line").click();
    });
    expect(container.querySelectorAll(".po-line-row").length).toBe(2);
    await act(async () => {
      button("Remove").click();
    });
    expect(container.querySelectorAll(".po-line-row").length).toBe(1);
    expect(emptyPurchaseOrderLine().gst).toBe("18");
  });
});

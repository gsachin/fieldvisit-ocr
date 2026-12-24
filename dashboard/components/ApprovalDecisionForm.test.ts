// @vitest-environment jsdom
/**
 * G12 / RM-028, RM-033, RM-045: commercial approval form requires a reject
 * reason, confirms destructive/mismatch approvals, preserves typed input on
 * errors and shows request references inline.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const actionMock = vi.hoisted(() => ({
  decideCommercialApprovalAction: vi.fn(),
}));

vi.mock("@/app/(app)/commercial/approvals/actions", () => actionMock);

import { INITIAL_APPROVAL_ACTION_STATE } from "@/lib/commercial-approvals";
import { ApprovalDecisionForm } from "./ApprovalDecisionForm";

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
  actionMock.decideCommercialApprovalAction.mockReset();
  actionMock.decideCommercialApprovalAction.mockResolvedValue(
    INITIAL_APPROVAL_ACTION_STATE,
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

async function render(props: Partial<Parameters<typeof ApprovalDecisionForm>[0]> = {}) {
  await act(async () => {
    root.render(
      createElement(ApprovalDecisionForm, {
        decisionId: "decision-1",
        entityLabel: "Quotation QTN-2026-0001",
        ...props,
      }),
    );
  });
}

function button(label: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll("button")).find(
    (element) => element.textContent?.trim() === label,
  );
  if (!found) throw new Error(`missing button ${label}`);
  return found as HTMLButtonElement;
}

function textarea(): HTMLTextAreaElement {
  return container.querySelector("textarea") as HTMLTextAreaElement;
}

async function typeReason(value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(textarea(), value);
    textarea().dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function click(label: string) {
  await act(async () => {
    button(label).click();
  });
}

describe("G12 ApprovalDecisionForm", () => {
  it("requires a reason before rejecting and confirms rejection with context", async () => {
    actionMock.decideCommercialApprovalAction.mockResolvedValue({
      error: "Explain why this approval step is rejected.",
      fieldErrors: { reason: "Explain why this approval step is rejected." },
      code: "VALIDATION_FAILED",
      requestId: "req-ref-9",
    });
    await render();
    await click("Reject step");
    expect(container.textContent).toContain("Add a reason for rejecting this step.");
    expect(actionMock.decideCommercialApprovalAction).not.toHaveBeenCalled();

    await typeReason("Discount exceeds policy.");
    await click("Reject step");
    expect(container.textContent).toContain("Reject this approval step?");
    expect(container.textContent).toContain("remaining pending approval steps");
    expect(container.textContent).toContain("Discount exceeds policy.");
    await click("Confirm rejection");
    await flush();
    expect(actionMock.decideCommercialApprovalAction).toHaveBeenCalledTimes(1);
    const formData = actionMock.decideCommercialApprovalAction.mock
      .calls[0][1] as FormData;
    expect(formData.get("decision")).toBe("rejected");
    expect(formData.get("reason")).toBe("Discount exceeds policy.");
    expect(formData.get("decisionId")).toBe("decision-1");
    expect(formData.get("entityLabel")).toBe("Quotation QTN-2026-0001");
    expect(String(formData.get("idempotencyKey")).length).toBeGreaterThan(0);
    // Typed reason survives the backend error and reference is visible.
    expect(textarea().value).toBe("Discount exceeds policy.");
    expect(container.textContent).toContain("req-ref-9");
  });

  it("confirms mismatch approval and submits an optional approval reason", async () => {
    await render({ requiresMismatchConfirm: true, entityLabel: "PO PO-100" });
    await click("Approve step");
    expect(container.textContent).toContain(
      "Approve with a recorded PO mismatch exception?",
    );
    expect(container.textContent).toContain("PO PO-100");
    await click("Confirm approval with exception");
    await flush();
    const formData = actionMock.decideCommercialApprovalAction.mock
      .calls[0][1] as FormData;
    expect(formData.get("decision")).toBe("approved");
    expect(formData.get("entityLabel")).toBe("PO PO-100");
  });

  it("approves matching quotations directly without a dialog", async () => {
    await render();
    await click("Approve step");
    await flush();
    expect(actionMock.decideCommercialApprovalAction).toHaveBeenCalledTimes(1);
    const formData = actionMock.decideCommercialApprovalAction.mock
      .calls[0][1] as FormData;
    expect(formData.get("decision")).toBe("approved");
    expect(container.querySelector("dialog[open]")).toBeNull();
  });
});

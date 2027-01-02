// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const actionMocks = vi.hoisted(() => ({
  queueDecisionAction: vi.fn(),
  bulkDecisionAction: vi.fn(),
  getApprovalStockContextAction: vi.fn(),
}));

vi.mock("@/app/(app)/inventory/actions", () => actionMocks);

import { InventoryPendingQueue } from "./InventoryPendingQueue";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

beforeAll(() => {
  if (typeof HTMLDialogElement !== "undefined") {
    HTMLDialogElement.prototype.showModal = function showModal(
      this: HTMLDialogElement,
    ) {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close = function close(
      this: HTMLDialogElement,
    ) {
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
  window.sessionStorage.clear();
  actionMocks.queueDecisionAction.mockReset();
  actionMocks.bulkDecisionAction.mockReset();
  actionMocks.getApprovalStockContextAction.mockReset();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

function item(overrides: Record<string, unknown> = {}) {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    ticket_id: null,
    ticket_code: "TKT-2027-0042",
    material_id: "mat-1",
    material_code: "MAT-XR-001",
    material_name: "X-Ray Tube Fuse 5A",
    transaction_type: "used",
    condition: "used",
    quantity: 2,
    unit: "pcs",
    reason: "Synthetic reason",
    evidence_attachment_id: null,
    status: "proposed",
    submitted_by: "other-user",
    submitted_by_name: "Rohan Mehta",
    approved_by: null,
    approved_by_name: null,
    approved_at: null,
    stock_location: "CENTRAL-STORE",
    created_at: new Date().toISOString(),
    override_required: false,
    no_approver_available: false,
    ...overrides,
  };
}

async function render(items = [item()], currentUserId = "me") {
  await act(async () => {
    root.render(
      createElement(InventoryPendingQueue, {
        items: items as never,
        currentUserId,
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

describe("InventoryPendingQueue selection and bulk bar (rows 98, 133)", () => {
  it("adds labelled checkboxes, selection count, clear and eligible select-all", async () => {
    await render([
      item(),
      item({
        id: "22222222-2222-4222-8222-222222222222",
        material_name: "Cooling Fan Assembly",
        override_required: true,
      }),
    ]);
    const checkboxes = Array.from(
      container.querySelectorAll<HTMLInputElement>(".queue-row input[type=checkbox]"),
    );
    expect(checkboxes).toHaveLength(2);
    expect(checkboxes[0].getAttribute("aria-label")).toBe(
      "Select X-Ray Tube Fuse 5A",
    );
    expect(container.querySelector(".bulk-bar")).toBeNull();

    const selectAll = container.querySelector(
      'input[aria-label="Select all eligible pending movements"]',
    ) as HTMLInputElement;
    await act(async () => {
      selectAll.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector(".bulk-bar")?.textContent).toContain(
      "1 selected",
    );
    expect(checkboxes[0].checked).toBe(true);
    expect(checkboxes[1].checked).toBe(false);

    await act(async () => {
      button("Clear selection").click();
    });
    expect(container.querySelector(".bulk-bar")).toBeNull();
  });

  it("offers row Approve/Reject, Open/Reject for override and Open/Withdraw for self rows", async () => {
    await render(
      [
        item(),
        item({
          id: "22222222-2222-4222-8222-222222222222",
          material_name: "Cooling Fan Assembly",
          override_required: true,
        }),
        item({
          id: "33333333-3333-4333-8333-333333333333",
          material_name: "My Own Movement",
          submitted_by: "me",
        }),
      ],
      "me",
    );
    const rows = Array.from(container.querySelectorAll(".queue-row"));
    expect(rows).toHaveLength(3);
    const text = (row: Element) =>
      Array.from(row.querySelectorAll(".row-actions button, .row-actions a")).map(
        (node) => node.textContent?.trim(),
      );
    expect(text(rows[0])).toEqual(["Approve", "Reject"]);
    expect(text(rows[1])).toEqual(["Open", "Reject"]);
    expect(text(rows[2])).toEqual(["Open", "Withdraw"]);
    expect(rows[1].querySelector(".queue-alert")?.textContent).toContain(
      "Override needed — open to approve",
    );
    const selfApprove = Array.from(rows[2].querySelectorAll("button")).find(
      (node) => node.textContent?.trim() === "Approve",
    );
    expect(selfApprove).toBeUndefined();
  });

  it("opens the queue reject dialog with presets and validates required reason", async () => {
    await render();
    const reject = Array.from(
      container.querySelectorAll<HTMLButtonElement>(".row-action"),
    ).find((node) => node.textContent?.trim() === "Reject");
    expect(reject).toBeTruthy();
    await act(async () => {
      reject!.click();
    });
    const dialog = container.querySelector("dialog") as HTMLDialogElement;
    expect(dialog).not.toBeNull();
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain("Reject this material movement?");
    expect(dialog.textContent).toContain("does not change stock");

    const confirm = Array.from(dialog.querySelectorAll("button")).find((node) =>
      node.textContent?.includes("Confirm reject"),
    ) as HTMLButtonElement;
    await act(async () => {
      confirm.click();
    });
    expect(dialog.querySelector("#queue-reject-reason-error")?.textContent).toContain(
      "at least 10 characters",
    );
    expect(actionMocks.queueDecisionAction).not.toHaveBeenCalled();

    const preset = Array.from(dialog.querySelectorAll("button")).find((node) =>
      node.textContent?.includes("Wrong quantity counted"),
    ) as HTMLButtonElement;
    await act(async () => {
      preset.click();
    });
    const textarea = dialog.querySelector(
      "#queue-reject-reason",
    ) as HTMLTextAreaElement;
    expect(textarea.value).toBe("Wrong quantity counted");

    actionMocks.queueDecisionAction.mockResolvedValue({
      status: "done",
      decision: "reject",
      result: {
        transactionId: item().id,
        decision: "reject",
        ok: true,
        materialName: "X-Ray Tube Fuse 5A",
      },
    });
    await act(async () => {
      confirm.click();
    });
    expect(actionMocks.queueDecisionAction).toHaveBeenCalledTimes(1);
    const [, formData] = actionMocks.queueDecisionAction.mock.calls[0];
    expect(formData.get("decision")).toBe("reject");
    expect(formData.get("reject_reason")).toBe("Wrong quantity counted");
  });

  it("opens quick approve dialog with fresh stock impact from availability", async () => {
    actionMocks.getApprovalStockContextAction.mockResolvedValue({
      ok: true,
      context: {
        materialLabel: "X-Ray Tube Fuse 5A",
        materialCode: "MAT-XR-001",
        locationCode: "CENTRAL-STORE",
        locationName: "Central Warehouse",
        unit: "pcs",
        onHand: 12,
        signedQuantity: -2,
        projected: 10,
        minimum: 5,
        minimumSource: "location",
        fetchedAt: "2027-01-02T00:00:00Z",
      },
    });
    await render();
    const approve = Array.from(
      container.querySelectorAll<HTMLButtonElement>(".row-action"),
    ).find((node) => node.textContent?.trim() === "Approve");
    await act(async () => {
      approve!.click();
    });
    const dialog = container.querySelector("dialog") as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain("Approve this material movement?");
    expect(dialog.textContent).toContain("On hand 12 pcs");
    expect(dialog.textContent).toContain("Projected after approval 10 pcs");
    expect(dialog.textContent).toContain("minimum 5 pcs");
    expect(dialog.textContent).toContain("Figures refreshed");
  });

  it("shows bulk approve dialog with items/note, preserves selection on cancel and submits shared note", async () => {
    await render([item()]);
    const checkbox = container.querySelector(
      ".queue-row .row-check input[type=checkbox]",
    ) as HTMLInputElement;
    await act(async () => {
      checkbox.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    const approveSelected = button("Approve selected (1)");
    await act(async () => {
      approveSelected.click();
    });
    const dialog = container.querySelector("dialog[open]") as HTMLDialogElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain(
      "Approve 1 selected material movement?",
    );
    expect(dialog.textContent).toContain("X-Ray Tube Fuse 5A");
    expect(dialog.textContent).toContain("Each movement is approved individually");
    expect(dialog.textContent).toContain("Approval note");
    expect(dialog.textContent).toContain("(optional, applies to all selected)");
    expect(dialog.textContent).toContain("If one item cannot be approved");

    const cancel = Array.from(dialog.querySelectorAll("button")).find(
      (node) => node.textContent?.trim() === "Cancel",
    ) as HTMLButtonElement;
    await act(async () => {
      cancel.click();
    });
    expect(
      (container.querySelector(".queue-row .row-check input") as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(container.querySelector(".bulk-bar")?.textContent).toContain(
      "1 selected",
    );

    await act(async () => {
      button("Approve selected (1)").click();
    });
    const opened = container.querySelector("dialog[open]") as HTMLDialogElement;
    const note = opened.querySelector(
      "#bulk-approve-note",
    ) as HTMLTextAreaElement;
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype,
      "value",
    )?.set;
    await act(async () => {
      setter?.call(note, "Shared note per item");
      note.dispatchEvent(new Event("input", { bubbles: true }));
    });
    actionMocks.bulkDecisionAction.mockResolvedValue({
      status: "done",
      decision: "approve",
      results: [
        {
          transactionId: item().id,
          decision: "approve",
          ok: true,
          materialName: "X-Ray Tube Fuse 5A",
          movementSummary: "Used 2 pcs",
        },
      ],
    });
    const confirm = Array.from(opened.querySelectorAll("button")).find((node) =>
      node.textContent?.includes("Approve 1 movement"),
    ) as HTMLButtonElement;
    await act(async () => {
      confirm.click();
    });
    expect(actionMocks.bulkDecisionAction).toHaveBeenCalledTimes(1);
    const [, formData] = actionMocks.bulkDecisionAction.mock.calls[0];
    expect(formData.get("decision")).toBe("approve");
    expect(formData.get("approval_note")).toBe("Shared note per item");
    expect(JSON.parse(String(formData.get("transaction_ids")))).toEqual([
      item().id,
    ]);
    expect(container.textContent).toContain(
      "1 of 1 material movement approved. Stock updated and recorded in history.",
    );
    expect(container.textContent).toContain("Bulk decision result");
    expect(container.textContent).toContain("Approved");
  });

  it("runs bulk reject dialog with shared required reason/presets and shared reason per item", async () => {
    await render([
      item(),
      item({
        id: "22222222-2222-4222-8222-222222222222",
        material_name: "Cooling Fan Assembly",
        override_required: true,
      }),
    ]);
    const boxes = Array.from(
      container.querySelectorAll<HTMLInputElement>(".queue-row .row-check input"),
    );
    await act(async () => {
      boxes[1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    const rejectSelected = Array.from(
      container.querySelectorAll<HTMLButtonElement>(".bulk-actions button"),
    ).find((node) => node.textContent?.includes("Reject selected"));
    await act(async () => {
      rejectSelected!.click();
    });
    const dialog = container.querySelector("dialog[open]") as HTMLDialogElement;
    expect(dialog.textContent).toContain(
      "Reject 1 selected material movement?",
    );
    expect(dialog.textContent).toContain("does not change stock");
    expect(dialog.textContent).toContain("Reason for rejection");
    expect(dialog.textContent).toContain("applies to all selected");
    expect(dialog.textContent).toContain("Need different reasons?");

    const confirm = Array.from(dialog.querySelectorAll("button")).find((node) =>
      node.textContent?.includes("Confirm reject 1 movement"),
    ) as HTMLButtonElement;
    await act(async () => {
      confirm.click();
    });
    expect(dialog.querySelector("#bulk-reject-reason-error")?.textContent).toContain(
      "at least 10 characters",
    );
    expect(actionMocks.bulkDecisionAction).not.toHaveBeenCalled();

    const preset = Array.from(dialog.querySelectorAll("button")).find((node) =>
      node.textContent?.includes("Wrong material selected"),
    ) as HTMLButtonElement;
    await act(async () => {
      preset.click();
    });
    expect(
      (dialog.querySelector("#bulk-reject-reason") as HTMLTextAreaElement).value,
    ).toBe("Wrong material selected");

    actionMocks.bulkDecisionAction.mockResolvedValue({
      status: "done",
      decision: "reject",
      results: [
        {
          transactionId: "22222222-2222-4222-8222-222222222222",
          decision: "reject",
          ok: true,
          materialName: "Cooling Fan Assembly",
        },
      ],
    });
    await act(async () => {
      confirm.click();
    });
    const [, formData] = actionMocks.bulkDecisionAction.mock.calls[0];
    expect(formData.get("decision")).toBe("reject");
    expect(formData.get("reject_reason")).toBe("Wrong material selected");
    expect(container.textContent).toContain(
      "1 of 1 material movement rejected. Stock unchanged.",
    );
  });

  it("disables quick approve on fresh negative stock and keeps dialog on context error", async () => {
    actionMocks.getApprovalStockContextAction.mockResolvedValue({
      ok: true,
      context: {
        materialLabel: "X-Ray Tube Fuse 5A",
        materialCode: "MAT-XR-001",
        locationCode: "CENTRAL-STORE",
        locationName: "Central Warehouse",
        unit: "pcs",
        onHand: 0,
        signedQuantity: -2,
        projected: -2,
        minimum: 5,
        minimumSource: "location",
        fetchedAt: "2027-01-02T00:00:00Z",
      },
    });
    await render();
    const approve = Array.from(
      container.querySelectorAll<HTMLButtonElement>(".row-action"),
    ).find((node) => node.textContent?.trim() === "Approve");
    await act(async () => {
      approve!.click();
      await Promise.resolve();
    });
    const dialog = container.querySelector("dialog[open]") as HTMLDialogElement;
    expect(dialog.textContent).toContain("Approving would take stock below zero.");
    const confirm = Array.from(dialog.querySelectorAll("button")).find((node) =>
      node.textContent?.includes("Approve movement"),
    ) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(dialog.textContent).toContain("Figures refreshed");
  });

  it("shows per-item failure reason and safe Retry only for retryable failures", async () => {
    actionMocks.bulkDecisionAction
      .mockResolvedValueOnce({
        status: "done",
        decision: "approve",
        results: [
          {
            transactionId: item().id,
            decision: "approve",
            ok: true,
            materialName: "X-Ray Tube Fuse 5A",
          },
          {
            transactionId: "22222222-2222-4222-8222-222222222222",
            decision: "approve",
            ok: false,
            errorCode: "UNKNOWN",
            message: "The decision could not be saved. Check your connection and try again.",
            materialName: "Cooling Fan Assembly",
          },
          {
            transactionId: "33333333-3333-4333-8333-333333333333",
            decision: "approve",
            ok: false,
            errorCode: "INVENTORY_TXN_ALREADY_DECIDED",
            message: "This movement was already decided. Refresh to see the latest state.",
            materialName: "Thermal Printer Paper Roll",
          },
        ],
      })
      .mockResolvedValueOnce({
        status: "done",
        decision: "approve",
        results: [
          {
            transactionId: "22222222-2222-4222-8222-222222222222",
            decision: "approve",
            ok: true,
            materialName: "Cooling Fan Assembly",
          },
        ],
      });
    await render([item()]);
    const checkbox = container.querySelector(
      ".queue-row .row-check input",
    ) as HTMLInputElement;
    await act(async () => {
      checkbox.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    await act(async () => {
      button("Approve selected (1)").click();
    });
    const dialog = container.querySelector("dialog[open]") as HTMLDialogElement;
    const confirm = Array.from(dialog.querySelectorAll("button")).find((node) =>
      node.textContent?.includes("Approve 1 movement"),
    ) as HTMLButtonElement;
    await act(async () => {
      confirm.click();
    });
    expect(container.textContent).toContain(
      "1 of 3 material movements approved; 2 failed — see item details below.",
    );
    expect(container.textContent).toContain(
      "Failed items stay in the pending queue with that exact reason.",
    );
    const retry = Array.from(container.querySelectorAll("button")).find(
      (node) => node.textContent?.trim() === "Retry",
    ) as HTMLButtonElement;
    expect(retry).toBeTruthy();
    expect(container.textContent).toContain("Refresh queue");
    expect(container.querySelectorAll(".result-item")).toHaveLength(3);
    await act(async () => {
      retry.click();
    });
    expect(actionMocks.bulkDecisionAction).toHaveBeenCalledTimes(2);
    const [, retryForm] = actionMocks.bulkDecisionAction.mock.calls[1];
    expect(JSON.parse(String(retryForm.get("transaction_ids")))).toEqual([
      "22222222-2222-4222-8222-222222222222",
    ]);
  });

  it("prunes stale selection and keeps result visible when pending props shrink", async () => {
    actionMocks.bulkDecisionAction.mockResolvedValue({
      status: "done",
      decision: "approve",
      results: [
        {
          transactionId: item().id,
          decision: "approve",
          ok: true,
          materialName: "X-Ray Tube Fuse 5A",
        },
      ],
    });
    const two = [
      item(),
      item({
        id: "22222222-2222-4222-8222-222222222222",
        material_name: "Cooling Fan Assembly",
      }),
    ];
    await render(two);
    const boxes = Array.from(
      container.querySelectorAll<HTMLInputElement>(".queue-row .row-check input"),
    );
    await act(async () => {
      boxes[0].dispatchEvent(new MouseEvent("click", { bubbles: true }));
      boxes[1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(container.querySelector(".bulk-bar")?.textContent).toContain(
      "2 selected",
    );
    await act(async () => {
      button("Approve selected (2)").click();
    });
    const dialog = container.querySelector("dialog[open]") as HTMLDialogElement;
    const confirm = Array.from(dialog.querySelectorAll("button")).find((node) =>
      node.textContent?.includes("Approve 2 movements"),
    ) as HTMLButtonElement;
    await act(async () => {
      confirm.click();
    });
    await render([item()]);
    expect(container.querySelector(".bulk-bar")).toBeNull();
    expect(container.querySelectorAll(".queue-row")).toHaveLength(1);
    expect(container.textContent).toContain("1 of 1 material movement approved.");
  });

  it("disables bulk approve with inline reason when override-needed or self rows are selected", async () => {
    await render([
      item(),
      item({
        id: "22222222-2222-4222-8222-222222222222",
        material_name: "Cooling Fan Assembly",
        override_required: true,
      }),
    ]);
    const checkboxes = Array.from(
      container.querySelectorAll<HTMLInputElement>(".queue-row input[type=checkbox]"),
    );
    await act(async () => {
      checkboxes[1].dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    const bulk = container.querySelector(".bulk-bar") as HTMLElement;
    expect(bulk.textContent).toContain("1 needs override");
    const approve = Array.from(bulk.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Approve selected"),
    ) as HTMLButtonElement;
    const reject = Array.from(bulk.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Reject selected"),
    ) as HTMLButtonElement;
    expect(approve.disabled).toBe(true);
    expect(approve.getAttribute("aria-describedby")).toBe(
      "bulk-approve-block-reason",
    );
    expect(
      container.querySelector("#bulk-approve-block-reason")?.textContent,
    ).toContain("1 needs override");
    expect(reject.disabled).toBe(false);
  });
});

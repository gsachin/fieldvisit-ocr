// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const actionMock = vi.hoisted(() => ({
  decideMaterialAction: vi.fn(),
}));

vi.mock("@/app/(app)/inventory/[id]/actions", () => actionMock);

import { MaterialDecisionForm } from "./MaterialDecisionForm";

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
  actionMock.decideMaterialAction.mockReset();
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

async function render(props: Record<string, unknown> = {}) {
  await act(async () => {
    root.render(
      createElement(MaterialDecisionForm, {
        transactionId: "tx-1",
        isSubmitter: false,
        materialLabel: "X-Ray Tube Fuse 5A (MAT-XR-001)",
        movementSummary: "Used 2 pcs",
        ticketCode: "TKT-2027-0042",
        locationSummary: "CENTRAL-STORE · Central Warehouse",
        ...props,
      }),
    );
  });
}

function setTextarea(id: string, value: string) {
  const textarea = container.querySelector(
    `#${id}`,
  ) as HTMLTextAreaElement;
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    "value",
  )?.set;
  setter?.call(textarea, value);
  textarea.dispatchEvent(new Event("input", { bubbles: true }));
}

function submitWith(button: HTMLButtonElement) {
  const form = container.querySelector("form") as HTMLFormElement;
  const event = new Event("submit", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "submitter", { value: button });
  form.dispatchEvent(event);
  return event;
}

function findButton(label: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll("button")).find((node) =>
    node.textContent?.trim().includes(label),
  );
  if (!found) throw new Error(`missing button ${label}`);
  return found as HTMLButtonElement;
}

describe("MaterialDecisionForm validation and dialogs (rows 104-110)", () => {
  it("renders the decision panel fields, presets, helpers and optional approval note", async () => {
    await render();
    expect(container.textContent).toContain("Approval note");
    expect(container.textContent).toContain("(optional)");
    expect(container.textContent).toContain("Reason for rejection");
    expect(container.querySelectorAll(".chip")).toHaveLength(5);
    expect(
      (container.querySelector("#movement-reject-reason") as HTMLTextAreaElement)
        .placeholder,
    ).toBe("Explain why this movement is rejected.");
    expect(container.textContent).toContain("Required to reject or withdraw");
    expect(findButton("Approve movement")).toBeTruthy();
    expect(findButton("Reject movement")).toBeTruthy();
  });

  it("shows inline reject error, marks invalid and focuses reason without clearing input", async () => {
    await render();
    const reject = findButton("Reject movement");
    let event!: Event;
    await act(async () => {
      event = submitWith(reject);
    });
    expect(event.defaultPrevented).toBe(true);
    const error = container.querySelector("#movement-reject-reason-error");
    expect(error?.getAttribute("role")).toBe("alert");
    expect(error?.textContent).toContain("at least 10 characters");
    const textarea = container.querySelector(
      "#movement-reject-reason",
    ) as HTMLTextAreaElement;
    expect(textarea.getAttribute("aria-invalid")).toBe("true");
    expect(textarea.getAttribute("aria-describedby")).toBe(
      "movement-reject-reason-error",
    );
    expect(document.activeElement).toBe(textarea);
    expect(container.querySelector(".field.invalid")).not.toBeNull();
  });

  it("presets set the reason, update aria-pressed/helper text and do not auto-submit", async () => {
    await render();
    const preset = findButton("Wrong quantity counted");
    await act(async () => {
      preset.click();
    });
    const textarea = container.querySelector(
      "#movement-reject-reason",
    ) as HTMLTextAreaElement;
    expect(textarea.value).toBe("Wrong quantity counted");
    expect(preset.getAttribute("aria-pressed")).toBe("true");
    expect(container.textContent).toContain(`${"Wrong quantity counted".length}/500`);
    expect(container.querySelector("dialog[open]")).toBeNull();
  });

  it("reject opens confirmation dialog; cancel keeps typed reason; confirm submits reject", async () => {
    await render();
    await act(async () => {
      setTextarea("movement-reject-reason", "Wrong quantity counted — slip shows 1 pc");
    });
    const reject = findButton("Reject movement");
    let event: Event;
    await act(async () => {
      event = submitWith(reject);
    });
    expect(event!.defaultPrevented).toBe(true);
    const dialog = container.querySelector(
      "dialog[aria-labelledby='reject-confirm-title']",
    ) as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain("Reject this material movement?");
    expect(dialog.textContent).toContain("does not change stock");
    expect(dialog.textContent).toContain("X-Ray Tube Fuse 5A (MAT-XR-001)");
    expect(dialog.textContent).toContain("Used 2 pcs · TKT-2027-0042");
    expect(dialog.textContent).toContain(
      "Wrong quantity counted — slip shows 1 pc",
    );

    const cancel = Array.from(dialog.querySelectorAll("button")).find(
      (node) => node.textContent?.trim() === "Cancel",
    ) as HTMLButtonElement;
    await act(async () => {
      cancel.click();
    });
    expect(dialog.open).toBe(false);
    expect(
      (container.querySelector("#movement-reject-reason") as HTMLTextAreaElement)
        .value,
    ).toBe("Wrong quantity counted — slip shows 1 pc");

    await act(async () => {
      submitWith(reject);
    });
    const confirm = Array.from(dialog.querySelectorAll("button")).find(
      (node) => node.textContent?.includes("Confirm reject"),
    ) as HTMLButtonElement;
    expect(confirm.className).toContain("btn-danger-solid");
    expect(confirm.name).toBe("decision");
    expect(confirm.value).toBe("reject");
  });

  it("shows server reject error inline and keeps values (row 106/108)", async () => {
    await render({
      serverRejectError:
        "Reason for rejecting must be at least 10 characters.",
    });
    const error = container.querySelector("#movement-reject-reason-error");
    expect(error?.textContent).toContain("at least 10 characters");
    expect(document.activeElement?.id).toBe("movement-reject-reason");
  });
});

describe("MaterialDecisionForm override guard and audit copy (rows 119-122)", () => {
  const stockContext = {
    materialLabel: "Cooling Fan Assembly (MAT-XR-014)",
    locationCode: "CENTRAL-STORE",
    onHand: 8,
    signedQuantity: -9,
    projected: -1,
    unit: "pcs",
  };

  it("hides override section unless projected negative, authorised and not submitter", async () => {
    await render({
      projectedNegative: true,
      canOverride: false,
      stockContext,
    });
    expect(container.textContent).not.toContain("Override negative stock");
    await act(async () => root.unmount());
    container.innerHTML = "";
    root = createRoot(container);
    await render({
      projectedNegative: true,
      canOverride: true,
      isSubmitter: true,
      stockContext,
    });
    expect(container.textContent).not.toContain("Override negative stock");
  });

  it("reveals reason only when opted in, validates 10-500 and keeps typed values", async () => {
    await render({
      projectedNegative: true,
      canOverride: true,
      stockContext,
      expectedProjected: -1,
    });
    expect(container.textContent).toContain("Override negative stock");
    const checkbox = container.querySelector(
      "#movement-allow-negative",
    ) as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    expect(container.querySelector("#movement-override-reason")).toBeNull();
    await act(async () => {
      checkbox.click();
    });
    expect(checkbox.checked).toBe(true);
    const reason = container.querySelector(
      "#movement-override-reason",
    ) as HTMLTextAreaElement;
    expect(reason).not.toBeNull();
    expect(container.textContent).toContain("Confirmation summary");
    expect(container.textContent).toContain(
      "Cooling Fan Assembly (MAT-XR-014) at CENTRAL-STORE: on hand 8 pcs, movement -9 pcs, projected after approval -1 pcs.",
    );
    expect(container.textContent).toContain(
      "Recorded in the movement audit trail and history",
    );

    await act(async () => {
      setTextarea("movement-override-reason", "short");
    });
    const approve = findButton("Approve movement");
    let event!: Event;
    await act(async () => {
      event = submitWith(approve);
    });
    expect(event.defaultPrevented).toBe(true);
    expect(
      container.querySelector("#movement-override-reason-error")?.textContent,
    ).toContain("at least 10 characters");
    expect(
      (container.querySelector("#movement-override-reason") as HTMLTextAreaElement)
        .value,
    ).toBe("short");
  });

  it("opens override confirmation dialog, cancel preserves values and confirm submits", async () => {
    await render({
      projectedNegative: true,
      canOverride: true,
      stockContext,
      expectedProjected: -1,
    });
    const checkbox = container.querySelector(
      "#movement-allow-negative",
    ) as HTMLInputElement;
    await act(async () => {
      checkbox.click();
    });
    await act(async () => {
      setTextarea(
        "movement-override-reason",
        "Emergency replacement approved by service manager",
      );
    });
    const approve = findButton("Approve movement");
    await act(async () => {
      submitWith(approve);
    });
    const dialog = container.querySelector(
      "dialog[aria-labelledby='override-confirm-title']",
    ) as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain("Confirm negative-stock override");
    expect(dialog.textContent).toContain(
      "Emergency replacement approved by service manager",
    );
    expect(dialog.textContent).toContain("audited negative-stock exception");
    const cancel = Array.from(dialog.querySelectorAll("button")).find(
      (node) => node.textContent?.trim() === "Cancel",
    ) as HTMLButtonElement;
    await act(async () => {
      cancel.click();
    });
    expect(dialog.open).toBe(false);
    expect(
      (container.querySelector("#movement-override-reason") as HTMLTextAreaElement)
        .value,
    ).toBe("Emergency replacement approved by service manager");
    expect(checkbox.checked).toBe(true);

    await act(async () => {
      submitWith(approve);
    });
    const confirm = Array.from(dialog.querySelectorAll("button")).find((node) =>
      node.textContent?.includes("Confirm override approval"),
    ) as HTMLButtonElement;
    expect(confirm.className).toContain("btn-danger-solid");
    expect(confirm.name).toBe("decision");
    expect(confirm.value).toBe("approve");
  });
});

// @vitest-environment jsdom
/**
 * G09 DecisionForm (MDA-075/077/090/096/100): note preserved on errors,
 * inline validation, confirmation for final decisions, readiness blockers,
 * duplicate acknowledgement and Link / Reject-as-duplicate actions.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const actionMock = vi.hoisted(() => ({
  decideAction: vi.fn(),
}));

vi.mock("@/app/(app)/queue/[id]/actions", () => actionMock);

import { INITIAL_DECISION_STATE } from "@/lib/queue";
import { DecisionForm } from "./DecisionForm";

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
  actionMock.decideAction.mockReset();
  actionMock.decideAction.mockResolvedValue(INITIAL_DECISION_STATE);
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

async function render(props: Partial<Parameters<typeof DecisionForm>[0]> = {}) {
  await act(async () => {
    root.render(
      createElement(DecisionForm, {
        requestId: "req-1",
        returnTo: "/queue?status=pending",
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
  const found = container.querySelector("#comment") as HTMLTextAreaElement | null;
  if (!found) throw new Error("missing comment textarea");
  return found;
}

async function typeNote(value: string) {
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
  await flush();
}

describe("G09 DecisionForm safety", () => {
  it("keeps the reviewer note and reuses the idempotency key after an error", async () => {
    actionMock.decideAction.mockResolvedValue({
      error: "Network down. Try again.",
      fieldErrors: {},
      code: "UNKNOWN",
    });
    await render();
    await typeNote("Fix the PIN and retry.");
    await click("Return for correction");
    expect(container.textContent).toContain("Return for correction?");
    await click("Confirm return");

    expect(actionMock.decideAction).toHaveBeenCalledTimes(1);
    const firstForm = actionMock.decideAction.mock.calls[0][1] as FormData;
    expect(firstForm.get("decision")).toBe("return");
    expect(firstForm.get("comment")).toBe("Fix the PIN and retry.");
    expect(firstForm.get("returnTo")).toBe("/queue?status=pending");
    const firstKey = String(firstForm.get("idempotencyKey"));
    expect(firstKey.length).toBeGreaterThan(8);
    expect(textarea().value).toBe("Fix the PIN and retry.");
    expect(container.textContent).toContain("Network down. Try again.");
    const errorBanner = container.querySelector(
      ".decision-form .banner-error",
    );
    expect(errorBanner?.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(errorBanner);

    await click("Reject");
    await click("Confirm rejection");
    expect(actionMock.decideAction).toHaveBeenCalledTimes(2);
    const secondForm = actionMock.decideAction.mock.calls[1][1] as FormData;
    expect(secondForm.get("decision")).toBe("reject");
    expect(secondForm.get("idempotencyKey")).toBe(firstKey);
    expect(textarea().value).toBe("Fix the PIN and retry.");
  });

  it("validates a missing note inline before opening the confirmation", async () => {
    await render();
    await click("Reject");
    expect(actionMock.decideAction).not.toHaveBeenCalled();
    expect(container.textContent).toContain(
      "Add a note explaining why the request is rejected.",
    );

    await typeNote("Not a real centre.");
    await click("Reject");
    expect(container.textContent).toContain("Reject this request?");
    await click("Confirm rejection");
    expect(actionMock.decideAction).toHaveBeenCalledTimes(1);
    const formData = actionMock.decideAction.mock.calls[0][1] as FormData;
    expect(formData.get("decision")).toBe("reject");
    expect(formData.get("comment")).toBe("Not a real centre.");
  });

  it("disables Approve when readiness blockers are present", async () => {
    await render({
      approveBlocked: true,
      blockers: ["CENTRE_CODE_EXISTS", "STALE_CHANGE_REQUEST"],
    });
    expect(button("Approve").disabled).toBe(true);
    expect(container.textContent).toContain("CENTRE_CODE_EXISTS");
    expect(button("Return for correction").disabled).toBe(false);
  });

  it("requires duplicate acknowledgement and supports Link / Reject as duplicate", async () => {
    await render({
      duplicateCandidates: [
        {
          centre_id: "centre-existing",
          centre_name: "Existing Diagnostics",
          centre_code: "EX-001",
          score: 0.92,
          reasons: ["same phone"],
        },
      ],
    });
    expect(button("Approve").disabled).toBe(true);
    expect(container.textContent).toContain("Possible duplicate centre");
    expect(container.textContent).toContain("Existing Diagnostics");

    // Link to the existing centre (no note required).
    await click("Link to this centre");
    expect(container.textContent).toContain("Link to this existing centre?");
    await click("Confirm link");
    expect(actionMock.decideAction).toHaveBeenCalledTimes(1);
    const linkForm = actionMock.decideAction.mock.calls[0][1] as FormData;
    expect(linkForm.get("decision")).toBe("link_duplicate");
    expect(linkForm.get("duplicateCentreId")).toBe("centre-existing");
    expect(linkForm.get("duplicateAcknowledged")).toBe("false");

    // Reject as duplicate requires a note.
    await click("Reject as duplicate");
    expect(actionMock.decideAction).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain(
      "Add a note explaining which existing centre this duplicates.",
    );
    await typeNote("Same centre as EX-001.");
    await click("Reject as duplicate");
    await click("Confirm duplicate rejection");
    expect(actionMock.decideAction).toHaveBeenCalledTimes(2);
    const rejectForm = actionMock.decideAction.mock.calls[1][1] as FormData;
    expect(rejectForm.get("decision")).toBe("reject_duplicate");
    expect(rejectForm.get("duplicateCentreId")).toBe("centre-existing");
    expect(rejectForm.get("comment")).toBe("Same centre as EX-001.");

    // Acknowledging enables plain Approve with the acknowledgement flag.
    const checkbox = container.querySelector(
      'input[type="checkbox"]',
    ) as HTMLInputElement;
    await act(async () => {
      checkbox.click();
    });
    expect(button("Approve").disabled).toBe(false);
    await click("Approve");
    expect(container.textContent).toContain("Approve this request?");
    await click("Confirm approval");
    expect(actionMock.decideAction).toHaveBeenCalledTimes(3);
    const approveForm = actionMock.decideAction.mock.calls[2][1] as FormData;
    expect(approveForm.get("decision")).toBe("approve");
    expect(approveForm.get("duplicateAcknowledged")).toBe("true");
  });
});

describe("G09 DecisionForm recovery, request reference and constraints (RM-004/RM-005/RM-020)", () => {
  it("shows request ID, mapped field errors and keeps the reviewer note", async () => {
    actionMock.decideAction.mockResolvedValue({
      error:
        "Mandatory fields are still missing: address.pin. The decision was not saved; the request is still pending.",
      fieldErrors: { pin: "This field is required." },
      code: "MANDATORY_FIELDS_MISSING",
      requestId: "req-ref-123",
      allowedActions: [],
    });
    await render();
    await typeNote("Checked the submission.");
    await click("Reject");
    await click("Confirm rejection");
    expect(container.textContent).toContain("req-ref-123");
    expect(container.textContent).toContain("pin");
    expect(container.textContent).toContain("This field is required.");
    expect(textarea().value).toBe("Checked the submission.");
    expect(textarea().getAttribute("maxlength")).toBe("2000");
    expect(textarea().getAttribute("aria-required")).toBe("true");
    expect(container.textContent).toContain("(23/2000)");
  });

  it("offers centre recovery for stale change requests", async () => {
    actionMock.decideAction.mockResolvedValue({
      error:
        "This centre has changed since the request was created. The decision was not saved; the request is still pending.",
      fieldErrors: {},
      code: "STALE_CHANGE_REQUEST",
      requestId: "req-stale-1",
      allowedActions: ["view_centre", "create_update_request"],
    });
    await render({ centreId: "centre-1" });
    await typeNote("Approved from old snapshot.");
    await click("Approve");
    await click("Confirm approval");
    expect(container.textContent).toContain("Open current centre record");
    const link = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.getAttribute("href") === "/centres/centre-1",
    );
    expect(link).toBeTruthy();
    expect(container.textContent).toContain("req-stale-1");
  });
});

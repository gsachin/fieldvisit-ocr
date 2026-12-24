// @vitest-environment jsdom
/**
 * Batch 43 / RM-011 (MP-07): ticket decision form hint names both return and
 * reject as requiring a manager note.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/(app)/tickets/[id]/actions", () => ({
  decideTicketAction: vi.fn(),
}));

import { TicketDecisionForm } from "./TicketDecisionForm";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

describe("TicketDecisionForm", () => {
  it("renders approve, return and reject buttons with a note hint covering return and reject", async () => {
    await act(async () => {
      root.render(createElement(TicketDecisionForm, { ticketId: "ticket-1" }));
    });

    const labels = Array.from(container.querySelectorAll("button")).map(
      (button) => button.textContent?.trim(),
    );
    expect(labels).toEqual(["Approve visit", "Return for correction", "Reject"]);

    const hint = container.querySelector(".field-hint")?.textContent ?? "";
    expect(hint).toContain("returning or rejecting");
    expect(container.querySelector('input[name="ticketId"]')).toHaveProperty(
      "value",
      "ticket-1",
    );
  });
});

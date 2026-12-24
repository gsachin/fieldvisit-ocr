// @vitest-environment jsdom
/**
 * MDA-185 / MDA-154: this-session receipt line counter.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { RECEIPT_SESSION_STORAGE_KEY } from "@/lib/receipt-session";
import { ReceiptSessionCount } from "./ReceiptSessionCount";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.sessionStorage.clear();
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

async function render(saved?: {
  id: string;
  supplier: string;
  reference: string;
  lineNo: string;
  day: string;
}) {
  await act(async () => {
    root.render(createElement(ReceiptSessionCount, { saved }));
  });
}

describe("ReceiptSessionCount", () => {
  it("renders nothing when the session has no recorded lines", async () => {
    await render();
    expect(container.textContent).toBe("");
  });

  it("counts a verified saved receipt once and persists it across visits", async () => {
    const saved = {
      id: "txn-1",
      supplier: "MedSupply",
      reference: "GRN-1",
      lineNo: "1",
      day: "2026-12-01",
    };
    await render(saved);
    expect(container.textContent).toContain(
      "This session: 1 receipt line recorded · MedSupply / GRN-1 · 2026-12-01: 1",
    );
    const stored = JSON.parse(
      window.sessionStorage.getItem(RECEIPT_SESSION_STORAGE_KEY) ?? "[]",
    );
    expect(stored).toEqual([saved]);

    // Re-rendering the same verified saved_id (reload) must not double-count.
    await render(saved);
    expect(container.textContent).toContain("This session: 1 receipt line");

    // A later picker visit with no saved receipt keeps the session count.
    await render();
    expect(container.textContent).toContain("This session: 1 receipt line");
  });

  it("groups multiple lines for the same supplier/GRN/day", async () => {
    await render({
      id: "txn-1",
      supplier: "MedSupply",
      reference: "GRN-1",
      lineNo: "1",
      day: "2026-12-01",
    });
    await render({
      id: "txn-2",
      supplier: "MedSupply",
      reference: "GRN-1",
      lineNo: "2",
      day: "2026-12-01",
    });
    expect(container.textContent).toContain(
      "This session: 2 receipt lines recorded · MedSupply / GRN-1 · 2026-12-01: 2",
    );
  });
});

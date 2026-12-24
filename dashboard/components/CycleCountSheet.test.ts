// @vitest-environment jsdom
/**
 * MDA-211 / MDA-220 / MDA-234: cycle-count autosave queue and failure states.
 * The server actions are mocked so tests control the order/timing of PATCHes
 * (a slow save on one line must not drop edits on another line).
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const actionMocks = vi.hoisted(() => ({
  adminCloseCountAction: vi.fn(),
  cancelCountAction: vi.fn(),
  previewRefreshCountAction: vi.fn(),
  refreshCountAction: vi.fn(),
  saveCountLineAction: vi.fn(),
  startCountAction: vi.fn(),
  submitCountAction: vi.fn(),
}));

vi.mock("@/app/(app)/inventory/cycle-counts/actions", () => actionMocks);

import type { StockCountLine, StockCountSession } from "@/domain/types";
import type { CycleCountActionResult } from "@/lib/cycle-counts";
import { CycleCountSheet } from "./CycleCountSheet";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
  true;

if (typeof HTMLDialogElement !== "undefined") {
  HTMLDialogElement.prototype.showModal = function showModal(
    this: HTMLDialogElement,
  ) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open");
  };
}

function makeLine(
  id: string,
  code: string,
  countedQuantity: number | null = null,
  overrides: Partial<StockCountLine> = {},
): StockCountLine {
  return {
    id,
    session_id: "count-1",
    line_no: 1,
    material_id: `mat-${id}`,
    material_code: code,
    material_name: code,
    material_barcode: null,
    material_part_number: null,
    condition: "new",
    unit: "pcs",
    expected_quantity: 10,
    counted_quantity: countedQuantity,
    variance_quantity:
      countedQuantity === null ? null : countedQuantity - 10,
    counted: countedQuantity !== null,
    status: countedQuantity === null ? "not_counted" : "counted",
    last_counted_by_name: null,
    last_counted_at: null,
    adjustment_transaction_id: null,
    adjustment_status: null,
    ...overrides,
  } as unknown as StockCountLine;
}

function withCounted(
  session: StockCountSession,
  updates: Record<string, number | null>,
): StockCountSession {
  const lines = session.lines.map((line) => {
    if (!(line.id in updates)) return line;
    const quantity = updates[line.id];
    return {
      ...line,
      counted_quantity: quantity,
      variance_quantity: quantity === null ? null : quantity - 10,
      counted: quantity !== null,
      status: quantity === null ? "not_counted" : "counted",
    };
  });
  return {
    ...session,
    lines,
    counted_line_count: lines.filter((line) => line.counted).length,
  } as StockCountSession;
}

function makeSession(
  lines: StockCountLine[],
  overrides: Partial<StockCountSession> = {},
): StockCountSession {
  return {
    id: "count-1",
    code: "CNT-001",
    status: "in_progress",
    location_id: "loc-1",
    location_code: "LOC-1",
    location_name: "Central store",
    scope: { type: "all", category: null, material_ids: [] },
    blind_count: false,
    note: null,
    snapshot_at: null,
    line_count: lines.length,
    counted_line_count: lines.filter((line) => line.counted).length,
    match_count: 0,
    variance_count: 0,
    adjustment_count: 0,
    pending_adjustment_count: 0,
    approved_adjustment_count: 0,
    rejected_adjustment_count: 0,
    submitted_at: null,
    submitted_by_name: null,
    closed_at: null,
    closed_by_name: null,
    cancel_reason: null,
    lines,
    ...overrides,
  } as unknown as StockCountSession;
}

function ok(session: StockCountSession): CycleCountActionResult {
  return { session, error: null, code: null, stale: false, details: [] };
}

function fail(message: string): CycleCountActionResult {
  return {
    session: null,
    error: message,
    code: "UNKNOWN",
    stale: false,
    details: [],
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  actionMocks.adminCloseCountAction.mockReset();
  actionMocks.cancelCountAction.mockReset();
  actionMocks.previewRefreshCountAction.mockReset();
  actionMocks.refreshCountAction.mockReset();
  actionMocks.saveCountLineAction.mockReset();
  actionMocks.startCountAction.mockReset();
  actionMocks.submitCountAction.mockReset();
});

afterEach(async () => {
  await act(async () => {
    root.unmount();
  });
  container.remove();
});

async function render(
  session: StockCountSession,
  props: { canAdminClose?: boolean } = {},
) {
  await act(async () => {
    root.render(createElement(CycleCountSheet, { initial: session, ...props }));
  });
}

async function typeTextarea(element: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLTextAreaElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function input(lineId: string): HTMLInputElement {
  const element = container.querySelector(
    `#count-qty-${lineId}`,
  ) as HTMLInputElement | null;
  if (!element) throw new Error(`missing count input for ${lineId}`);
  return element;
}

async function type(element: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value",
  )?.set;
  await act(async () => {
    setter?.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function blur(element: HTMLInputElement) {
  await act(async () => {
    element.focus();
    element.blur();
  });
}

async function pressEnter(element: HTMLInputElement) {
  await act(async () => {
    element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
  });
}

function buttonByText(label: string): HTMLButtonElement {
  const found = Array.from(container.querySelectorAll("button")).find(
    (button) => button.textContent?.trim() === label,
  );
  if (!found) throw new Error(`missing button ${label}`);
  return found as HTMLButtonElement;
}

function submitToolbarButton(): HTMLButtonElement {
  return buttonByText("Submit count");
}

function scanInput(): HTMLInputElement {
  const element = container.querySelector(
    "#count-scan-input",
  ) as HTMLInputElement | null;
  if (!element) throw new Error("missing scan input");
  return element;
}

async function submitScanForm() {
  const form = container.querySelector("form.count-scan");
  if (!form) throw new Error("missing scan form");
  await act(async () => {
    form.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });
}

function dialogByLabelledBy(id: string): HTMLDialogElement {
  const dialog = container.querySelector(
    `dialog[aria-labelledby="${id}"]`,
  ) as HTMLDialogElement | null;
  if (!dialog) throw new Error(`missing dialog ${id}`);
  return dialog;
}

function buttonIn(element: ParentNode, label: string): HTMLButtonElement {
  const found = Array.from(element.querySelectorAll("button")).find(
    (button) => button.textContent?.trim() === label,
  );
  if (!found) throw new Error(`missing button ${label}`);
  return found as HTMLButtonElement;
}

const stalePreview = {
  snapshot_at: "2026-12-01T10:00:00Z",
  stale_lines: [
    {
      line_id: "a",
      material_id: "mat-a",
      material_code: "FIL-A",
      material_name: "FIL-A",
      condition: "new",
      unit: "pcs",
      snapshot_expected: 5,
      current_expected: 7,
      counted: true,
      counted_quantity: 4,
    },
  ],
  movements: [
    {
      id: "txn-1",
      material_id: "mat-a",
      material_code: "FIL-A",
      material_name: "FIL-A",
      transaction_type: "received",
      condition: "new",
      quantity: 2,
      approved_at: "2026-12-01T10:05:00Z",
      created_at: "2026-12-01T10:05:00Z",
    },
  ],
  cleared_counted_line_count: 1,
  cleared_counted_line_ids: ["a"],
};

describe("CycleCountSheet autosave queue", () => {
  it("persists a queued edit on line B while line A's save is in flight", async () => {
    const initial = makeSession([makeLine("a", "FIL-A"), makeLine("b", "FIL-B")]);
    const saveA = deferred<CycleCountActionResult>();
    const saveB = deferred<CycleCountActionResult>();
    actionMocks.saveCountLineAction
      .mockImplementationOnce(() => saveA.promise)
      .mockImplementationOnce(() => saveB.promise);

    await render(initial);
    await type(input("a"), "5");
    await blur(input("a"));
    expect(actionMocks.saveCountLineAction).toHaveBeenCalledTimes(1);
    expect(actionMocks.saveCountLineAction).toHaveBeenLastCalledWith(
      "count-1",
      "a",
      5,
    );
    expect(input("a").disabled).toBe(true);
    // Other lines are no longer locked out while line A saves.
    expect(input("b").disabled).toBe(false);

    await type(input("b"), "7");
    await blur(input("b"));
    // B is accepted into the queue (not dropped) and waits behind A.
    expect(actionMocks.saveCountLineAction).toHaveBeenCalledTimes(1);
    expect(input("b").value).toBe("7");
    expect(container.textContent).toContain("Unsaved — saving next…");
    expect(submitToolbarButton().disabled).toBe(true);

    const afterA = withCounted(initial, { a: 5 });
    await act(async () => {
      saveA.resolve(ok(afterA));
    });
    expect(actionMocks.saveCountLineAction).toHaveBeenCalledTimes(2);
    expect(actionMocks.saveCountLineAction).toHaveBeenLastCalledWith(
      "count-1",
      "b",
      7,
    );
    // A's value stayed; B's typed value survived A's response.
    expect(input("a").value).toBe("5");
    expect(input("b").value).toBe("7");
    expect(input("a").disabled).toBe(false);

    const afterB = withCounted(afterA, { b: 7 });
    await act(async () => {
      saveB.resolve(ok(afterB));
    });
    expect(input("a").value).toBe("5");
    expect(input("b").value).toBe("7");
    expect(actionMocks.saveCountLineAction).toHaveBeenCalledTimes(2);
    expect(container.textContent).not.toContain("Not saved");
    expect(submitToolbarButton().disabled).toBe(false);
  });

  it("shows Not saved — retry on failure, keeps the typed value and blocks submit until retry succeeds", async () => {
    const initial = makeSession([makeLine("a", "FIL-A")]);
    const first = deferred<CycleCountActionResult>();
    const retry = deferred<CycleCountActionResult>();
    actionMocks.saveCountLineAction
      .mockImplementationOnce(() => first.promise)
      .mockImplementationOnce(() => retry.promise);

    await render(initial);
    await type(input("a"), "4");
    await blur(input("a"));
    await act(async () => {
      first.resolve(fail("Network unavailable."));
    });
    expect(container.textContent).toContain("Not saved — retry");
    expect(input("a").value).toBe("4");
    expect(input("a").getAttribute("aria-invalid")).toBe("true");
    expect(submitToolbarButton().disabled).toBe(true);
    expect(container.textContent).not.toContain("All changes saved");

    await act(async () => {
      buttonByText("Retry").click();
    });
    expect(actionMocks.saveCountLineAction).toHaveBeenCalledTimes(2);
    expect(actionMocks.saveCountLineAction).toHaveBeenLastCalledWith(
      "count-1",
      "a",
      4,
    );

    const saved = withCounted(initial, { a: 4 });
    await act(async () => {
      retry.resolve(ok(saved));
    });
    expect(container.textContent).not.toContain("Not saved");
    expect(input("a").value).toBe("4");
    expect(input("a").getAttribute("aria-invalid")).toBe("false");
    expect(container.textContent).toMatch(/Saved /);
    expect(submitToolbarButton().disabled).toBe(false);
  });

  it("keeps an invalid typed value local, shows a line error and never PATCHes it", async () => {
    const initial = makeSession([makeLine("a", "FIL-A")]);
    const pending = deferred<CycleCountActionResult>();
    actionMocks.saveCountLineAction.mockImplementationOnce(
      () => pending.promise,
    );

    await render(initial);
    await type(input("a"), "abc");
    await blur(input("a"));
    expect(actionMocks.saveCountLineAction).not.toHaveBeenCalled();
    expect(input("a").value).toBe("abc");
    expect(container.textContent).toContain("Not saved — check quantity");
    expect(container.textContent).toContain(
      "Enter a valid counted quantity using digits",
    );
    expect(submitToolbarButton().disabled).toBe(true);

    // MDA-227/MDA-244: strict decimal validation blocks exponent/hex-style
    // and >3-decimal input locally without calling the API.
    await type(input("a"), "1.23456");
    await blur(input("a"));
    expect(actionMocks.saveCountLineAction).not.toHaveBeenCalled();
    expect(container.textContent).toContain("at most 3 decimal places");
    await type(input("a"), "1e3");
    await blur(input("a"));
    expect(actionMocks.saveCountLineAction).not.toHaveBeenCalled();
    expect(input("a").value).toBe("1e3");

    // Editing clears the line error and autosaves the corrected value.
    await type(input("a"), "3");
    expect(container.textContent).toContain(
      "Unsaved — leave the field or press Enter to save",
    );
    await blur(input("a"));
    expect(actionMocks.saveCountLineAction).toHaveBeenCalledTimes(1);
    expect(actionMocks.saveCountLineAction).toHaveBeenCalledWith(
      "count-1",
      "a",
      3,
    );
    await act(async () => {
      pending.resolve(ok(withCounted(initial, { a: 3 })));
    });
    expect(container.textContent).not.toContain("Not saved");
    expect(input("a").value).toBe("3");
  });

  it("saves once when Enter is followed by blur (withdrawn duplicate-PATCH guard)", async () => {
    const initial = makeSession([makeLine("a", "FIL-A")]);
    const pending = deferred<CycleCountActionResult>();
    actionMocks.saveCountLineAction.mockImplementationOnce(
      () => pending.promise,
    );

    await render(initial);
    await type(input("a"), "2");
    await pressEnter(input("a"));
    expect(actionMocks.saveCountLineAction).toHaveBeenCalledTimes(1);
    expect(actionMocks.saveCountLineAction).toHaveBeenCalledWith(
      "count-1",
      "a",
      2,
    );
    await act(async () => {
      pending.resolve(ok(withCounted(initial, { a: 2 })));
    });
    expect(input("a").value).toBe("2");
    // The post-save blur sees the canonical value already stored and does not
    // issue a second PATCH.
    await blur(input("a"));
    expect(actionMocks.saveCountLineAction).toHaveBeenCalledTimes(1);
  });
});

describe("CycleCountSheet G06 scanner and recovery UX", () => {
  it("autofocuses the scan bar and runs scan -> qty -> Enter -> next scan without errors", async () => {
    const initial = makeSession([
      makeLine("a", "FIL-A", null, { material_barcode: "BC-A" }),
      makeLine("b", "FIL-B", null, { material_barcode: "BC-B" }),
    ]);
    const saveA = deferred<CycleCountActionResult>();
    const saveB = deferred<CycleCountActionResult>();
    actionMocks.saveCountLineAction
      .mockImplementationOnce(() => saveA.promise)
      .mockImplementationOnce(() => saveB.promise);

    await render(initial);
    // MDA-210: in-progress sheet autofocuses the scan bar.
    expect(document.activeElement).toBe(scanInput());
    expect(container.querySelector(".count-sheet-toolbar")).not.toBeNull();

    await type(scanInput(), "BC-A");
    await submitScanForm();
    expect(document.activeElement).toBe(input("a"));

    await type(input("a"), "4");
    await pressEnter(input("a"));
    expect(actionMocks.saveCountLineAction).toHaveBeenCalledWith(
      "count-1",
      "a",
      4,
    );
    await act(async () => {
      saveA.resolve(ok(withCounted(initial, { a: 4 })));
    });
    // Enter saves and returns focus to the scan bar for the next wedge scan.
    expect(document.activeElement).toBe(scanInput());

    await type(scanInput(), "BC-B");
    await submitScanForm();
    expect(document.activeElement).toBe(input("b"));
    await type(input("b"), "3");
    await pressEnter(input("b"));
    await act(async () => {
      saveB.resolve(ok(withCounted(withCounted(initial, { a: 4 }), { b: 3 })));
    });
    expect(input("a").value).toBe("4");
    expect(input("b").value).toBe("3");
    expect(container.textContent).not.toContain(
      "Enter a counted quantity of 0 or more",
    );
  });

  it("shows a multi-match disambiguation notice instead of jumping to the first line", async () => {
    const initial = makeSession([
      makeLine("a", "FIL-A", null, { material_barcode: "BC-A" }),
      makeLine("b", "FIL-B", null, { material_barcode: "BC-B" }),
    ]);
    await render(initial);
    await type(scanInput(), "FIL");
    await submitScanForm();
    expect(document.activeElement).toBe(scanInput());
    expect(scanInput().value).toBe("FIL");
    expect(container.textContent).toContain("2 count lines match “FIL”");
    expect(container.querySelectorAll(".count-line-card").length).toBe(2);

    // A unique exact barcode clears the filter and opens that line.
    await type(scanInput(), "BC-B");
    await submitScanForm();
    expect(scanInput().value).toBe("");
    expect(document.activeElement).toBe(input("b"));
  });

  it("redirects a wedge scan burst typed into a quantity field to the scan bar", async () => {
    const initial = makeSession([
      makeLine("a", "123456", null, { material_barcode: "123456" }),
    ]);
    await render(initial);
    await act(async () => {
      input("a").focus();
    });
    expect(document.activeElement).toBe(input("a"));
    await act(async () => {
      for (const key of "123456") {
        (document.activeElement as HTMLElement).dispatchEvent(
          new KeyboardEvent("keydown", {
            key,
            bubbles: true,
            cancelable: true,
          }),
        );
      }
    });
    expect(input("a").value).toBe("");
    expect(scanInput().value).toBe("123456");
    expect(document.activeElement).toBe(scanInput());
    expect(container.textContent).toContain(
      "Scan captured in the quantity field",
    );
    // No silent save of the barcode as a quantity.
    await act(async () => {
      input("a").blur();
    });
    expect(actionMocks.saveCountLineAction).not.toHaveBeenCalled();

    await submitScanForm();
    expect(document.activeElement).toBe(input("a"));
  });

  it("renders prominent condition badges, line action help and counted-value pills", async () => {
    const initial = makeSession([
      makeLine("new1", "FIL-N", 0, {
        condition: "new",
        status: "counted",
      }),
      makeLine("used1", "FIL-U", 7, {
        condition: "used",
        expected_quantity: 5,
        variance_quantity: 2,
        status: "variance",
      }),
      makeLine("nc", "FIL-X", null, { condition: "used" }),
    ]);
    await render(initial);
    const cards = Array.from(
      container.querySelectorAll(".count-line-card"),
    ) as HTMLElement[];
    expect(
      cards[0].querySelector("h3 .count-condition-badge")?.textContent,
    ).toBe("New");
    expect(
      cards[1].querySelector("h3 .count-condition-badge")?.textContent,
    ).toBe("Used / collected");
    // Condition is no longer repeated as muted meta text.
    expect(cards[0].querySelector(".count-line-meta")?.textContent).not.toContain(
      "New",
    );
    expect(
      cards[0].querySelector(".count-line-head .pill")?.textContent,
    ).toContain("Counted · 0");
    expect(
      cards[1].querySelector(".count-line-head .pill")?.textContent,
    ).toContain("Variance · 7");
    expect(
      cards[2].querySelector(".count-line-head .pill")?.textContent,
    ).toContain("Not counted");

    const help = cards[0].querySelector(".count-line-help") as HTMLElement;
    expect(help.id).toBe("count-line-help-new1");
    expect(help.textContent).toContain("Found 0 = checked, found none");
    expect(help.textContent).toContain("Skip line = excluded from submit");
    const zeroButton = buttonIn(cards[0], "Found 0");
    const skipButton = buttonIn(cards[0], "Skip line");
    expect(zeroButton.getAttribute("aria-describedby")).toBe(help.id);
    expect(skipButton.getAttribute("aria-describedby")).toBe(help.id);
    expect(zeroButton.getAttribute("title")).toContain("records 0");
  });

  it("shows the snapshot time, previews cleared counted lines and marks them Recount needed", async () => {
    const initial = makeSession(
      [makeLine("a", "FIL-A", 4, { expected_quantity: 5 })],
      { snapshot_at: "2026-12-01T10:00:00Z" },
    );
    actionMocks.previewRefreshCountAction.mockResolvedValueOnce({
      preview: stalePreview,
      error: null,
      code: null,
      details: [],
    });
    const refreshed = {
      ...withCounted(initial, { a: null }),
      snapshot_at: "2026-12-02T09:00:00Z",
      cleared_line_ids: ["a"],
      cleared_counted_line_count: 1,
    };
    const refreshResult = deferred<CycleCountActionResult>();
    actionMocks.refreshCountAction.mockImplementationOnce(
      () => refreshResult.promise,
    );

    await render(initial);
    expect(container.textContent).toContain("Snapshot captured");
    await act(async () => {
      buttonByText("Refresh snapshot").click();
    });
    expect(actionMocks.previewRefreshCountAction).toHaveBeenCalledWith(
      "count-1",
    );
    const dialog = dialogByLabelledBy("count-refresh-title");
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.textContent).toContain("1 counted line will be cleared");
    expect(dialog.textContent).toContain("FIL-A");
    expect(dialog.textContent).toContain("counted 4 pcs");

    await act(async () => {
      buttonByText("Refresh & recount 1 line").click();
    });
    expect(actionMocks.refreshCountAction).toHaveBeenCalledWith("count-1");
    await act(async () => {
      refreshResult.resolve(ok(refreshed));
    });
    expect(dialog.hasAttribute("open")).toBe(false);
    expect(container.textContent).toContain(
      "Snapshot updated — 1 counted line changed; recount: FIL-A (New)",
    );
    expect(container.textContent).toContain("Recount needed");
    expect(input("a").value).toBe("");
    expect(input("a").closest(".count-line-card")?.className).toContain(
      "count-line-recount",
    );

    const saveAgain = deferred<CycleCountActionResult>();
    actionMocks.saveCountLineAction.mockImplementationOnce(
      () => saveAgain.promise,
    );
    await type(input("a"), "7");
    await pressEnter(input("a"));
    await act(async () => {
      saveAgain.resolve(ok(withCounted(refreshed, { a: 7 })));
    });
    expect(container.textContent).not.toContain("Recount needed");
  });

  it("renders structured stale recovery cards, movement links and refreshes from the error CTA", async () => {
    const initial = makeSession([
      makeLine("a", "FIL-A", 4, { expected_quantity: 5 }),
    ]);
    const submitResult = deferred<CycleCountActionResult>();
    actionMocks.submitCountAction.mockImplementationOnce(
      () => submitResult.promise,
    );
    await render(initial);
    await act(async () => {
      submitToolbarButton().click();
    });
    const submitDialog = dialogByLabelledBy("count-submit-title");
    await act(async () => {
      buttonIn(submitDialog, "Submit count").click();
    });
    await act(async () => {
      submitResult.resolve({
        session: null,
        error:
          "Stock changed at this location since the count snapshot. Refresh the affected lines and re-count them before submitting.",
        code: "COUNT_STOCK_CHANGED",
        stale: true,
        details: ["raw backend detail should not show"],
        staleDetails: stalePreview,
      });
    });

    expect(container.textContent).toContain("Lines with changed stock");
    expect(container.textContent).toContain("FIL-A");
    expect(container.textContent).toContain("Snapshot expected 5 pcs");
    expect(container.textContent).toContain("current expected 7 pcs");
    expect(container.textContent).toContain("will be cleared on refresh");
    expect(container.textContent).toContain("Supplier receipt +2");
    expect(container.textContent).not.toContain(
      "raw backend detail should not show",
    );
    const movementLink = Array.from(container.querySelectorAll("a")).find(
      (link) => link.textContent?.trim() === "View movement",
    );
    expect(movementLink?.getAttribute("href")).toBe("/inventory/txn-1");

    await act(async () => {
      buttonByText("Jump to line").click();
    });
    expect(document.activeElement).toBe(input("a"));
    expect(input("a").closest(".count-line-card")?.className).toContain(
      "count-line-highlighted",
    );

    // The recovery CTA reuses the structured stale details without a new call.
    await act(async () => {
      buttonByText("Refresh & recount 1 line").click();
    });
    expect(actionMocks.previewRefreshCountAction).not.toHaveBeenCalled();
    const refreshDialog = dialogByLabelledBy("count-refresh-title");
    expect(refreshDialog.hasAttribute("open")).toBe(true);
    expect(refreshDialog.textContent).toContain(
      "1 counted line will be cleared",
    );
  });

  it("keeps the scanner loop working on a 40-line count sheet", async () => {
    const lines = Array.from({ length: 40 }, (_, index) =>
      makeLine(`l${index}`, `FIL-${index}`, null, {
        material_barcode: `BC-${index}`,
      }),
    );
    const initial = makeSession(lines);
    const save = deferred<CycleCountActionResult>();
    actionMocks.saveCountLineAction.mockImplementationOnce(() => save.promise);
    await render(initial);
    expect(container.querySelectorAll(".count-line-card").length).toBe(40);

    await type(scanInput(), "BC-39");
    await submitScanForm();
    expect(document.activeElement).toBe(input("l39"));
    await type(input("l39"), "2");
    await pressEnter(input("l39"));
    await act(async () => {
      save.resolve(ok(withCounted(initial, { l39: 2 })));
    });
    expect(document.activeElement).toBe(scanInput());
    expect(container.textContent).not.toContain(
      "Enter a counted quantity of 0 or more",
    );
  });
});


describe("cycle count approver pre-check and result metadata (MDA-239/241)", () => {
  it("warns in the submit dialog and result when no other approver exists", async () => {
    const line = makeLine("a", "FIL-A", 4);
    const session = makeSession([line], {
      other_approver_available: false,
    });
    actionMocks.submitCountAction.mockResolvedValueOnce(
      ok(
        makeSession([line], {
          status: "submitted",
          pending_adjustment_count: 1,
          submitted_at: "2026-12-01T11:00:00Z",
          submitted_by_name: "Inventory User",
          other_approver_available: false,
        }),
      ),
    );
    await render(session);
    await act(async () => {
      submitToolbarButton().click();
    });
    const dialog = dialogByLabelledBy("count-submit-title");
    expect(dialog.textContent).toContain(
      "No other active inventory approver is available.",
    );

    await act(async () => {
      buttonIn(dialog, "Submit count").click();
    });
    expect(container.textContent).toContain(
      "No other active approver available.",
    );
    const link = Array.from(container.querySelectorAll("a")).find((anchor) =>
      anchor
        .getAttribute("href")
        ?.startsWith("/inventory?count=count-1#pending-approvals"),
    );
    expect(link).toBeTruthy();
  });

  it("shows count metadata, previous link and counted-by information", async () => {
    const line = makeLine("a", "FIL-A", 8, {
      last_counted_by_name: "Asha Rao",
      last_counted_at: "2026-12-01T10:30:00Z",
    });
    line.status = "variance";
    line.variance_quantity = -2;
    const session = makeSession([line], {
      status: "submitted",
      scope: { type: "category", category: "Filters", material_ids: [] },
      blind_count: true,
      created_at: "2026-12-01T09:00:00Z",
      created_by_name: "Ravi Kumar",
      started_at: "2026-12-01T09:05:00Z",
      snapshot_at: "2026-12-01T09:05:00Z",
      previous_count_id: "prev-1",
      submitted_at: "2026-12-01T11:00:00Z",
      submitted_by_name: "Ravi Kumar",
      pending_adjustment_count: 1,
      other_approver_available: true,
    });
    await render(session);
    expect(container.textContent).toContain("Category: Filters");
    expect(container.textContent).toContain("Blind count");
    expect(container.textContent).toContain("Ravi Kumar");
    expect(container.textContent).toContain("View previous count");
    expect(
      container.querySelector('a[href="/inventory/cycle-counts/prev-1"]'),
    ).toBeTruthy();
    expect(container.textContent).toContain("Counted by");
    expect(container.textContent).toContain("Asha Rao");
  });
});


describe("cycle count submit dialog, outcomes and cancel dialog (MDA-212/MDA-214/MDA-224/MDA-225/MDA-230/MDA-231/MDA-245)", () => {
  it("lists uncounted lines and shows the non-blind variance summary before submit", async () => {
    const lines = [
      makeLine("a", "FIL-A", 8, { expected_quantity: 10, status: "variance" }),
      makeLine("b", "FIL-B", 5, { expected_quantity: 5, status: "match" }),
      makeLine("c", "FIL-C", null, { expected_quantity: 10, status: "not_counted" }),
    ];
    const session = makeSession(lines, {
      blind_count: false,
      counted_line_count: 2,
      line_count: 3,
      match_count: 1,
      variance_count: 1,
    });
    await render(session);
    const toolbarSubmit = submitToolbarButton();
    expect(toolbarSubmit.getAttribute("aria-describedby")).toBe(
      "count-submit-hint",
    );
    await act(async () => {
      toolbarSubmit.click();
    });
    const dialog = dialogByLabelledBy("count-submit-title");
    expect(dialog.textContent).toContain("Uncounted lines excluded (1)");
    expect(dialog.textContent).toContain("FIL-C");
    expect(dialog.textContent).toContain("Variance summary");
    expect(dialog.textContent).toContain("1 line differs");
    expect(dialog.textContent).toContain("+0 increase");
    expect(dialog.textContent).toContain("-2 decrease");
    const confirm = buttonIn(dialog, "Submit count");
    expect(confirm.getAttribute("aria-describedby")).toBe(
      "count-submit-dialog-summary",
    );
  });

  it("shows blind reveal wording on this screen and hides variance summary while blind", async () => {
    const session = makeSession(
      [makeLine("a", "FIL-A", null, { expected_quantity: 5 })],
      { blind_count: true },
    );
    await render(session);
    await act(async () => {
      submitToolbarButton().click();
    });
    const dialog = dialogByLabelledBy("count-submit-title");
    expect(dialog.textContent).toContain(
      "revealed after submission on this screen",
    );
    expect(dialog.textContent).not.toContain("Variance summary");
    expect(dialog.textContent).toContain("Uncounted lines excluded");
  });

  it("distinguishes auto-close from approved close and renders an outcome timeline", async () => {
    const zero = makeSession([], {
      status: "closed",
      variance_count: 0,
      adjustment_count: 0,
      created_at: "2026-12-01T09:00:00Z",
      created_by_name: "Ravi Kumar",
      started_at: "2026-12-01T09:05:00Z",
      snapshot_at: "2026-12-01T09:05:00Z",
      submitted_at: "2026-12-01T10:00:00Z",
      submitted_by_name: "Ravi Kumar",
      closed_at: "2026-12-01T10:00:00Z",
      closed_by_name: "Ravi Kumar",
    });
    await render(zero);
    expect(container.textContent).toContain(
      "Count closed automatically — no variances found.",
    );
    expect(container.textContent).toContain("Count timeline");
    expect(container.textContent).toContain("Count created");
    expect(container.textContent).toContain("Counting started");
    expect(container.textContent).toContain("Submitted for approval");
    expect(container.textContent).toContain("Ravi Kumar");
    const refresh = Array.from(container.querySelectorAll("a")).find(
      (anchor) => anchor.textContent?.trim() === "Refresh status",
    );
    expect(refresh?.getAttribute("href")).toBe(
      "/inventory/cycle-counts/count-1",
    );

    await act(async () => {
      root.unmount();
    });
    root = createRoot(container);
    const approved = makeSession([], {
      status: "closed",
      variance_count: 1,
      adjustment_count: 1,
      approved_adjustment_count: 1,
      rejected_adjustment_count: 0,
      pending_adjustment_count: 0,
    });
    await render(approved);
    expect(container.textContent).toContain(
      "Count closed — 1 variance adjustment approved by another inventory user (1 approved, 0 rejected).",
    );
    expect(container.textContent).toContain(
      "Adjustment decisions: 1 approved · 0 rejected · 0 pending",
    );
  });

  it("says another inventory user must approve and updates the submitted copy", async () => {
    const session = makeSession([], {
      status: "submitted",
      pending_adjustment_count: 2,
      variance_count: 2,
      adjustment_count: 2,
      other_approver_available: true,
    });
    await render(session);
    expect(container.textContent).toContain(
      "another inventory user must approve 2 variance adjustments",
    );
    expect(container.textContent).not.toContain("awaiting second-person approval");
  });

  it("labels the cancel dialog Keep count open and clears a typed reason on close", async () => {
    const session = makeSession([makeLine("a", "FIL-A", null)]);
    await render(session);
    await act(async () => {
      buttonByText("Cancel count").click();
    });
    let dialog = dialogByLabelledBy("count-cancel-title");
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(
      Array.from(dialog.querySelectorAll("button")).some(
        (button) => button.textContent?.trim() === "Keep counting",
      ),
    ).toBe(false);
    const textarea = dialog.querySelector(
      "#count-cancel-reason",
    ) as HTMLTextAreaElement;
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype,
      "value",
    )?.set;
    await act(async () => {
      setter?.call(textarea, "Entered by mistake");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => {
      buttonIn(dialog, "Keep count open").click();
    });
    expect(dialog.hasAttribute("open")).toBe(false);
    await act(async () => {
      buttonByText("Cancel count").click();
    });
    dialog = dialogByLabelledBy("count-cancel-title");
    expect(
      (dialog.querySelector("#count-cancel-reason") as HTMLTextAreaElement).value,
    ).toBe("");
  });

  it("uses the recommended blind-count label in the line helper", async () => {
    const session = makeSession([makeLine("a", "FIL-A", null)], {
      blind_count: true,
    });
    await render(session);
    expect(container.textContent).toContain(
      "Hide system stock from the counter (blind count)",
    );
  });
});

describe("cycle count scan layout and accessibility (IU-107/MDA-228/MDA-229)", () => {
  it("groups New and Used lines under one material wrapper", async () => {
    const lines = [
      makeLine("n1", "FIL-A", null, { material_id: "mat-a", condition: "new" }),
      makeLine("u1", "FIL-A", null, { material_id: "mat-a", condition: "used" }),
      makeLine("n2", "FIL-B", null, { material_id: "mat-b", condition: "new" }),
    ];
    const session = makeSession(lines);
    await render(session);
    const groups = Array.from(container.querySelectorAll(".count-material-group"));
    expect(groups).toHaveLength(2);
    expect(groups[0].querySelector(".count-material-group-head")?.textContent).toContain(
      "FIL-A",
    );
    expect(groups[0].querySelector(".count-material-group-head")?.textContent).toContain(
      "2 lines",
    );
    expect(groups[0].querySelectorAll(".count-line-card")).toHaveLength(2);
    expect(groups[1].querySelectorAll(".count-line-card")).toHaveLength(1);
    // Material heading is owned by the group; line headings keep the
    // prominent condition badge only.
    expect(groups[0].querySelector(".count-line-title .count-condition-badge")?.textContent).toBe(
      "New",
    );
    expect(groups[0].querySelectorAll(".count-line-title")[1]?.textContent).toBe(
      "Used / collected",
    );
  });

  it("announces per-line save states through a polite live region", async () => {
    const initial = makeSession([makeLine("a", "FIL-A", null)]);
    const pending = deferred<CycleCountActionResult>();
    actionMocks.saveCountLineAction.mockImplementationOnce(
      () => pending.promise,
    );
    await render(initial);
    const live = () =>
      container.querySelector('[data-count-line-live="a"]') as HTMLElement;
    expect(live().getAttribute("role")).toBe("status");
    expect(live().getAttribute("aria-live")).toBe("polite");
    expect(live().textContent).toContain("Not counted");

    await type(input("a"), "3");
    await pressEnter(input("a"));
    expect(live().textContent).toContain("Saving");
    await act(async () => {
      pending.resolve(ok(withCounted(initial, { a: 3 })));
    });
    expect(live().textContent).toContain("saved");
  });

  it("links the cancel reason textarea to its error and clears the link on edit", async () => {
    const session = makeSession([makeLine("a", "FIL-A", null)]);
    await render(session);
    await act(async () => {
      buttonByText("Cancel count").click();
    });
    const dialog = dialogByLabelledBy("count-cancel-title");
    await act(async () => {
      buttonIn(dialog, "Cancel count").click();
    });
    const textarea = dialog.querySelector(
      "#count-cancel-reason",
    ) as HTMLTextAreaElement;
    expect(textarea.getAttribute("aria-invalid")).toBe("true");
    expect(textarea.getAttribute("aria-describedby")).toBe(
      "count-cancel-error",
    );
    expect(dialog.querySelector("#count-cancel-error")?.textContent).toContain(
      "Add a reason for cancelling the count.",
    );
    const setter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype,
      "value",
    )?.set;
    await act(async () => {
      setter?.call(textarea, "Wrong sheet");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(textarea.getAttribute("aria-describedby")).toBeNull();
  });
});


describe("cycle count admin recovery (MDA-250)", () => {
  it("hides admin close from non-admins and shows recovery guidance", async () => {
    const session = makeSession([makeLine("a", "FIL-A", 4)], {
      status: "submitted",
      pending_adjustment_count: 1,
      submitted_at: "2026-12-01T11:00:00Z",
      submitted_by_name: "Inventory User",
    });
    await render(session);
    expect(container.textContent).toContain("ask a system administrator");
    expect(
      Array.from(container.querySelectorAll("button")).some(
        (button) => button.textContent?.trim() === "Admin close count",
      ),
    ).toBe(false);
  });

  it("validates the audit note, calls the admin close action and renders the recovery outcome", async () => {
    const submitted = makeSession([makeLine("a", "FIL-A", 4)], {
      status: "submitted",
      pending_adjustment_count: 1,
      submitted_at: "2026-12-01T11:00:00Z",
      submitted_by_name: "Inventory User",
    });
    const closed = makeSession([makeLine("a", "FIL-A", 4)], {
      status: "closed_with_rejections",
      pending_adjustment_count: 0,
      rejected_adjustment_count: 1,
      submitted_at: "2026-12-01T11:00:00Z",
      submitted_by_name: "Inventory User",
      closed_at: "2026-12-02T09:00:00Z",
      closed_by_name: "System Admin",
      admin_closed_at: "2026-12-02T09:00:00Z",
      admin_closed_by_name: "System Admin",
      admin_close_reason: "Submitter is the only active approver",
    });
    actionMocks.adminCloseCountAction.mockResolvedValueOnce(ok(closed));
    await render(submitted, { canAdminClose: true });

    await act(async () => {
      buttonByText("Admin close count").click();
    });
    const dialog = dialogByLabelledBy("count-admin-close-title");
    expect(dialog.textContent).toContain("remaining proposed adjustment");
    const textarea = dialog.querySelector(
      "#count-admin-close-reason",
    ) as HTMLTextAreaElement;

    await act(async () => {
      buttonIn(dialog, "Close count with audit note").click();
    });
    expect(dialog.textContent).toContain("at least 10 characters");
    expect(actionMocks.adminCloseCountAction).not.toHaveBeenCalled();

    await typeTextarea(textarea, "Submitter is the only active approver");
    await act(async () => {
      buttonIn(dialog, "Close count with audit note").click();
    });
    expect(actionMocks.adminCloseCountAction).toHaveBeenCalledWith(
      "count-1",
      "Submitter is the only active approver",
    );
    expect(container.textContent).toContain("closed administratively");
    expect(container.textContent).toContain(
      "Administratively closed by System Admin: Submitter is the only active approver",
    );
    expect(container.textContent).toContain("Administrative close note");
    expect(
      Array.from(container.querySelectorAll("button")).some(
        (button) => button.textContent?.trim() === "Admin close count",
      ),
    ).toBe(false);
  });

  it("keeps the dialog open and shows the mapped error when admin close fails", async () => {
    const submitted = makeSession([makeLine("a", "FIL-A", 4)], {
      status: "submitted",
      pending_adjustment_count: 1,
      submitted_at: "2026-12-01T11:00:00Z",
      submitted_by_name: "Inventory User",
    });
    actionMocks.adminCloseCountAction.mockResolvedValueOnce({
      session: null,
      error:
        "Only a submitted count awaiting approval can be closed by an administrator. Reload to see its current status.",
      code: "COUNT_NOT_SUBMITTED",
      stale: false,
      details: [],
    });
    await render(submitted, { canAdminClose: true });
    await act(async () => {
      buttonByText("Admin close count").click();
    });
    const dialog = dialogByLabelledBy("count-admin-close-title");
    const textarea = dialog.querySelector(
      "#count-admin-close-reason",
    ) as HTMLTextAreaElement;
    await typeTextarea(textarea, "Submitter is the only active approver");
    await act(async () => {
      buttonIn(dialog, "Close count with audit note").click();
    });
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.textContent).toContain("Only a submitted count");
    expect(container.textContent).not.toContain("closed administratively");
  });
});

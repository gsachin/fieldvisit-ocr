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
  cancelCountAction: vi.fn(),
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

function makeLine(
  id: string,
  code: string,
  countedQuantity: number | null = null,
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
    system_quantity: null,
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

function makeSession(lines: StockCountLine[]): StockCountSession {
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
  actionMocks.cancelCountAction.mockReset();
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

async function render(session: StockCountSession) {
  await act(async () => {
    root.render(createElement(CycleCountSheet, { initial: session }));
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
    expect(container.textContent).toContain("Enter a counted quantity of 0");
    expect(submitToolbarButton().disabled).toBe(true);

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

"use client";

import { useEffect, useRef, useState } from "react";

import {
  MAX_SERVICE_CHECKLIST_ITEM_LENGTH,
  MAX_SERVICE_CHECKLIST_ITEMS,
  checklistItemError,
  checklistPreviewItems,
  normalizeChecklistItem,
} from "@/lib/service-types-admin";

export function ChecklistEditor({
  idPrefix,
  items,
  onChange,
  disabled = false,
  error,
}: {
  idPrefix: string;
  items: string[];
  onChange: (items: string[]) => void;
  disabled?: boolean;
  error?: string;
}) {
  const rowRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const [focusPosition, setFocusPosition] = useState<"start" | "end">("end");

  useEffect(() => {
    if (focusIndex === null) return;
    const input = rowRefs.current[focusIndex];
    if (input) {
      input.focus();
      const length = input.value.length;
      input.setSelectionRange(
        focusPosition === "end" ? length : 0,
        focusPosition === "end" ? length : 0,
      );
    }
    setFocusIndex(null);
  }, [focusIndex, focusPosition]);

  const nonEmpty = items
    .map((item) => normalizeChecklistItem(item))
    .filter(Boolean);
  const preview = checklistPreviewItems(items);
  const itemErrors = items.map((item, index) =>
    checklistItemError(item, index, items),
  );
  const hasItemErrors = itemErrors.some(Boolean);
  const atLimit = nonEmpty.length >= MAX_SERVICE_CHECKLIST_ITEMS;
  const listErrorId = `${idPrefix}-checklist-error`;

  function addItem(afterIndex?: number) {
    if (disabled || atLimit) return;
    const insertAt =
      afterIndex === undefined ? items.length : afterIndex + 1;
    const next = [...items];
    next.splice(insertAt, 0, "");
    onChange(next);
    setFocusPosition("end");
    setFocusIndex(insertAt);
  }

  function removeItem(index: number) {
    onChange(items.filter((_, cursor) => cursor !== index));
  }

  function moveItem(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const value = next[index];
    next[index] = next[target];
    next[target] = value;
    onChange(next);
    setFocusPosition("end");
    setFocusIndex(target);
  }

  return (
    <fieldset
      className="checklist-editor"
      aria-describedby={error || hasItemErrors ? listErrorId : undefined}
    >
      <legend>Checklist</legend>
      <span className="field-hint">
        Each item is one checklist line. Up to {MAX_SERVICE_CHECKLIST_ITEMS}{" "}
        items, {MAX_SERVICE_CHECKLIST_ITEM_LENGTH} characters each. Blank rows
        are ignored.
      </span>
      <div className="checklist-rows">
        {items.map((item, index) => {
          const rowError = itemErrors[index];
          const rowId = `${idPrefix}-checklist-row-${index}`;
          const length = normalizeChecklistItem(item).length;
          return (
            <div key={index} className="checklist-row">
              <label className="sr-only" htmlFor={rowId}>
                Checklist item {index + 1}
              </label>
              <input
                id={rowId}
                ref={(element) => {
                  rowRefs.current[index] = element;
                }}
                name="checklist"
                value={item}
                disabled={disabled}
                maxLength={MAX_SERVICE_CHECKLIST_ITEM_LENGTH}
                placeholder={`Checklist item ${index + 1}`}
                aria-invalid={Boolean(rowError)}
                onChange={(event) => {
                  const next = [...items];
                  next[index] = event.target.value;
                  onChange(next);
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  addItem(index);
                }}
              />
              <span
                className={`checklist-char-count${
                  length > MAX_SERVICE_CHECKLIST_ITEM_LENGTH
                    ? " checklist-char-over"
                    : ""
                }`}
              >
                {length}/{MAX_SERVICE_CHECKLIST_ITEM_LENGTH}
              </span>
              <div className="checklist-row-actions">
                <button
                  type="button"
                  className="btn checklist-move"
                  onClick={() => moveItem(index, -1)}
                  disabled={disabled || index === 0}
                  aria-label={`Move item ${index + 1} up`}
                  title="Move up"
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="btn checklist-move"
                  onClick={() => moveItem(index, 1)}
                  disabled={disabled || index === items.length - 1}
                  aria-label={`Move item ${index + 1} down`}
                  title="Move down"
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => removeItem(index)}
                  disabled={disabled}
                  aria-label={`Remove item ${index + 1}`}
                >
                  Remove
                </button>
              </div>
              {rowError ? (
                <span className="field-error">
                  {rowError}
                  {length > MAX_SERVICE_CHECKLIST_ITEM_LENGTH
                    ? ` (${length} characters)`
                    : ""}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="checklist-toolbar">
        <button
          type="button"
          className="btn"
          onClick={() => addItem()}
          disabled={disabled || atLimit}
        >
          Add item
        </button>
        <span className="field-hint" role="status">
          {nonEmpty.length} item{nonEmpty.length === 1 ? "" : "s"} · max{" "}
          {MAX_SERVICE_CHECKLIST_ITEMS}
          {atLimit ? " (limit reached)" : ""}
        </span>
      </div>
      {error || hasItemErrors ? (
        <p className="field-error" id={listErrorId} role="alert">
          {error && error !== itemErrors.find(Boolean)
            ? error
            : "Fix the highlighted checklist items before saving."}
        </p>
      ) : null}
      <div className="checklist-preview">
        <span className="field-hint">Engineers will see:</span>
        {preview.length > 0 ? (
          <ul className="plain-list checklist-preview-list">
            {preview.map((item, index) => (
              <li key={`${index}-${item}`}>☐ {item}</li>
            ))}
          </ul>
        ) : (
          <span className="field-hint">No checklist items.</span>
        )}
      </div>
    </fieldset>
  );
}

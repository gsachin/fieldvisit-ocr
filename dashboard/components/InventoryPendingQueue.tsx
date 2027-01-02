"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import {
  bulkDecisionAction,
  getApprovalStockContextAction,
  queueDecisionAction,
} from "@/app/(app)/inventory/actions";
import type { MaterialTransaction } from "@/domain/types";
import {
  REJECT_REASON_MAX,
  REJECT_REASON_PRESETS,
  validateApprovalNote,
  validateRejectReason,
} from "@/lib/material-decision";
import {
  INITIAL_QUEUE_ACTION_STATE,
  bulkApproveBlockReason,
  bulkResultBanner,
  failureGuidance,
  formatApprovalStockImpact,
  isBulkApproveEligible,
  pruneSelectedIds,
  resultMovementSummary,
  rowActionState,
  selectAllEligibleIds,
  summarizeBulkDecision,
  type ApprovalStockContext,
  type BulkDecisionResultItem,
  type QueueActionState,
} from "@/lib/inventory-queue";
import { formatDateTime, relativeAge } from "@/lib/format";
import { isPendingAged } from "@/lib/inventory-stock";
import { movementQuantitySummary } from "@/lib/stock-movement";
import { StatusPill } from "@/components/StatusPill";

interface DecisionResultState {
  decision: "approve" | "reject";
  scope: "bulk" | "single";
  results: BulkDecisionResultItem[];
}

type BulkSubmission =
  | { decision: "approve"; note: string }
  | { decision: "reject"; reason: string };

const RESULT_STORAGE_KEY = "flow01-inventory-decision-result-v1";
const RESULT_STORAGE_TTL_MS = 120_000;

interface StoredDecisionResult {
  result: DecisionResultState;
  submission: BulkSubmission | null;
  ts: number;
}

function resultLabel(item: BulkDecisionResultItem): string {
  if (item.materialName) {
    return item.materialCode
      ? `${item.materialName} (${item.materialCode})`
      : item.materialName;
  }
  return "Material movement";
}

export function InventoryPendingQueue({
  items,
  currentUserId,
}: {
  items: MaterialTransaction[];
  currentUserId: string;
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const [bulkDialog, setBulkDialog] = useState<"approve" | "reject" | null>(
    null,
  );
  const bulkApproveRef = useRef<HTMLDialogElement>(null);
  const bulkRejectRef = useRef<HTMLDialogElement>(null);
  const [bulkNote, setBulkNote] = useState("");
  const [bulkNoteError, setBulkNoteError] = useState<string | null>(null);
  const [bulkRejectReason, setBulkRejectReason] = useState("");
  const [bulkRejectError, setBulkRejectError] = useState<string | null>(null);
  const [bulkSubmitError, setBulkSubmitError] = useState<string | null>(null);
  const [bulkPending, setBulkPending] = useState(false);

  const [quickApproveItem, setQuickApproveItem] =
    useState<MaterialTransaction | null>(null);
  const quickApproveRef = useRef<HTMLDialogElement>(null);
  const [quickContext, setQuickContext] =
    useState<ApprovalStockContext | null>(null);
  const [quickContextError, setQuickContextError] = useState<string | null>(
    null,
  );
  const [quickContextLoading, setQuickContextLoading] = useState(false);
  const [quickNote, setQuickNote] = useState("");
  const [quickNoteError, setQuickNoteError] = useState<string | null>(null);
  const [quickSubmitError, setQuickSubmitError] = useState<string | null>(
    null,
  );
  const [quickPending, setQuickPending] = useState(false);

  const [quickReject, setQuickReject] = useState<{
    item: MaterialTransaction;
    mode: "reject" | "withdraw";
  } | null>(null);
  const quickRejectRef = useRef<HTMLDialogElement>(null);
  const quickRejectReasonRef = useRef<HTMLTextAreaElement>(null);
  const [quickRejectReason, setQuickRejectReason] = useState("");
  const [quickRejectError, setQuickRejectError] = useState<string | null>(null);
  const [quickRejectSubmitError, setQuickRejectSubmitError] = useState<
    string | null
  >(null);
  const [quickRejectPending, setQuickRejectPending] = useState(false);

  const [decisionResult, setDecisionResult] =
    useState<DecisionResultState | null>(null);
  const [lastBulkSubmission, setLastBulkSubmission] =
    useState<BulkSubmission | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const eligibleIds = selectAllEligibleIds(items, currentUserId);
  const selectedItems = items.filter((item) => selectedIds.includes(item.id));
  const selectedEligibleCount = selectedItems.filter((item) =>
    isBulkApproveEligible(item, currentUserId),
  ).length;
  const approveBlockReason = bulkApproveBlockReason(
    selectedItems,
    currentUserId,
  );
  const allEligibleSelected =
    eligibleIds.length > 0 &&
    eligibleIds.every((id) => selectedIds.includes(id));
  const someEligibleSelected = eligibleIds.some((id) =>
    selectedIds.includes(id),
  );

  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(RESULT_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as StoredDecisionResult;
      if (
        parsed?.result &&
        typeof parsed.ts === "number" &&
        Date.now() - parsed.ts < RESULT_STORAGE_TTL_MS
      ) {
        setDecisionResult(parsed.result);
        setLastBulkSubmission(parsed.submission ?? null);
      } else {
        window.sessionStorage.removeItem(RESULT_STORAGE_KEY);
      }
    } catch {
      // Ignore unavailable/corrupt storage; the queue still works normally.
    }
  }, []);

  function persistDecisionResult(
    result: DecisionResultState,
    submission?: BulkSubmission | null,
  ) {
    setDecisionResult(result);
    const nextSubmission = submission === undefined ? lastBulkSubmission : submission;
    if (submission !== undefined) setLastBulkSubmission(submission);
    try {
      window.sessionStorage.setItem(
        RESULT_STORAGE_KEY,
        JSON.stringify({
          result,
          submission: nextSubmission,
          ts: Date.now(),
        } satisfies StoredDecisionResult),
      );
    } catch {
      // Ignore storage errors.
    }
  }

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate =
        someEligibleSelected && !allEligibleSelected;
    }
  }, [someEligibleSelected, allEligibleSelected]);

  useEffect(() => {
    setSelectedIds((previous) => {
      const next = pruneSelectedIds(previous, items);
      return next.length === previous.length &&
        next.every((value, index) => value === previous[index])
        ? previous
        : next;
    });
  }, [items]);

  useEffect(() => {
    const dialog = quickApproveRef.current;
    if (quickApproveItem && dialog && !dialog.open) dialog.showModal();
  }, [quickApproveItem]);

  useEffect(() => {
    const dialog = quickRejectRef.current;
    if (quickReject && dialog && !dialog.open) dialog.showModal();
  }, [quickReject]);

  useEffect(() => {
    const dialog =
      bulkDialog === "approve" ? bulkApproveRef.current : bulkDialog === "reject" ? bulkRejectRef.current : null;
    if (bulkDialog && dialog && !dialog.open) dialog.showModal();
  }, [bulkDialog]);

  function toggleSelected(id: string) {
    setSelectedIds((previous) =>
      previous.includes(id)
        ? previous.filter((value) => value !== id)
        : [...previous, id],
    );
  }

  function toggleSelectAll() {
    setSelectedIds((previous) => {
      if (allEligibleSelected) {
        return previous.filter((id) => !eligibleIds.includes(id));
      }
      return Array.from(new Set([...previous, ...eligibleIds]));
    });
  }

  function clearSelection() {
    setSelectedIds([]);
  }

  async function loadQuickContext(item: MaterialTransaction) {
    setQuickContext(null);
    setQuickContextError(null);
    setQuickContextLoading(true);
    try {
      const result = await getApprovalStockContextAction(item.id);
      if (result.ok) {
        setQuickContext(result.context);
      } else {
        setQuickContextError(result.message);
      }
    } catch {
      setQuickContextError(
        "Stock impact could not be loaded. Open the movement to review current stock.",
      );
    } finally {
      setQuickContextLoading(false);
    }
  }

  function openQuickApprove(item: MaterialTransaction) {
    setQuickContext(null);
    setQuickContextError(null);
    setQuickNote("");
    setQuickNoteError(null);
    setQuickSubmitError(null);
    setQuickApproveItem(item);
    void loadQuickContext(item);
  }

  function closeQuickApprove() {
    quickApproveRef.current?.close();
    setQuickApproveItem(null);
  }

  function openQuickReject(
    item: MaterialTransaction,
    mode: "reject" | "withdraw",
  ) {
    setQuickRejectReason("");
    setQuickRejectError(null);
    setQuickRejectSubmitError(null);
    setQuickReject({ item, mode });
  }

  function closeQuickReject() {
    quickRejectRef.current?.close();
    setQuickReject(null);
  }

  function openBulkApprove() {
    setBulkSubmitError(null);
    setBulkNoteError(null);
    setBulkDialog("approve");
  }

  function closeBulkApprove() {
    bulkApproveRef.current?.close();
    setBulkDialog(null);
  }

  function openBulkReject() {
    setBulkSubmitError(null);
    setBulkRejectError(null);
    setBulkDialog("reject");
  }

  function closeBulkReject() {
    bulkRejectRef.current?.close();
    setBulkDialog(null);
  }

  async function submitQuickApprove() {
    if (!quickApproveItem || !quickContext) return;
    const validation = validateApprovalNote(quickNote);
    if (!validation.ok) {
      setQuickNoteError(validation.error);
      document.getElementById("quick-approve-note")?.focus();
      return;
    }
    setQuickNoteError(null);
    setQuickSubmitError(null);
    setQuickPending(true);
    const formData = new FormData();
    formData.set("transactionId", quickApproveItem.id);
    formData.set("decision", "approve");
    formData.set("approval_note", quickNote);
    formData.set("expected_projected", String(quickContext.projected));
    const state = await queueDecisionAction(
      INITIAL_QUEUE_ACTION_STATE,
      formData,
    );
    setQuickPending(false);
    if (state.status === "done" && state.result) {
      persistDecisionResult({
        decision: "approve",
        scope: "single",
        results: [state.result],
      });
      closeQuickApprove();
      return;
    }
    setQuickSubmitError(state.message ?? "The decision could not be saved.");
  }

  async function submitQuickReject() {
    if (!quickReject) return;
    const validation = validateRejectReason(quickRejectReason);
    if (!validation.ok) {
      setQuickRejectError(validation.error);
      setQuickRejectSubmitError(null);
      quickRejectReasonRef.current?.focus();
      return;
    }
    setQuickRejectError(null);
    setQuickRejectSubmitError(null);
    setQuickRejectPending(true);
    const formData = new FormData();
    formData.set("transactionId", quickReject.item.id);
    formData.set("decision", "reject");
    formData.set("reject_reason", quickRejectReason);
    const state = await queueDecisionAction(
      INITIAL_QUEUE_ACTION_STATE,
      formData,
    );
    setQuickRejectPending(false);
    if (state.status === "done" && state.result) {
      persistDecisionResult({
        decision: "reject",
        scope: "single",
        results: [state.result],
      });
      closeQuickReject();
      return;
    }
    if (
      state.status === "error" &&
      state.field === "reject_reason" &&
      state.message
    ) {
      setQuickRejectError(state.message);
      quickRejectReasonRef.current?.focus();
      return;
    }
    setQuickRejectSubmitError(
      state.message ?? "The decision could not be saved.",
    );
  }

  async function submitBulkApprove() {
    const validation = validateApprovalNote(bulkNote);
    if (!validation.ok) {
      setBulkNoteError(validation.error);
      document.getElementById("bulk-approve-note")?.focus();
      return;
    }
    setBulkNoteError(null);
    setBulkSubmitError(null);
    setBulkPending(true);
    const formData = new FormData();
    formData.set("decision", "approve");
    formData.set(
      "transaction_ids",
      JSON.stringify(selectedItems.map((item) => item.id)),
    );
    formData.set("approval_note", bulkNote);
    const state: QueueActionState = await bulkDecisionAction(
      INITIAL_QUEUE_ACTION_STATE,
      formData,
    );
    setBulkPending(false);
    if (state.status === "done" && state.results) {
      persistDecisionResult(
        {
          decision: "approve",
          scope: "bulk",
          results: state.results,
        },
        { decision: "approve", note: bulkNote },
      );
      closeBulkApprove();
      clearSelection();
      return;
    }
    if (
      state.status === "error" &&
      state.field === "approval_note" &&
      state.message
    ) {
      setBulkNoteError(state.message);
      return;
    }
    setBulkSubmitError(
      state.message ?? "The selected movements could not be approved.",
    );
  }

  async function submitBulkReject() {
    const validation = validateRejectReason(bulkRejectReason);
    if (!validation.ok) {
      setBulkRejectError(validation.error);
      setBulkSubmitError(null);
      document.getElementById("bulk-reject-reason")?.focus();
      return;
    }
    setBulkRejectError(null);
    setBulkSubmitError(null);
    setBulkPending(true);
    const formData = new FormData();
    formData.set("decision", "reject");
    formData.set(
      "transaction_ids",
      JSON.stringify(selectedItems.map((item) => item.id)),
    );
    formData.set("reject_reason", bulkRejectReason);
    const state: QueueActionState = await bulkDecisionAction(
      INITIAL_QUEUE_ACTION_STATE,
      formData,
    );
    setBulkPending(false);
    if (state.status === "done" && state.results) {
      persistDecisionResult(
        {
          decision: "reject",
          scope: "bulk",
          results: state.results,
        },
        {
          decision: "reject",
          reason: bulkRejectReason.trim(),
        },
      );
      closeBulkReject();
      clearSelection();
      return;
    }
    if (
      state.status === "error" &&
      state.field === "reject_reason" &&
      state.message
    ) {
      setBulkRejectError(state.message);
      document.getElementById("bulk-reject-reason")?.focus();
      return;
    }
    setBulkSubmitError(
      state.message ?? "The selected movements could not be rejected.",
    );
  }

  async function retryFailedItem(resultItem: BulkDecisionResultItem) {
    if (!failureGuidance(resultItem.errorCode).retryable) return;
    const submission = lastBulkSubmission;
    const formData = new FormData();
    formData.set("decision", resultItem.decision);
    formData.set("transaction_ids", JSON.stringify([resultItem.transactionId]));
    if (resultItem.decision === "approve") {
      formData.set(
        "approval_note",
        submission?.decision === "approve" ? submission.note : "",
      );
    } else {
      formData.set(
        "reject_reason",
        submission?.decision === "reject" ? submission.reason : "",
      );
    }
    setRetryingId(resultItem.transactionId);
    const state = await bulkDecisionAction(INITIAL_QUEUE_ACTION_STATE, formData);
    setRetryingId(null);
    if (state.status === "done" && state.results?.[0] && decisionResult) {
      const updated = state.results[0];
      persistDecisionResult(
        {
          ...decisionResult,
          results: decisionResult.results.map((item) =>
            item.transactionId === updated.transactionId ? updated : item,
          ),
        },
        lastBulkSubmission,
      );
    }
  }

  const resultSummary = decisionResult
    ? summarizeBulkDecision(decisionResult.results)
    : null;

  return (
    <>
      {decisionResult && resultSummary ? (
        <div className="decision-result-area">
          <div className="banner banner-ok" role="status" aria-live="polite">
            {bulkResultBanner(decisionResult.results, decisionResult.decision)}
            <div className="banner-actions">
              <Link className="inline-link" href="/inventory">
                View inventory
              </Link>
              <Link className="inline-link" href="/inventory#movement-ledger">
                View stock ledger
              </Link>
            </div>
          </div>
          <section
            className="panel bulk-result-panel"
            aria-labelledby="bulk-result-title"
          >
            <div className="panel-head">
              <h2 className="panel-title" id="bulk-result-title">
                {decisionResult.scope === "bulk"
                  ? "Bulk decision result"
                  : "Decision result"}
              </h2>
              <span className="panel-aside">
                {resultSummary.succeeded}{" "}
                {decisionResult.decision === "approve" ? "approved" : "rejected"}{" "}
                · {resultSummary.failed} failed
              </span>
            </div>
            <div className="panel-body">
              <div className="result-list">
                {decisionResult.results.map((item) => {
                  const guidance = item.ok
                    ? null
                    : failureGuidance(item.errorCode);
                  const itemLabel = resultLabel(item);
                  return (
                    <div className="result-item" key={item.transactionId}>
                      <span
                        className={`result-icon ${
                          item.ok ? "" : "result-icon--fail"
                        }`}
                        aria-hidden="true"
                      >
                        {item.ok ? "✓" : "✕"}
                      </span>
                      <div className="result-main">
                        <strong>{itemLabel}</strong>
                        <span>
                          {[
                            item.movementSummary,
                            item.ticketCode,
                            item.location,
                          ]
                            .filter(Boolean)
                            .join(" · ") || item.transactionId.slice(0, 8)}
                        </span>
                        {!item.ok && item.message ? (
                          <span className="result-failure-reason">
                            {item.message}
                          </span>
                        ) : null}
                      </div>
                      <span className="result-status">
                        <StatusPill
                          status={
                            item.ok
                              ? item.decision === "approve"
                                ? "approved"
                                : "rejected"
                              : "failed"
                          }
                          label={
                            item.ok
                              ? item.decision === "approve"
                                ? "Approved"
                                : "Rejected"
                              : "Failed"
                          }
                        />
                        {!item.ok && guidance?.action === "retry" ? (
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={retryingId === item.transactionId}
                            onClick={() => void retryFailedItem(item)}
                          >
                            {retryingId === item.transactionId
                              ? "Retrying…"
                              : guidance.actionLabel}
                          </button>
                        ) : null}
                        {!item.ok &&
                        guidance?.action === "open" &&
                        guidance.actionLabel ? (
                          <Link
                            className="inline-link"
                            href={`/inventory/${item.transactionId}`}
                          >
                            {guidance.actionLabel}
                          </Link>
                        ) : null}
                        {!item.ok && guidance?.action === "refresh" ? (
                          <Link className="inline-link" href="/inventory">
                            {guidance.actionLabel}
                          </Link>
                        ) : null}
                      </span>
                    </div>
                  );
                })}
              </div>
              {resultSummary.failed > 0 ? (
                <div className="callout callout-warn">
                  <strong>If one item fails — the reason is always named</strong>
                  <p>
                    Failed items stay in the pending queue with that exact
                    reason. Approved or rejected items are not reversed.
                    Retry is offered only when retrying the same decision is
                    safe.
                  </p>
                </div>
              ) : null}
            </div>
          </section>
        </div>
      ) : null}

      {selectedItems.length > 0 ? (
        <div className="bulk-bar">
          <span className="bulk-count" aria-live="polite">
            <strong>{selectedItems.length}</strong> selected
            {approveBlockReason ? (
              <span className="bulk-note"> · {approveBlockReason}</span>
            ) : null}
          </span>
          <span className="bulk-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={Boolean(approveBlockReason)}
              aria-describedby={
                approveBlockReason ? "bulk-approve-block-reason" : undefined
              }
              title={
                approveBlockReason ??
                "Approve the selected eligible material movements"
              }
              onClick={openBulkApprove}
            >
              Approve selected ({selectedItems.length})
            </button>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={openBulkReject}
            >
              Reject selected ({selectedItems.length})
            </button>
            <button
              type="button"
              className="bulk-clear"
              onClick={clearSelection}
            >
              Clear selection
            </button>
          </span>
          {approveBlockReason ? (
            <span id="bulk-approve-block-reason" className="sr-only">
              {approveBlockReason}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="queue inventory-queue queue--pending">
        <div className="queue-head">
          <span className="row-check">
            <input
              ref={selectAllRef}
              type="checkbox"
              aria-label="Select all eligible pending movements"
              checked={allEligibleSelected}
              onChange={toggleSelectAll}
            />
          </span>
          <span>Material</span>
          <span>Ticket</span>
          <span>Movement</span>
          <span>Submitted by</span>
          <span>Age</span>
          <span>Status</span>
          <span>Actions</span>
        </div>
        {items.map((item) => {
          const actionState = rowActionState(item, currentUserId);
          const selected = selectedIds.includes(item.id);
          const materialName =
            item.material_name ?? item.material_code ?? "Material";
          return (
            <div
              key={item.id}
              className={`queue-row ${selected ? "is-selected" : ""}`}
            >
              <span className="row-check">
                <input
                  type="checkbox"
                  aria-label={`Select ${materialName}`}
                  checked={selected}
                  onChange={() => toggleSelected(item.id)}
                />
              </span>
              <span className="queue-centre">
                <Link className="queue-title" href={`/inventory/${item.id}`}>
                  {materialName}
                </Link>
                <span className="queue-sub">
                  {item.material_code ?? "—"}
                  {item.stock_location ? ` · ${item.stock_location}` : ""}
                  {item.count_code ? ` · Cycle count ${item.count_code}` : ""}
                </span>
              </span>
              <span className="queue-person">
                {item.ticket_code ?? "No ticket"}
              </span>
              <span className="queue-person">
                {movementQuantitySummary(
                  item.transaction_type,
                  item.quantity,
                  item.unit,
                )}
              </span>
              <span className="queue-person">
                {item.submitted_by_name ?? "Unknown"}
              </span>
              <span
                className={`queue-age ${
                  isPendingAged(item.created_at) ? "queue-age-old" : ""
                }`}
                title={
                  isPendingAged(item.created_at)
                    ? "Pending for more than 24 hours"
                    : undefined
                }
              >
                {relativeAge(item.created_at)}
              </span>
              <span className="queue-status">
                <StatusPill status={item.status} />
                {item.override_required ? (
                  <span className="queue-alert">
                    Override needed — open to approve
                  </span>
                ) : null}
                {item.no_approver_available ? (
                  <span className="queue-sub">
                    No other approver available — assign another inventory
                    approver
                  </span>
                ) : null}
              </span>
              <span className="row-actions">
                {actionState === "approve" ? (
                  <>
                    <button
                      type="button"
                      className="row-action"
                      onClick={() => openQuickApprove(item)}
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      className="row-action row-action-danger"
                      onClick={() => openQuickReject(item, "reject")}
                    >
                      Reject
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      className="row-action"
                      href={`/inventory/${item.id}`}
                    >
                      Open
                    </Link>
                    {actionState === "override" ? (
                      <button
                        type="button"
                        className="row-action row-action-danger"
                        onClick={() => openQuickReject(item, "reject")}
                      >
                        Reject
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="row-action row-action-danger"
                        onClick={() => openQuickReject(item, "withdraw")}
                      >
                        Withdraw
                      </button>
                    )}
                  </>
                )}
              </span>
            </div>
          );
        })}
      </div>

      {bulkDialog === "approve" ? (
        <dialog
          ref={bulkApproveRef}
          className="confirm-dialog inventory-modal-wide"
          aria-labelledby="bulk-approve-title"
          onClose={() => setBulkDialog(null)}
        >
          <h2 id="bulk-approve-title" className="confirm-dialog-title">
            Approve {selectedItems.length} selected material movement
            {selectedItems.length === 1 ? "" : "s"}?
          </h2>
          <div className="confirm-dialog-body">
            <p>
              Each movement is approved individually and checked against
              current stock. Stock changes only for the items that succeed.
            </p>
            <div className="bulk-items">
              {selectedItems.map((item) => (
                <div className="bulk-item" key={item.id}>
                  <span>
                    <strong>
                      {item.material_name ?? item.material_code ?? "Material"}
                    </strong>
                    <small>
                      {item.material_code ?? "—"} · {item.stock_location ?? "—"}
                    </small>
                  </span>
                  <span className="bulk-move">
                    {resultMovementSummary(item)}
                  </span>
                  <span className="bulk-ticket">
                    {item.ticket_code ?? "No ticket"}
                  </span>
                </div>
              ))}
            </div>
            <div className="field">
              <label htmlFor="bulk-approve-note">
                Approval note{" "}
                <span className="opt">(optional, applies to all selected)</span>
              </label>
              <textarea
                id="bulk-approve-note"
                rows={2}
                maxLength={2000}
                placeholder="What did you check against the stock figures?"
                value={bulkNote}
                onChange={(event) => {
                  setBulkNote(event.target.value);
                  setBulkNoteError(null);
                }}
                aria-invalid={Boolean(bulkNoteError)}
                aria-describedby={
                  bulkNoteError
                    ? "bulk-approve-note-error"
                    : "bulk-approve-note-hint"
                }
              />
              {bulkNoteError ? (
                <span
                  className="field-error"
                  id="bulk-approve-note-error"
                  role="alert"
                >
                  {bulkNoteError}
                </span>
              ) : (
                <span className="field-hint" id="bulk-approve-note-hint">
                  Optional, up to 2,000 characters per movement. Recorded on
                  each movement’s audit trail. Stock is re-checked per item.
                </span>
              )}
            </div>
            <div className="callout">
              <strong>
                If one item cannot be approved — the reason is always named
              </strong>
              <p>
                For example: “Not approved — stock changed since the queue
                loaded; approving would make projected stock negative (needs
                override).” That item stays in the queue with that reason and
                a safe next action — approved items are not reversed.
              </p>
            </div>
            {bulkSubmitError ? (
              <div className="banner banner-error" role="alert">
                {bulkSubmitError}
              </div>
            ) : null}
          </div>
          <div className="decision-actions confirm-dialog-actions">
            <button
              type="button"
              className="btn"
              onClick={closeBulkApprove}
              disabled={bulkPending}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void submitBulkApprove()}
              disabled={bulkPending}
            >
              {bulkPending
                ? "Approving…"
                : `Approve ${selectedItems.length} movement${
                    selectedItems.length === 1 ? "" : "s"
                  }`}
            </button>
          </div>
        </dialog>
      ) : null}

      {bulkDialog === "reject" ? (
        <dialog
          ref={bulkRejectRef}
          className="confirm-dialog inventory-modal-wide"
          aria-labelledby="bulk-reject-title"
          onClose={() => setBulkDialog(null)}
        >
          <h2 id="bulk-reject-title" className="confirm-dialog-title">
            Reject {selectedItems.length} selected material movement
            {selectedItems.length === 1 ? "" : "s"}?
          </h2>
          <div className="confirm-dialog-body">
            <p>
              Rejecting removes these proposals from the pending queue and{" "}
              <strong>does not change stock</strong>. The same reason is
              recorded against each selected movement.
            </p>
            <div className="bulk-items">
              {selectedItems.map((item) => (
                <div className="bulk-item" key={item.id}>
                  <span>
                    <strong>
                      {item.material_name ?? item.material_code ?? "Material"}
                    </strong>
                    <small>
                      {item.material_code ?? "—"} · {item.stock_location ?? "—"}
                    </small>
                  </span>
                  <span className="bulk-move">
                    {resultMovementSummary(item)}
                  </span>
                  <span className="bulk-ticket">
                    {item.ticket_code ?? "No ticket"}
                  </span>
                </div>
              ))}
            </div>
            <div className="field">
              <label htmlFor="bulk-reject-reason">
                Reason for rejection <span className="req">*</span>{" "}
                <span className="opt">
                  (10–500 characters, applies to all selected)
                </span>
              </label>
              <div className="chip-row">
                {REJECT_REASON_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`chip ${
                      bulkRejectReason === preset ? "chip-active" : ""
                    }`}
                    aria-pressed={bulkRejectReason === preset}
                    onClick={() => {
                      setBulkRejectReason(preset);
                      setBulkRejectError(null);
                    }}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                id="bulk-reject-reason"
                rows={2}
                maxLength={REJECT_REASON_MAX}
                placeholder="Explain why these movements are rejected."
                value={bulkRejectReason}
                onChange={(event) => {
                  setBulkRejectReason(event.target.value);
                  setBulkRejectError(null);
                }}
                aria-invalid={Boolean(bulkRejectError)}
                aria-describedby={
                  bulkRejectError
                    ? "bulk-reject-reason-error"
                    : "bulk-reject-reason-hint"
                }
              />
              {bulkRejectError ? (
                <span
                  className="field-error"
                  id="bulk-reject-reason-error"
                  role="alert"
                >
                  {bulkRejectError}
                </span>
              ) : (
                <span className="field-hint" id="bulk-reject-reason-hint">
                  Required; 10–500 characters. Recorded against each selected
                  movement. {bulkRejectReason.trim().length}/
                  {REJECT_REASON_MAX}
                </span>
              )}
            </div>
            <div className="callout">
              <strong>Need different reasons?</strong>
              <p>
                Reject each row individually from its row action, or open the
                movement to give a specific reason and note.
              </p>
            </div>
            {bulkSubmitError ? (
              <div className="banner banner-error" role="alert">
                {bulkSubmitError}
              </div>
            ) : null}
          </div>
          <div className="decision-actions confirm-dialog-actions">
            <button
              type="button"
              className="btn"
              onClick={closeBulkReject}
              disabled={bulkPending}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger-solid"
              onClick={() => void submitBulkReject()}
              disabled={bulkPending}
            >
              {bulkPending
                ? "Rejecting…"
                : `Confirm reject ${selectedItems.length} movement${
                    selectedItems.length === 1 ? "" : "s"
                  }`}
            </button>
          </div>
        </dialog>
      ) : null}

      {quickApproveItem ? (
        <dialog
          ref={quickApproveRef}
          className="confirm-dialog"
          aria-labelledby="quick-approve-title"
          onClose={() => setQuickApproveItem(null)}
        >
          <h2 id="quick-approve-title" className="confirm-dialog-title">
            Approve this material movement?
          </h2>
          <div className="confirm-dialog-body">
            <dl className="kv one-col kv-small">
              <div>
                <dt>Material</dt>
                <dd>
                  {quickApproveItem.material_name ??
                    quickApproveItem.material_code ??
                    "Material"}
                  {quickApproveItem.material_code
                    ? ` (${quickApproveItem.material_code})`
                    : ""}
                </dd>
              </div>
              <div>
                <dt>Movement</dt>
                <dd>
                  {movementQuantitySummary(
                    quickApproveItem.transaction_type,
                    quickApproveItem.quantity,
                    quickApproveItem.unit,
                  )}
                  {quickApproveItem.ticket_code
                    ? ` · ${quickApproveItem.ticket_code}`
                    : ""}
                </dd>
              </div>
              {quickContext ? (
                <div>
                  <dt>Location</dt>
                  <dd>
                    {quickContext.locationCode} · {quickContext.locationName}
                  </dd>
                </div>
              ) : null}
            </dl>
            {quickContextLoading ? (
              <p role="status">Loading stock impact…</p>
            ) : quickContextError ? (
              <div className="banner banner-error" role="alert">
                {quickContextError}
                <div className="decision-actions" style={{ marginTop: "8px" }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => void loadQuickContext(quickApproveItem)}
                  >
                    Retry
                  </button>
                  <Link
                    className="inline-link"
                    href={`/inventory/${quickApproveItem.id}`}
                  >
                    Open movement
                  </Link>
                </div>
              </div>
            ) : quickContext ? (
              <>
                <div
                  className={`stock-inline ${
                    quickContext.projected < 0 ? "stock-inline--negative" : ""
                  }`}
                >
                  {quickContext.projected < 0 ? (
                    <span aria-hidden="true">▲ </span>
                  ) : null}
                  <span>
                    Stock impact: {formatApprovalStockImpact(quickContext)}
                  </span>
                </div>
                <p className="field-hint">
                  Figures refreshed {formatDateTime(quickContext.fetchedAt)} ·
                  re-checked when you approve.
                </p>
                {quickContext.projected < 0 ? (
                  <div className="banner banner-warn" role="status">
                    <strong>
                      Approving would take stock below zero.
                    </strong>{" "}
                    Open the movement to review the negative-stock override or
                    adjust stock. Negative-stock override always needs
                    individual review.
                  </div>
                ) : null}
                <div className="field">
                  <label htmlFor="quick-approve-note">
                    Approval note <span className="opt">(optional)</span>
                  </label>
                  <textarea
                    id="quick-approve-note"
                    rows={2}
                    maxLength={2000}
                    placeholder="What did you check against the stock figures?"
                    value={quickNote}
                    onChange={(event) => {
                      setQuickNote(event.target.value);
                      setQuickNoteError(null);
                    }}
                    aria-invalid={Boolean(quickNoteError)}
                    aria-describedby={
                      quickNoteError
                        ? "quick-approve-note-error"
                        : "quick-approve-note-hint"
                    }
                  />
                  {quickNoteError ? (
                    <span
                      className="field-error"
                      id="quick-approve-note-error"
                      role="alert"
                    >
                      {quickNoteError}
                    </span>
                  ) : (
                    <span className="field-hint" id="quick-approve-note-hint">
                      Optional, up to 2,000 characters. Recorded on the audit
                      trail.
                    </span>
                  )}
                </div>
                <p className="field-hint">
                  Need to check the material slip or approve a negative-stock
                  override? Open the movement instead — overrides always need
                  individual review.
                </p>
              </>
            ) : null}
            {quickSubmitError ? (
              <div className="banner banner-error" role="alert">
                {quickSubmitError}
              </div>
            ) : null}
          </div>
          <div className="decision-actions confirm-dialog-actions">
            <button
              type="button"
              className="btn"
              onClick={closeQuickApprove}
              disabled={quickPending}
            >
              Cancel
            </button>
            <Link
              className="btn"
              href={`/inventory/${quickApproveItem.id}`}
            >
              Open movement
            </Link>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void submitQuickApprove()}
              disabled={
                quickPending ||
                quickContextLoading ||
                !quickContext ||
                quickContext.projected < 0
              }
            >
              {quickPending ? "Approving…" : "Approve movement"}
            </button>
          </div>
        </dialog>
      ) : null}

      {quickReject ? (
        <dialog
          ref={quickRejectRef}
          className="confirm-dialog"
          aria-labelledby="quick-reject-title"
          onClose={() => setQuickReject(null)}
        >
          <h2 id="quick-reject-title" className="confirm-dialog-title">
            {quickReject.mode === "withdraw"
              ? "Withdraw this material movement?"
              : "Reject this material movement?"}
          </h2>
          <div className="confirm-dialog-body">
            <p>
              {quickReject.mode === "withdraw"
                ? "Withdrawing removes this proposal from the pending queue and "
                : "Rejecting removes this proposal from the pending queue and "}
              <strong>does not change stock</strong>.
            </p>
            <dl className="kv one-col kv-small">
              <div>
                <dt>Material</dt>
                <dd>
                  {quickReject.item.material_name ??
                    quickReject.item.material_code ??
                    "Material"}
                  {quickReject.item.material_code
                    ? ` (${quickReject.item.material_code})`
                    : ""}
                </dd>
              </div>
              <div>
                <dt>Movement</dt>
                <dd>
                  {movementQuantitySummary(
                    quickReject.item.transaction_type,
                    quickReject.item.quantity,
                    quickReject.item.unit,
                  )}
                  {quickReject.item.ticket_code
                    ? ` · ${quickReject.item.ticket_code}`
                    : ""}
                </dd>
              </div>
            </dl>
            <div className="field">
              <label htmlFor="queue-reject-reason">
                {quickReject.mode === "withdraw"
                  ? "Reason for withdrawing (required, 10–500 characters)"
                  : "Reason for rejection (required, 10–500 characters)"}
              </label>
              <div className="chip-row">
                {REJECT_REASON_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`chip ${
                      quickRejectReason === preset ? "chip-active" : ""
                    }`}
                    aria-pressed={quickRejectReason === preset}
                    onClick={() => {
                      setQuickRejectReason(preset);
                      setQuickRejectError(null);
                    }}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                ref={quickRejectReasonRef}
                id="queue-reject-reason"
                rows={2}
                maxLength={REJECT_REASON_MAX}
                placeholder="Explain why this movement is rejected."
                value={quickRejectReason}
                onChange={(event) => {
                  setQuickRejectReason(event.target.value);
                  setQuickRejectError(null);
                }}
                aria-invalid={Boolean(quickRejectError)}
                aria-describedby={
                  quickRejectError
                    ? "queue-reject-reason-error"
                    : "queue-reject-reason-hint"
                }
              />
              {quickRejectError ? (
                <span
                  className="field-error"
                  id="queue-reject-reason-error"
                  role="alert"
                >
                  {quickRejectError}
                </span>
              ) : (
                <span className="field-hint" id="queue-reject-reason-hint">
                  Required to reject or withdraw this proposal; 10–500
                  characters. {quickRejectReason.trim().length}/
                  {REJECT_REASON_MAX}
                </span>
              )}
            </div>
            <p className="field-hint">
              The submitter sees this reason on the ticket and can correct the
              entry.
            </p>
            {quickRejectSubmitError ? (
              <div className="banner banner-error" role="alert">
                {quickRejectSubmitError}
              </div>
            ) : null}
          </div>
          <div className="decision-actions confirm-dialog-actions">
            <button
              type="button"
              className="btn"
              onClick={closeQuickReject}
              disabled={quickRejectPending}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger-solid"
              onClick={() => void submitQuickReject()}
              disabled={quickRejectPending}
            >
              {quickRejectPending
                ? "Saving…"
                : quickReject.mode === "withdraw"
                  ? "Confirm withdraw"
                  : "Confirm reject"}
            </button>
          </div>
        </dialog>
      ) : null}
    </>
  );
}

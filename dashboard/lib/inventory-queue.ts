// Flow 01: pure helpers for the pending material movement queue, bulk/quick
// decisions and per-item partial-failure guidance. No backend assumptions
// beyond MaterialTxnOut / existing single decision endpoint error codes.

import type { MaterialTransaction } from "@/domain/types";
import { movementQuantitySummary } from "./stock-movement";

export interface BulkDecisionResultItem {
  transactionId: string;
  decision: "approve" | "reject";
  ok: boolean;
  errorCode?: string | null;
  message?: string | null;
  materialName?: string | null;
  materialCode?: string | null;
  movementSummary?: string | null;
  ticketCode?: string | null;
  location?: string | null;
}

export interface QueueActionState {
  status: "idle" | "done" | "error";
  message?: string | null;
  errorCode?: string | null;
  field?: "approval_note" | "reject_reason" | "override_reason" | "form" | null;
  result?: BulkDecisionResultItem | null;
  results?: BulkDecisionResultItem[];
  decision?: "approve" | "reject" | null;
}

export const INITIAL_QUEUE_ACTION_STATE: QueueActionState = { status: "idle" };

export interface ApprovalStockContext {
  materialLabel: string;
  materialCode: string;
  locationCode: string;
  locationName: string;
  unit: string;
  onHand: number;
  signedQuantity: number;
  projected: number;
  minimum: number | null;
  minimumSource: string;
  fetchedAt: string;
}

export type ApprovalStockContextResult =
  | { ok: true; context: ApprovalStockContext }
  | { ok: false; message: string };

export function isSelfSubmitted(
  item: Pick<MaterialTransaction, "submitted_by">,
  currentUserId: string | null | undefined,
): boolean {
  return Boolean(
    currentUserId && item.submitted_by && item.submitted_by === currentUserId,
  );
}

export function isBulkApproveEligible(
  item: Pick<
    MaterialTransaction,
    "status" | "override_required" | "submitted_by"
  >,
  currentUserId: string | null | undefined,
): boolean {
  return (
    item.status === "proposed" &&
    !item.override_required &&
    !isSelfSubmitted(item, currentUserId)
  );
}

export function canQuickApprove(
  item: Pick<
    MaterialTransaction,
    "status" | "override_required" | "submitted_by"
  >,
  currentUserId: string | null | undefined,
): boolean {
  return isBulkApproveEligible(item, currentUserId);
}

export type RowActionState = "approve" | "override" | "self";

export function rowActionState(
  item: Pick<MaterialTransaction, "override_required" | "submitted_by">,
  currentUserId: string | null | undefined,
): RowActionState {
  if (isSelfSubmitted(item, currentUserId)) return "self";
  if (item.override_required) return "override";
  return "approve";
}

export function selectAllEligibleIds(
  items: Array<
    Pick<MaterialTransaction, "id" | "status" | "override_required" | "submitted_by">
  >,
  currentUserId: string | null | undefined,
): string[] {
  return items
    .filter((item) => isBulkApproveEligible(item, currentUserId))
    .map((item) => item.id);
}

export function bulkApproveBlockReason(
  selectedItems: Array<
    Pick<MaterialTransaction, "status" | "override_required" | "submitted_by">
  >,
  currentUserId: string | null | undefined,
): string | null {
  const overrideCount = selectedItems.filter(
    (item) => item.override_required,
  ).length;
  const selfCount = selectedItems.filter((item) =>
    isSelfSubmitted(item, currentUserId),
  ).length;
  const parts: string[] = [];
  if (overrideCount > 0) {
    parts.push(
      `${overrideCount} needs override — open individually to approve`,
    );
  }
  if (selfCount > 0) {
    parts.push(
      `${selfCount} submitted by you — open individually to withdraw`,
    );
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function pruneSelectedIds(
  selected: Iterable<string>,
  items: Array<Pick<MaterialTransaction, "id">>,
): string[] {
  const existing = new Set(items.map((item) => item.id));
  return Array.from(new Set(selected)).filter((id) => existing.has(id));
}

export function summarizeBulkDecision(
  results: BulkDecisionResultItem[],
): { total: number; succeeded: number; failed: number } {
  const succeeded = results.filter((result) => result.ok).length;
  return {
    total: results.length,
    succeeded,
    failed: results.length - succeeded,
  };
}

export function bulkResultBanner(
  results: BulkDecisionResultItem[],
  decision: "approve" | "reject",
): string {
  const { total, succeeded, failed } = summarizeBulkDecision(results);
  const noun = `material movement${total === 1 ? "" : "s"}`;
  if (failed > 0) {
    return decision === "approve"
      ? `${succeeded} of ${total} ${noun} approved; ${failed} failed — see item details below.`
      : `${succeeded} of ${total} ${noun} rejected; ${failed} failed — see item details below.`;
  }
  return decision === "approve"
    ? `${succeeded} of ${total} ${noun} approved. Stock updated and recorded in history.`
    : `${succeeded} of ${total} ${noun} rejected. Stock unchanged.`;
}

export function isRetryableDecisionError(errorCode: string | null | undefined): boolean {
  return errorCode === "UNKNOWN";
}

export interface FailureGuidance {
  retryable: boolean;
  action: "retry" | "open" | "refresh" | "material" | null;
  actionLabel: string | null;
}

export function failureGuidance(
  errorCode: string | null | undefined,
): FailureGuidance {
  switch (errorCode) {
    case "UNKNOWN":
      return { retryable: true, action: "retry", actionLabel: "Retry" };
    case "STOCK_CHANGED":
      return { retryable: false, action: "open", actionLabel: "Open movement" };
    case "NEGATIVE_STOCK_BLOCKED":
      return { retryable: false, action: "open", actionLabel: "Open for override" };
    case "SELF_APPROVAL_FORBIDDEN":
      return { retryable: false, action: "open", actionLabel: "Open movement" };
    case "INVENTORY_TXN_ALREADY_DECIDED":
      return { retryable: false, action: "refresh", actionLabel: "Refresh queue" };
    case "MATERIAL_INACTIVE":
      return { retryable: false, action: "open", actionLabel: "Open movement" };
    default:
      return { retryable: false, action: "open", actionLabel: "Open movement" };
  }
}

export function resultMovementSummary(item: {
  transaction_type: string;
  quantity: number;
  unit: string;
}): string {
  return movementQuantitySummary(
    item.transaction_type,
    item.quantity,
    item.unit,
  );
}

export function formatApprovalStockImpact(
  context: ApprovalStockContext,
): string {
  const minimum =
    context.minimum === null || context.minimum === undefined
      ? "no minimum set"
      : `minimum ${context.minimum} ${context.unit}`;
  return `On hand ${context.onHand} ${context.unit} → Projected after approval ${context.projected} ${context.unit} (${minimum})`;
}

export function resultDisplayFromTransaction(
  item: Pick<
    MaterialTransaction,
    | "material_name"
    | "material_code"
    | "transaction_type"
    | "quantity"
    | "unit"
    | "ticket_code"
    | "stock_location"
  >,
) {
  return {
    materialName: item.material_name ?? item.material_code ?? "Material",
    materialCode: item.material_code ?? null,
    movementSummary: resultMovementSummary(item),
    ticketCode: item.ticket_code ?? null,
    location: item.stock_location ?? null,
  };
}

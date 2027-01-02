"use server";

import { revalidatePath } from "next/cache";

import { ApiError, apiGet, apiPost } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import type {
  AvailabilityList,
  MaterialTransaction,
} from "@/domain/types";
import {
  decisionErrorMapping,
  validateApprovalNote,
  validateRejectReason,
} from "@/lib/material-decision";
import {
  isSelfSubmitted,
  resultDisplayFromTransaction,
  type ApprovalStockContextResult,
  type BulkDecisionResultItem,
  type QueueActionState,
} from "@/lib/inventory-queue";
import {
  projectedStockOnHand,
  signedTransactionQuantity,
} from "@/lib/stock-movement";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const UNKNOWN_MESSAGE =
  "The decision could not be saved. Check your connection and try again.";

function parseTransactionIds(raw: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const ids = parsed
    .map((value) => (typeof value === "string" ? value.trim() : ""))
    .filter((value) => UUID_PATTERN.test(value));
  if (ids.length !== parsed.length || ids.length === 0 || ids.length > 100) {
    return [];
  }
  return Array.from(new Set(ids));
}

function errorResult(
  transactionId: string,
  decision: "approve" | "reject",
  error: unknown,
  fetched?: MaterialTransaction | null,
): BulkDecisionResultItem {
  const display = fetched ? resultDisplayFromTransaction(fetched) : {};
  if (error instanceof ApiError) {
    const mapping = decisionErrorMapping({
      code: error.code,
      message: error.message,
      fields: error.fields,
    });
    return {
      transactionId,
      decision,
      ok: false,
      errorCode: mapping.errorCode,
      message: mapping.message,
      ...display,
    };
  }
  return {
    transactionId,
    decision,
    ok: false,
    errorCode: "UNKNOWN",
    message: UNKNOWN_MESSAGE,
    ...display,
  };
}

export async function queueDecisionAction(
  _previousState: QueueActionState,
  formData: FormData,
): Promise<QueueActionState> {
  const session = await requireRole(INVENTORY_ROLES);
  const transactionId = String(formData.get("transactionId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  if (
    !UUID_PATTERN.test(transactionId) ||
    !["approve", "reject"].includes(decision)
  ) {
    return {
      status: "error",
      field: "form",
      errorCode: "VALIDATION_FAILED",
      message: "The decision was not valid. Refresh the queue and try again.",
    };
  }
  const typedDecision = decision as "approve" | "reject";

  let comment: string | null = null;
  if (typedDecision === "reject") {
    const raw = String(
      formData.get("reject_reason") ?? formData.get("comment") ?? "",
    );
    const validation = validateRejectReason(raw);
    if (!validation.ok) {
      return {
        status: "error",
        field: "reject_reason",
        errorCode: "REJECT_REASON_REQUIRED",
        message:
          validation.error ??
          "Add a reason for rejecting (10–500 characters).",
      };
    }
    comment = validation.value;
  } else {
    const raw = String(
      formData.get("approval_note") ?? formData.get("comment") ?? "",
    );
    const validation = validateApprovalNote(raw);
    if (!validation.ok) {
      return {
        status: "error",
        field: "approval_note",
        errorCode: "VALIDATION_FAILED",
        message: validation.error ?? "Check the approval note.",
      };
    }
    comment = validation.value || null;
  }

  let expectedProjected: number | null = null;
  if (typedDecision === "approve") {
    const rawExpected = String(formData.get("expected_projected") ?? "").trim();
    if (rawExpected) {
      const parsed = Number(rawExpected);
      if (!Number.isFinite(parsed)) {
        return {
          status: "error",
          field: "form",
          errorCode: "STOCK_CHANGED",
          message:
            "Stock changed since the preview was shown. Refresh the figures and review again.",
        };
      }
      expectedProjected = parsed;
    }
  }

  try {
    const result = await apiPost<MaterialTransaction>(
      `/v1/inventory/transactions/${transactionId}/decision`,
      {
        decision: typedDecision,
        comment,
        reviewer_phone: session.phone,
        allow_negative: false,
        override_reason: null,
        expected_projected: expectedProjected,
      },
      session.phone,
      crypto.randomUUID(),
    );
    revalidatePath("/inventory");
    revalidatePath(`/inventory/${transactionId}`);
    return {
      status: "done",
      decision: typedDecision,
      result: {
        transactionId,
        decision: typedDecision,
        ok: true,
        ...resultDisplayFromTransaction(result),
      },
    };
  } catch (error) {
    if (error instanceof ApiError) {
      const mapping = decisionErrorMapping({
        code: error.code,
        message: error.message,
        fields: error.fields,
      });
      return {
        status: "error",
        errorCode: mapping.errorCode,
        field:
          mapping.errorCode === "REJECT_REASON_REQUIRED"
            ? "reject_reason"
            : "form",
        message: mapping.message,
      };
    }
    return {
      status: "error",
      errorCode: "UNKNOWN",
      field: "form",
      message: UNKNOWN_MESSAGE,
    };
  }
}

export async function bulkDecisionAction(
  _previousState: QueueActionState,
  formData: FormData,
): Promise<QueueActionState> {
  const session = await requireRole(INVENTORY_ROLES);
  const decision = String(formData.get("decision") ?? "").trim();
  if (!["approve", "reject"].includes(decision)) {
    return {
      status: "error",
      field: "form",
      errorCode: "VALIDATION_FAILED",
      message: "The decision was not valid. Refresh the queue and try again.",
    };
  }
  const typedDecision = decision as "approve" | "reject";
  const transactionIds = parseTransactionIds(
    String(formData.get("transaction_ids") ?? ""),
  );
  if (transactionIds.length === 0) {
    return {
      status: "error",
      field: "form",
      errorCode: "VALIDATION_FAILED",
      message: "Select at least one pending material movement.",
    };
  }

  let comment: string | null = null;
  if (typedDecision === "reject") {
    const raw = String(formData.get("reject_reason") ?? "");
    const validation = validateRejectReason(raw);
    if (!validation.ok) {
      return {
        status: "error",
        field: "reject_reason",
        errorCode: "REJECT_REASON_REQUIRED",
        message:
          validation.error ??
          "Add a reason for rejecting (10–500 characters).",
      };
    }
    comment = validation.value;
  } else {
    const raw = String(formData.get("approval_note") ?? "");
    const validation = validateApprovalNote(raw);
    if (!validation.ok) {
      return {
        status: "error",
        field: "approval_note",
        errorCode: "VALIDATION_FAILED",
        message: validation.error ?? "Check the approval note.",
      };
    }
    comment = validation.value || null;
  }

  const results: BulkDecisionResultItem[] = [];
  for (const transactionId of transactionIds) {
    let fetched: MaterialTransaction | null = null;
    try {
      fetched = await apiGet<MaterialTransaction>(
        `/v1/inventory/transactions/${transactionId}`,
        session.phone,
      );
      if (fetched.status !== "proposed") {
        results.push({
          transactionId,
          decision: typedDecision,
          ok: false,
          errorCode: "INVENTORY_TXN_ALREADY_DECIDED",
          message: decisionErrorMapping({
            code: "INVENTORY_TXN_ALREADY_DECIDED",
          }).message,
          ...resultDisplayFromTransaction(fetched),
        });
        continue;
      }
      if (typedDecision === "approve") {
        if (isSelfSubmitted(fetched, session.userId)) {
          results.push({
            transactionId,
            decision: typedDecision,
            ok: false,
            errorCode: "SELF_APPROVAL_FORBIDDEN",
            message: decisionErrorMapping({
              code: "SELF_APPROVAL_FORBIDDEN",
            }).message,
            ...resultDisplayFromTransaction(fetched),
          });
          continue;
        }
        if (fetched.override_required) {
          results.push({
            transactionId,
            decision: typedDecision,
            ok: false,
            errorCode: "NEGATIVE_STOCK_BLOCKED",
            message:
              "Not approved — this movement needs a negative-stock override. Open it individually to approve.",
            ...resultDisplayFromTransaction(fetched),
          });
          continue;
        }
      }

      const response = await apiPost<MaterialTransaction>(
        `/v1/inventory/transactions/${transactionId}/decision`,
        {
          decision: typedDecision,
          comment,
          reviewer_phone: session.phone,
          allow_negative: false,
          override_reason: null,
        },
        session.phone,
        crypto.randomUUID(),
      );
      results.push({
        transactionId,
        decision: typedDecision,
        ok: true,
        ...resultDisplayFromTransaction(response),
      });
    } catch (error) {
      results.push(
        errorResult(transactionId, typedDecision, error, fetched),
      );
    }
  }
  revalidatePath("/inventory");
  return {
    status: "done",
    decision: typedDecision,
    results,
  };
}

export async function getApprovalStockContextAction(
  transactionId: string,
): Promise<ApprovalStockContextResult> {
  const session = await requireRole(INVENTORY_ROLES);
  if (!UUID_PATTERN.test(transactionId)) {
    return {
      ok: false,
      message: "Stock impact could not be loaded. Open the movement to review current stock.",
    };
  }
  try {
    const item = await apiGet<MaterialTransaction>(
      `/v1/inventory/transactions/${transactionId}`,
      session.phone,
    );
    const query = new URLSearchParams({
      material_id: item.material_id,
      limit: "50",
      include_inactive: "true",
    });
    if (item.location_id) query.set("location_id", item.location_id);
    const availability = await apiGet<AvailabilityList>(
      `/v1/inventory/availability?${query.toString()}`,
      session.phone,
    );
    const row = item.location_id
      ? availability.items.find((entry) => entry.location_id === item.location_id)
      : (availability.items.find(
          (entry) => entry.location_code === (item.stock_location ?? ""),
        ) ?? availability.items[0]);
    if (!row) {
      return {
        ok: false,
        message:
          "Current stock figures are unavailable for this movement's location. Open the movement to review.",
      };
    }
    const signedQuantity = signedTransactionQuantity(
      item.transaction_type,
      item.quantity,
    );
    const projected = projectedStockOnHand(row.on_hand, signedQuantity);
    const minimum =
      row.effective_minimum ?? row.minimum_level ?? null;
    return {
      ok: true,
      context: {
        materialLabel: item.material_name ?? item.material_code ?? "Material",
        materialCode: item.material_code ?? "",
        locationCode: row.location_code,
        locationName: row.location_name,
        unit: row.unit,
        onHand: row.on_hand,
        signedQuantity,
        projected,
        minimum,
        minimumSource: row.minimum_source ?? "none",
        fetchedAt: new Date().toISOString(),
      },
    };
  } catch {
    return {
      ok: false,
      message:
        "Stock impact could not be loaded. Open the movement to review current stock.",
    };
  }
}

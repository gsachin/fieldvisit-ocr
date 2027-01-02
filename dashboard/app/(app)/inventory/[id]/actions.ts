"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import type { MaterialTransaction } from "@/domain/types";
import {
  decisionErrorMapping,
  validateApprovalNote,
  validateOverrideReason,
  validateRejectReason,
  type DecisionActionState,
} from "@/lib/material-decision";

function errorState(
  message: string,
  errorCode: string,
  field: DecisionActionState["field"],
): DecisionActionState {
  return { status: "error", message, errorCode, field };
}

export async function decideMaterialAction(
  _previousState: DecisionActionState,
  formData: FormData,
): Promise<DecisionActionState> {
  const session = await requireRole(INVENTORY_ROLES);
  const transactionId = String(formData.get("transactionId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();

  if (!transactionId || !["approve", "reject"].includes(decision)) {
    return errorState(
      "The decision was not valid. Refresh the movement and try again.",
      "VALIDATION_FAILED",
      "form",
    );
  }

  let comment: string | null;
  if (decision === "reject") {
    const raw = String(
      formData.get("reject_reason") ?? formData.get("comment") ?? "",
    );
    const validation = validateRejectReason(raw);
    if (!validation.ok) {
      return errorState(
        validation.error ?? "Add a reason for rejecting (10–500 characters).",
        "REJECT_REASON_REQUIRED",
        "reject_reason",
      );
    }
    comment = validation.value;
  } else {
    const raw = String(
      formData.get("approval_note") ?? formData.get("comment") ?? "",
    );
    const validation = validateApprovalNote(raw);
    if (!validation.ok) {
      return errorState(
        validation.error ?? "Check the approval note.",
        "VALIDATION_FAILED",
        "approval_note",
      );
    }
    comment = validation.value || null;
  }

  const allowNegative =
    decision === "approve" &&
    String(formData.get("allow_negative") ?? "") === "on";
  let overrideReason: string | null = null;
  if (allowNegative) {
    const rawOverride = String(formData.get("override_reason") ?? "");
    const validation = validateOverrideReason(rawOverride);
    if (!validation.ok) {
      return errorState(
        validation.error ??
          "Add an override reason (10–500 characters) explaining why stock may go below zero.",
        "VALIDATION_FAILED",
        "override_reason",
      );
    }
    overrideReason = validation.value;
  }
  let expectedProjected: number | null = null;
  if (decision === "approve") {
    const rawExpected = String(formData.get("expected_projected") ?? "").trim();
    if (rawExpected) {
      const parsed = Number(rawExpected);
      if (!Number.isFinite(parsed)) {
        return errorState(
          "Stock changed since the preview was shown. Refresh the figures and review again.",
          "STOCK_CHANGED",
          "form",
        );
      }
      expectedProjected = parsed;
    }
  }

  try {
    await apiPost<MaterialTransaction>(
      `/v1/inventory/transactions/${transactionId}/decision`,
      {
        decision,
        comment,
        reviewer_phone: session.phone,
        allow_negative: allowNegative,
        override_reason: overrideReason,
        expected_projected: expectedProjected,
      },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    if (error instanceof ApiError) {
      const mapping = decisionErrorMapping({
        code: error.code,
        message: error.message,
        fields: error.fields,
      });
      const field: DecisionActionState["field"] =
        mapping.errorCode === "REJECT_REASON_REQUIRED"
          ? "reject_reason"
          : mapping.errorCode === "VALIDATION_FAILED" &&
              error.fields?.[0]?.field === "override_reason"
            ? "override_reason"
            : "form";
      return errorState(mapping.message, mapping.errorCode, field);
    }
    return errorState(
      "The decision could not be saved. Check your connection and try again.",
      "UNKNOWN",
      "form",
    );
  }

  revalidatePath("/inventory");
  revalidatePath(`/inventory/${transactionId}`);
  const successQuery = new URLSearchParams({ decided: decision });
  if (allowNegative) {
    successQuery.set("override", "1");
  }
  redirect(`/inventory/${transactionId}?${successQuery.toString()}`);
}

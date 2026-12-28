"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import { COMMERCIAL_ROLES, requireRole } from "@/infrastructure/auth";
import {
  APPROVAL_ERROR_MESSAGES,
  INITIAL_APPROVAL_ACTION_STATE,
  validateApprovalReason,
  type ApprovalActionState,
} from "@/lib/commercial-approvals";

/**
 * G12 / RM-028, RM-045: decide a commercial approval step with inline
 * validation, field errors, request reference and preserved input.
 */
export async function decideCommercialApprovalAction(
  _previousState: ApprovalActionState,
  formData: FormData,
): Promise<ApprovalActionState> {
  const session = await requireRole(COMMERCIAL_ROLES);
  const decisionId = String(formData.get("decisionId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const entityLabel = String(formData.get("entityLabel") ?? "").trim();
  const idempotencyKey =
    String(formData.get("idempotencyKey") ?? "").trim() || crypto.randomUUID();

  if (!decisionId || (decision !== "approved" && decision !== "rejected")) {
    return {
      ...INITIAL_APPROVAL_ACTION_STATE,
      error: "The decision was not valid.",
      code: "VALIDATION_FAILED",
    };
  }
  const reasonError = validateApprovalReason(decision, reason);
  if (reasonError) {
    return {
      ...INITIAL_APPROVAL_ACTION_STATE,
      error: reasonError,
      fieldErrors: { reason: reasonError },
      code: "VALIDATION_FAILED",
    };
  }
  if (idempotencyKey.length > 128) {
    return {
      ...INITIAL_APPROVAL_ACTION_STATE,
      error: "The form key was too long. Reload the inbox and try again.",
      code: "VALIDATION_FAILED",
    };
  }

  try {
    await apiPost(
      `/v1/approval-decisions/${encodeURIComponent(decisionId)}/decision`,
      { decision, reason: reason || null },
      session.phone,
      idempotencyKey,
    );
  } catch (error) {
    if (error instanceof ApiError) {
      const fieldErrors: Record<string, string> = {};
      for (const field of error.fields ?? []) {
        const key = field.field.split(".").pop() ?? field.field;
        fieldErrors[key] = field.message;
      }
      const message =
        error.code === "VALIDATION_FAILED"
          ? error.fields?.[0]?.message ?? error.message
          : (APPROVAL_ERROR_MESSAGES[error.code] ??
            (error.message || "The decision could not be saved."));
      return {
        ...INITIAL_APPROVAL_ACTION_STATE,
        error: message,
        fieldErrors,
        code: error.code,
        requestId: error.requestId,
      };
    }
    return {
      ...INITIAL_APPROVAL_ACTION_STATE,
      error: "The decision was not saved. Check your connection and try again.",
      code: "UNKNOWN",
    };
  }

  revalidatePath("/commercial/approvals");
  revalidatePath("/commercial");
  const doc = entityLabel.slice(0, 120);
  const query = new URLSearchParams({ decided: decision });
  if (doc) query.set("doc", doc);
  redirect(`/commercial/approvals?${query.toString()}`);
}

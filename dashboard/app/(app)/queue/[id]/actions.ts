"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import { APPROVER_ROLES, requireRole } from "@/infrastructure/auth";
import type { DecisionResponse } from "@/domain/types";
import {
  INITIAL_DECISION_STATE,
  isQueueDecision,
  queueDecisionRedirect,
  type DecisionActionState,
} from "@/lib/queue";

/**
 * G09 / MDA-075/077/096/100: decide a change request from the detail page.
 * Validation/API failures are returned as action state (preserving the typed
 * reviewer note in the client form) instead of redirecting; success returns
 * to the caller's validated queue context with the named outcome banner.
 */
export async function decideAction(
  _previousState: DecisionActionState,
  formData: FormData,
): Promise<DecisionActionState> {
  const session = await requireRole(APPROVER_ROLES);
  const requestId = String(formData.get("requestId") ?? "").trim();
  const decisionRaw = String(formData.get("decision") ?? "").trim();
  const comment = String(formData.get("comment") ?? "").trim();
  const returnTo = String(formData.get("returnTo") ?? "");
  const duplicateCentreId =
    String(formData.get("duplicateCentreId") ?? "").trim() || null;
  const duplicateAcknowledged =
    formData.get("duplicateAcknowledged") === "true";
  const idempotencyKey =
    String(formData.get("idempotencyKey") ?? "").trim() || crypto.randomUUID();

  if (!requestId || !isQueueDecision(decisionRaw)) {
    return {
      ...INITIAL_DECISION_STATE,
      error: "The decision was not valid.",
      code: "VALIDATION_FAILED",
    };
  }
  if (
    ["return", "reject", "reject_duplicate"].includes(decisionRaw) &&
    !comment
  ) {
    const message =
      decisionRaw === "return"
        ? "Add a note explaining what needs correction."
        : decisionRaw === "reject"
          ? "Add a note explaining why the request is rejected."
          : "Add a note explaining which existing centre this duplicates.";
    return {
      ...INITIAL_DECISION_STATE,
      error: message,
      fieldErrors: { comment: message },
      code: "VALIDATION_FAILED",
    };
  }
  if (
    ["link_duplicate", "reject_duplicate"].includes(decisionRaw) &&
    !duplicateCentreId
  ) {
    return {
      ...INITIAL_DECISION_STATE,
      error: "Choose the existing centre this request duplicates.",
      fieldErrors: {
        duplicate_centre_id: "Choose an existing centre.",
      },
      code: "VALIDATION_FAILED",
    };
  }
  if (idempotencyKey.length > 128) {
    return {
      ...INITIAL_DECISION_STATE,
      error: "The form key was too long. Reload the form and try again.",
      code: "VALIDATION_FAILED",
    };
  }

  try {
    await apiPost<DecisionResponse>(
      `/v1/change-requests/${requestId}/decision`,
      {
        decision: decisionRaw,
        comment: comment || null,
        reviewer_phone: session.phone,
        duplicate_centre_id: duplicateCentreId,
        duplicate_acknowledged: duplicateAcknowledged,
      },
      session.phone,
      idempotencyKey,
    );
  } catch (error) {
    if (error instanceof ApiError) {
      const message =
        error.code === "INVALID_STATE_TRANSITION"
          ? "This request has already been decided."
          : error.code === "DUPLICATE_MATCH_UNACKNOWLEDGED"
            ? "Possible duplicate centre(s) were found. Link to an existing centre, reject as a duplicate, or confirm this is a new centre."
            : error.code === "FORBIDDEN"
              ? "Your role cannot decide this request."
              : error.code === "VALIDATION_FAILED"
                ? error.message
                : error.message || "The decision could not be saved.";
      return {
        ...INITIAL_DECISION_STATE,
        error: message,
        code: error.code,
      };
    }
    return {
      ...INITIAL_DECISION_STATE,
      error: "The decision could not be saved.",
      code: "UNKNOWN",
    };
  }

  revalidatePath("/queue");
  revalidatePath(`/queue/${requestId}`);
  revalidatePath("/centres");
  redirect(queueDecisionRedirect({ returnTo, decision: decisionRaw, requestId }));
}

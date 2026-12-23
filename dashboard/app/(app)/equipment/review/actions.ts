"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import { MODEL_REVIEW_ROLES, requireRole } from "@/infrastructure/auth";
import type { Equipment } from "@/domain/types";
import {
  buildReviewSuccessRedirect,
  modelReviewErrorState,
  sanitizeReviewReturnTo,
  validateModelReviewInput,
  type ModelReviewDecision,
  type ModelReviewState,
} from "@/lib/model-review";

/**
 * G10 / MDA-017..019: useActionState server action. Validation and API errors
 * return state (inline per-card errors) instead of redirecting, so the form's
 * decision/model/note values survive; success redirects back to the validated
 * queue context with the decided equipment named in the banner.
 */
export async function reviewModelAction(
  _previousState: ModelReviewState,
  formData: FormData,
): Promise<ModelReviewState> {
  const session = await requireRole(MODEL_REVIEW_ROLES);
  const equipmentId = String(formData.get("equipmentId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const modelId =
    decision === "link" ? String(formData.get("modelId") ?? "").trim() : "";
  const note = String(formData.get("note") ?? "").trim();
  const returnTo = sanitizeReviewReturnTo(
    String(formData.get("returnTo") ?? ""),
  );

  if (!equipmentId) {
    return {
      error: "The equipment was not valid. Reload the queue and try again.",
      fieldErrors: {},
    };
  }
  const validation = validateModelReviewInput({
    decision,
    modelId,
    note,
  });
  if (Object.keys(validation).length > 0) {
    return { error: null, fieldErrors: validation };
  }
  const idempotencyKey =
    String(formData.get("idempotencyKey") ?? "").trim() ||
    crypto.randomUUID();

  try {
    await apiPost<Equipment>(
      `/v1/equipment/${encodeURIComponent(equipmentId)}/model-review`,
      {
        decision,
        model_id: decision === "link" ? modelId || null : null,
        note: note || null,
      },
      session.phone,
      idempotencyKey,
    );
  } catch (error) {
    if (error instanceof ApiError) {
      return modelReviewErrorState({
        code: error.code,
        message: error.message,
        fields: error.fields,
      });
    }
    return {
      error:
        error instanceof Error && error.message
          ? error.message
          : "The review could not be saved.",
      fieldErrors: {},
    };
  }

  revalidatePath("/equipment/review");
  const equipmentLabel = String(formData.get("equipmentLabel") ?? "");
  const modelLabel = String(formData.get("modelLabel") ?? "");
  redirect(
    buildReviewSuccessRedirect({
      returnTo,
      decision: decision as ModelReviewDecision,
      equipmentLabel,
      modelLabel,
    }),
  );
}

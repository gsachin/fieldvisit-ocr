"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import { MODEL_REVIEW_ROLES, requireRole } from "@/infrastructure/auth";
import type { Equipment } from "@/domain/types";
import {
  buildReviewSuccessRedirect,
  equipmentReviewLabel,
  modelReviewErrorState,
  sanitizeReviewReturnTo,
  validateModelReviewInput,
  type ModelReviewDecision,
  type ModelReviewState,
} from "@/lib/model-review";
import { signReviewFeedback } from "@/lib/review-feedback";

/**
 * G10 / MDA-017..019, MDA-027, MDA-296: useActionState server action.
 * Validation and API errors return inline state instead of redirecting, so
 * the form's decision/model/note values survive. Success builds a signed
 * outcome token from the authoritative EquipmentOut response and redirects
 * back to the validated queue context; the queue never trusts URL-supplied
 * review labels.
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

  let updated: Equipment;
  try {
    updated = await apiPost<Equipment>(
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
        "The review could not be saved. Check your connection and try again.",
      fieldErrors: {},
    };
  }

  revalidatePath("/equipment/review");
  const linkedModelLabel =
    decision === "link" && updated?.model_name
      ? `${updated.model_name}${
          updated.model_code ? ` (${updated.model_code})` : ""
        }`
      : "";
  const token = signReviewFeedback({
    equipmentId,
    decision: decision as ModelReviewDecision,
    equipmentLabel: equipmentReviewLabel(updated ?? { make: null, model_text: null, model_code: null, model_name: null, serial_number: null }),
    modelLabel: linkedModelLabel,
    reviewedAt: updated?.model_reviewed_at ?? new Date().toISOString(),
  });
  redirect(
    buildReviewSuccessRedirect({
      returnTo,
      token,
    }),
  );
}

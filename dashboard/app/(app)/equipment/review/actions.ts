"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import { MODEL_REVIEW_ROLES, requireRole } from "@/infrastructure/auth";
import type { Equipment } from "@/domain/types";

const DECISIONS = new Set(["link", "approve_text", "reject"]);

export async function reviewModelAction(formData: FormData) {
  const session = await requireRole(MODEL_REVIEW_ROLES);
  const equipmentId = String(formData.get("equipmentId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const modelId = String(formData.get("modelId") ?? "") || null;
  const note = String(formData.get("note") ?? "").trim() || null;

  if (!equipmentId) {
    redirect("/equipment/review?error=The%20equipment%20was%20not%20valid.");
  }
  if (!DECISIONS.has(decision)) {
    redirect("/equipment/review?error=Choose%20a%20valid%20decision.");
  }
  if (decision === "link" && !modelId) {
    redirect(
      `/equipment/review?error=${encodeURIComponent("Choose a catalogue model to link.")}`,
    );
  }
  if (decision === "reject" && !note) {
    redirect(
      `/equipment/review?error=${encodeURIComponent("Add a note explaining why the printed model text is rejected.")}`,
    );
  }

  try {
    await apiPost<Equipment>(
      `/v1/equipment/${equipmentId}/model-review`,
      { decision, model_id: modelId, note },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.code === "FORBIDDEN"
          ? "Your role cannot review equipment models."
          : error.message
        : "The review could not be saved.";
    redirect(`/equipment/review?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/equipment/review");
  redirect(`/equipment/review?reviewed=${decision}`);
}

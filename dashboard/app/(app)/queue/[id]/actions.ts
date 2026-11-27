"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import { APPROVER_ROLES, requireRole } from "@/infrastructure/auth";
import { decisionSchema } from "@/domain/schemas";
import type { DecisionResponse } from "@/domain/types";

export async function decideAction(formData: FormData) {
  const session = await requireRole(APPROVER_ROLES);
  const requestId = String(formData.get("requestId") ?? "");
  const parsed = decisionSchema.safeParse({
    decision: String(formData.get("decision") ?? ""),
    comment: String(formData.get("comment") ?? ""),
  });
  if (!requestId || !parsed.success) {
    redirect("/queue?error=The%20decision%20was%20not%20valid.");
  }
  const { decision, comment } = parsed.data;
  if (decision === "return" && !comment) {
    redirect(
      `/queue/${requestId}?error=${encodeURIComponent("Add a note explaining what needs correction.")}`,
    );
  }

  try {
    await apiPost<DecisionResponse>(
      `/v1/change-requests/${requestId}/decision`,
      {
        decision,
        comment: comment || null,
        reviewer_phone: session.phone,
      },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.code === "INVALID_STATE_TRANSITION"
          ? "This request has already been decided."
          : error.code === "FORBIDDEN"
            ? "Your role cannot decide this request."
            : error.message
        : "The decision could not be saved.";
    redirect(`/queue/${requestId}?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/queue");
  revalidatePath(`/queue/${requestId}`);
  redirect(`/queue?decided=${decision}`);
}

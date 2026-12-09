"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import { APPROVER_ROLES, requireRole } from "@/infrastructure/auth";

const ERROR_MESSAGES: Record<string, string> = {
  APPROVAL_ALREADY_DECIDED: "This step has already been decided.",
  APPROVAL_OUT_OF_SEQUENCE: "An earlier step in this chain is still pending.",
  FORBIDDEN: "Your role cannot decide this step.",
};

export async function decideCommercialApprovalAction(formData: FormData) {
  const session = await requireRole(APPROVER_ROLES);
  const decisionId = String(formData.get("decisionId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();

  if (!decisionId || (decision !== "approved" && decision !== "rejected")) {
    redirect("/commercial/approvals?error=The%20decision%20was%20not%20valid.");
  }
  if (decision === "rejected" && !reason) {
    redirect(
      `/commercial/approvals?error=${encodeURIComponent("Add a reason for rejecting this step.")}`,
    );
  }
  if (reason.length > 500) {
    redirect(
      `/commercial/approvals?error=${encodeURIComponent("Keep the reason under 500 characters.")}`,
    );
  }

  try {
    await apiPost(
      `/v1/approval-decisions/${decisionId}/decision`,
      { decision, reason: reason || null },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    const message =
      error instanceof ApiError
        ? (ERROR_MESSAGES[error.code] ?? error.message)
        : "The decision could not be saved.";
    redirect(`/commercial/approvals?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/commercial/approvals");
  redirect(`/commercial/approvals?decided=${decision}`);
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import type { MaterialTransaction } from "@/domain/types";

export async function decideMaterialAction(formData: FormData) {
  const session = await requireRole(INVENTORY_ROLES);
  const transactionId = String(formData.get("transactionId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const comment = String(formData.get("comment") ?? "").trim();

  if (!transactionId || !["approve", "reject"].includes(decision)) {
    redirect("/inventory?error=The%20decision%20was%20not%20valid.");
  }

  try {
    await apiPost<MaterialTransaction>(
      `/v1/inventory/transactions/${transactionId}/decision`,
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
        ? error.code === "INVENTORY_TXN_ALREADY_DECIDED"
          ? "This material movement has already been decided."
          : error.code === "FORBIDDEN"
            ? "Your role cannot decide material movements."
            : error.message
        : "The decision could not be saved.";
    redirect(`/inventory/${transactionId}?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/inventory");
  revalidatePath(`/inventory/${transactionId}`);
  redirect(`/inventory?decided=${decision}`);
}

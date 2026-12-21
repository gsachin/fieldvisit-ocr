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
} from "@/lib/material-decision";

function redirectWithError(
  transactionId: string,
  message: string,
  errorCode: string,
): never {
  redirect(
    `/inventory/${transactionId}?error=${encodeURIComponent(
      message,
    )}&errorCode=${encodeURIComponent(errorCode)}`,
  );
}

export async function decideMaterialAction(formData: FormData) {
  const session = await requireRole(INVENTORY_ROLES);
  const transactionId = String(formData.get("transactionId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();

  if (!transactionId || !["approve", "reject"].includes(decision)) {
    redirect("/inventory?error=The%20decision%20was%20not%20valid.");
  }

  let comment: string | null;
  if (decision === "reject") {
    const raw = String(
      formData.get("reject_reason") ?? formData.get("comment") ?? "",
    );
    const validation = validateRejectReason(raw);
    if (!validation.ok) {
      redirectWithError(
        transactionId,
        validation.error ?? "Add a reason for rejecting (10–500 characters).",
        "REJECT_REASON_REQUIRED",
      );
    }
    comment = validation.value;
  } else {
    const raw = String(
      formData.get("approval_note") ?? formData.get("comment") ?? "",
    );
    const validation = validateApprovalNote(raw);
    if (!validation.ok) {
      redirectWithError(
        transactionId,
        validation.error ?? "Check the approval note.",
        "VALIDATION_FAILED",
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
      redirectWithError(
        transactionId,
        validation.error ??
          "Add an override reason (10–500 characters) explaining why stock may go below zero.",
        "VALIDATION_FAILED",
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
        redirectWithError(
          transactionId,
          "Stock changed since the preview was shown. Refresh the figures and review again.",
          "STOCK_CHANGED",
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
      redirectWithError(transactionId, mapping.message, mapping.errorCode);
    }
    redirectWithError(
      transactionId,
      "The decision could not be saved.",
      "UNKNOWN",
    );
  }

  revalidatePath("/inventory");
  revalidatePath(`/inventory/${transactionId}`);
  const successQuery = new URLSearchParams({ decided: decision });
  if (allowNegative) {
    successQuery.set("override", "1");
    successQuery.set("override_by", session.name);
  }
  redirect(`/inventory?${successQuery.toString()}`);
}

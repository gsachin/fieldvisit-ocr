"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import {
  APPROVER_ROLES,
  MASTER_DATA_ROLES,
  requireRole,
} from "@/infrastructure/auth";
import type {
  CentreContactVerification,
  ChangeRequest,
} from "@/domain/types";
import {
  INITIAL_CONTACT_VERIFICATION_STATE,
  INITIAL_CORRECTION_STATE,
  parseCorrectionLocation,
  type ContactVerificationActionState,
  type CorrectionActionState,
} from "@/lib/centre-correction";
import {
  gstinValidationError,
  panValidationError,
  pinValidationError,
} from "@/lib/indian-identifiers";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function safeJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(raw || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * G09 / MDA-098: submit a centre correction request through the existing
 * POST /v1/centres/{id}/change-requests API; it lands in the same approval
 * queue as field proposals.
 */
export async function proposeCorrectionAction(
  _previousState: CorrectionActionState,
  formData: FormData,
): Promise<CorrectionActionState> {
  const session = await requireRole(MASTER_DATA_ROLES);
  const centreId = text(formData, "centreId");
  const reason = text(formData, "reason");
  const changes = safeJsonObject(text(formData, "changesJson"));
  const address = safeJsonObject(text(formData, "addressJson"));
  if (!centreId) {
    return {
      ...INITIAL_CORRECTION_STATE,
      error: "The centre was not specified.",
      code: "VALIDATION_FAILED",
    };
  }
  if (!reason) {
    return {
      ...INITIAL_CORRECTION_STATE,
      error: "Add a reason for this correction.",
      fieldErrors: { reason: "Add a reason for this correction." },
      code: "VALIDATION_FAILED",
    };
  }
  const location = parseCorrectionLocation(text(formData, "locationJson"));
  if (
    changes === null ||
    address === null ||
    (Object.keys(changes).length === 0 &&
      Object.keys(address).length === 0 &&
      location === null)
  ) {
    return {
      ...INITIAL_CORRECTION_STATE,
      error: "Change at least one field before submitting a correction.",
      code: "VALIDATION_FAILED",
    };
  }
  const fieldErrors: Record<string, string> = {};
  const gstinError =
    typeof changes?.gstin === "string" ? gstinValidationError(changes.gstin) : null;
  if (gstinError) fieldErrors.gstin = gstinError;
  const panError =
    typeof changes?.pan === "string" ? panValidationError(changes.pan) : null;
  if (panError) fieldErrors.pan = panError;
  if (address && "pin" in address) {
    const pinError = pinValidationError(
      typeof address.pin === "string" ? address.pin : "",
      { required: true },
    );
    if (pinError) fieldErrors.pin = pinError;
  }
  if (Object.keys(fieldErrors).length > 0) {
    return {
      ...INITIAL_CORRECTION_STATE,
      error: Object.values(fieldErrors)[0],
      fieldErrors,
      code: "VALIDATION_FAILED",
    };
  }
  try {
    await apiPost<ChangeRequest>(
      `/v1/centres/${centreId}/change-requests`,
      {
        requested_by_phone: session.phone,
        changes,
        address: Object.keys(address).length > 0 ? address : null,
        ...(location ? { location } : {}),
        reason,
      },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    if (error instanceof ApiError) {
      const fieldErrors: Record<string, string> = {};
      for (const field of error.fields ?? []) {
        const key = field.field.split(".").pop() ?? field.field;
        fieldErrors[key] = field.message;
      }
      const first = Object.values(fieldErrors)[0];
      return {
        ...INITIAL_CORRECTION_STATE,
        error: first ?? error.message ?? "The correction could not be submitted.",
        fieldErrors,
        code: error.code,
      };
    }
    return {
      ...INITIAL_CORRECTION_STATE,
      error: "The correction could not be submitted.",
      code: "UNKNOWN",
    };
  }
  revalidatePath(`/centres/${centreId}`);
  revalidatePath("/queue");
  redirect(`/centres/${centreId}?correction=1`);
}

function contactFailure(
  error: unknown,
  fallback: string,
): ContactVerificationActionState {
  if (error instanceof ApiError) {
    const message =
      error.code === "FORBIDDEN"
        ? "Only approval roles can issue or verify contact codes."
        : error.code === "RATE_LIMITED"
          ? error.message
          : error.message || fallback;
    return {
      ...INITIAL_CONTACT_VERIFICATION_STATE,
      error: message,
      code: error.code,
    };
  }
  return {
    ...INITIAL_CONTACT_VERIFICATION_STATE,
    error: fallback,
    code: "UNKNOWN",
  };
}

export async function issueContactVerificationAction(
  _previousState: ContactVerificationActionState,
  formData: FormData,
): Promise<ContactVerificationActionState> {
  const session = await requireRole(APPROVER_ROLES);
  const centreId = text(formData, "centreId");
  const phone = text(formData, "phone");
  if (!phone) {
    return {
      ...INITIAL_CONTACT_VERIFICATION_STATE,
      error: "Enter the phone number to verify.",
      code: "VALIDATION_FAILED",
    };
  }
  try {
    const result = await apiPost<CentreContactVerification>(
      `/v1/centres/${centreId}/contact-verification`,
      { phone },
      session.phone,
    );
    revalidatePath(`/centres/${centreId}`);
    return {
      error: null,
      message: "Verification code issued.",
      code: null,
      verificationCode: result.code ?? null,
    };
  } catch (error) {
    return contactFailure(error, "The verification code could not be issued.");
  }
}

export async function verifyContactVerificationAction(
  _previousState: ContactVerificationActionState,
  formData: FormData,
): Promise<ContactVerificationActionState> {
  const session = await requireRole(APPROVER_ROLES);
  const centreId = text(formData, "centreId");
  const code = text(formData, "code");
  if (!/^\d{6}$/.test(code)) {
    return {
      ...INITIAL_CONTACT_VERIFICATION_STATE,
      error: "Enter the 6-digit verification code.",
      code: "VALIDATION_FAILED",
    };
  }
  try {
    await apiPost<CentreContactVerification>(
      `/v1/centres/${centreId}/contact-verification/verify`,
      { code },
      session.phone,
    );
    revalidatePath(`/centres/${centreId}`);
    return {
      error: null,
      message: "Primary contact verified.",
      code: null,
      verificationCode: null,
    };
  } catch (error) {
    return contactFailure(error, "The code could not be verified.");
  }
}

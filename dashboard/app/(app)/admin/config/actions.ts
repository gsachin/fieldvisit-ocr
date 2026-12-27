"use server";

import { revalidatePath } from "next/cache";

import type { CompanyTaxProfile } from "@/domain/types";
import { ApiError, apiPut } from "@/infrastructure/api";
import { SYSTEM_ADMIN_ROLES, requireRole } from "@/infrastructure/auth";
import {
  INITIAL_TAX_PROFILE_FORM_STATE,
  taxProfileFormErrorState,
  taxProfilePayload,
  validateTaxProfileInput,
  type TaxProfileFormState,
  type TaxProfileValues,
} from "@/lib/tax-profile";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function failure(error: unknown, fallback: string): TaxProfileFormState {
  if (error instanceof ApiError) {
    return taxProfileFormErrorState({
      code: error.code,
      message: error.message,
      fields: error.fields,
    });
  }
  return {
    ...INITIAL_TAX_PROFILE_FORM_STATE,
    error: error instanceof Error && error.message ? error.message : fallback,
  };
}

/**
 * G1 / AND-05: save the single-row company tax profile. System-admin only;
 * the role gate is repeated here even though the page also checks it.
 */
export async function saveTaxProfileAction(
  _previousState: TaxProfileFormState,
  formData: FormData,
): Promise<TaxProfileFormState> {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);
  const values: TaxProfileValues = {
    legal_name: text(formData, "legal_name"),
    gstin: text(formData, "gstin"),
    state_code: text(formData, "state_code"),
    address: text(formData, "address"),
  };
  const fieldErrors = validateTaxProfileInput(values);
  if (Object.keys(fieldErrors).length > 0) {
    return {
      ...INITIAL_TAX_PROFILE_FORM_STATE,
      fieldErrors,
    };
  }

  let profile: CompanyTaxProfile;
  try {
    profile = await apiPut<CompanyTaxProfile>(
      "/v1/admin/tax-profile",
      taxProfilePayload(values),
      session.phone,
    );
  } catch (error) {
    return failure(error, "The company tax profile could not be saved.");
  }
  revalidatePath("/admin/config");
  return {
    error: null,
    fieldErrors: {},
    savedMessage: "Company tax profile saved.",
    profile,
  };
}

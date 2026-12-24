"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import {
  COST_ROLES,
  RECEIPT_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import type { MaterialTransaction } from "@/domain/types";
import {
  INITIAL_SUPPLIER_RECEIPT_STATE,
  RECEIPT_FILTER_PARAM_KEYS,
  receiptErrorMapping,
  validateSupplierReceipt,
  type SupplierReceiptActionState,
} from "@/lib/supplier-receipts";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

export async function createSupplierReceiptAction(
  _previousState: SupplierReceiptActionState,
  formData: FormData,
): Promise<SupplierReceiptActionState> {
  const session = await requireRole(RECEIPT_ROLES);
  const canViewCost = hasRole(session, COST_ROLES);
  const validation = validateSupplierReceipt({
    materialId: text(formData, "materialId"),
    locationId: text(formData, "locationId"),
    quantity: text(formData, "quantity"),
    supplierName: text(formData, "supplierName"),
    grnReference: text(formData, "grnReference"),
    invoiceReference: text(formData, "invoiceReference"),
    invoiceDate: text(formData, "invoiceDate"),
    grnLineNo: text(formData, "grnLineNo"),
    partSerial: text(formData, "partSerial"),
    reason: text(formData, "reason"),
    costPrice: text(formData, "costPrice"),
    materialSerialised: text(formData, "materialSerialised") === "true",
    includeCost: canViewCost,
  });
  if (validation.values === null) {
    const firstError = Object.values(validation.errors).find(
      (message) => typeof message === "string" && message.length > 0,
    );
    return {
      ...INITIAL_SUPPLIER_RECEIPT_STATE,
      error: firstError ?? "Check the supplier receipt fields.",
      code: "VALIDATION_FAILED",
      fieldErrors: validation.errors,
    };
  }

  const payload: Record<string, unknown> = { ...validation.values };
  if (!canViewCost) delete payload.received_cost_price_minor;
  const idempotencyKey =
    text(formData, "idempotencyKey") || crypto.randomUUID();
  if (idempotencyKey.length > 128) {
    return {
      ...INITIAL_SUPPLIER_RECEIPT_STATE,
      error: "The form key was too long. Reload the form and try again.",
      code: "VALIDATION_FAILED",
    };
  }
  const intent = text(formData, "intent") === "add_another" ? "add_another" : "save";

  let row: MaterialTransaction;
  try {
    row = await apiPost<MaterialTransaction>(
      "/v1/inventory/receipts",
      payload,
      session.phone,
      idempotencyKey,
    );
  } catch (error) {
    if (error instanceof ApiError) {
      const mapping = receiptErrorMapping({
        code: error.code,
        message: error.message,
        fields: error.fields,
      });
      return {
        ...INITIAL_SUPPLIER_RECEIPT_STATE,
        error: mapping.message,
        code: mapping.code,
        existingReceiptId: mapping.existingReceiptId,
        fieldErrors: mapping.fieldErrors,
      };
    }
    return {
      ...INITIAL_SUPPLIER_RECEIPT_STATE,
      error: "The supplier receipt could not be recorded.",
      code: "UNKNOWN",
    };
  }

  revalidatePath("/inventory");
  revalidatePath("/inventory/receipts");
  revalidatePath(`/inventory/${row.id}`);
  revalidatePath("/inventory/materials");
  revalidatePath(`/inventory/materials/${validation.values.material_id}`);
  revalidatePath("/inventory/locations");

  if (intent === "add_another") {
    const query = new URLSearchParams({
      saved: "1",
      saved_id: row.id,
      location_id: validation.values.location_id,
    });
    query.set("supplier", validation.values.supplier_name);
    if (validation.values.grn_reference) {
      query.set("grn", validation.values.grn_reference);
    }
    if (validation.values.invoice_reference) {
      query.set("invoice_reference", validation.values.invoice_reference);
    }
    if (validation.values.invoice_date) {
      query.set("invoice_date", validation.values.invoice_date);
    }
    if (validation.values.grn_line_no) {
      query.set("grn_line_no", validation.values.grn_line_no);
    }
    // MDA-162/MDA-186: keep the recorded-list filters across "Save & add
    // another" so returning to the list restores the user's view.
    for (const key of RECEIPT_FILTER_PARAM_KEYS) {
      const value = text(formData, key).slice(0, 120);
      if (value) query.set(key, value);
    }
    redirect(`/inventory/receipts?${query.toString()}`);
  }
  redirect(`/inventory/${row.id}?received=1`);
}

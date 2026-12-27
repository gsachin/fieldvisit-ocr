"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPatch, apiPost } from "@/infrastructure/api";
import { TICKET_APPROVER_ROLES, requireRole } from "@/infrastructure/auth";
import {
  INITIAL_COMMERCIAL_ACTION_STATE,
  parsePurchaseOrderLinesJson,
  parseReleaseLinesJson,
  type CommercialActionState,
} from "@/lib/commercial-actions";

const ERROR_MESSAGES: Record<string, string> = {
  QUOTE_NOT_DRAFT: "Only a draft quotation can be issued or edited.",
  QUOTE_EXPIRED:
    "This quotation has expired. Amend it to a new version to continue.",
  QUOTE_NOT_ISSUED: "Only an issued quotation can be accepted, rejected or sent.",
  QUOTE_NOT_ACCEPTED: "Parts release requires a customer-accepted quotation.",
  QUOTE_NOT_AMENDABLE: "Only an issued or expired quotation can be amended.",
  GSTIN_INVALID: "The customer GSTIN is not valid. Correct it before issuing.",
  PLACE_OF_SUPPLY_MISMATCH:
    "The place of supply cannot be determined from the GSTIN or centre state.",
  HSN_REQUIRED: "Every taxable line needs an HSN/SAC before issuing.",
  COMMERCIAL_SELLER_NOT_CONFIGURED:
    "The office has not set the company GST state. Ask your administrator.",
  PDF_NOT_READY: "The quotation PDF is not ready. Generate it first.",
  PDF_FAILED: "PDF generation failed. Check storage configuration and retry.",
  DELIVERY_PROVIDER_PENDING:
    "Email delivery is not configured; send a signed link instead.",
  PO_NOT_DRAFT: "Only a draft purchase order can be edited.",
  PO_ALREADY_DECIDED: "This purchase order has already been decided.",
  PO_MISMATCH:
    "The PO total differs from the quotation total. Record an exception reason to approve it.",
  PO_REQUIRED:
    "Release requires an approved purchase order, or a recorded warranty/AMC exception.",
  PO_NOT_APPROVED: "Release requires an approved purchase order.",
  RELEASE_NOT_REVERSIBLE: "Only an approved release can be reversed.",
  RELEASE_ALREADY_REVERSED: "This release has already been reversed.",
  FORBIDDEN:
    "Your role cannot change this document, or you can only update tickets assigned to you.",
};

function idempotency(formData: FormData): string {
  return (
    String(formData.get("idempotencyKey") ?? "").trim() || crypto.randomUUID()
  );
}

function actionError(
  error: unknown,
  fallback: string,
): CommercialActionState {
  if (error instanceof ApiError) {
    const fieldErrors: Record<string, string> = {};
    for (const field of error.fields ?? []) {
      const key = field.field.split(".").pop() ?? field.field;
      fieldErrors[key] = field.message;
    }
    const message =
      ERROR_MESSAGES[error.code] ??
      (error.message || "The action could not be completed.");
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error:
        error.code === "FORBIDDEN" && error.message
          ? error.message
          : message,
      fieldErrors,
      code: error.code,
      requestId: error.requestId,
    };
  }
  return {
    ...INITIAL_COMMERCIAL_ACTION_STATE,
    error: fallback,
    code: "UNKNOWN",
  };
}

function detailHref(quotationId: string, done: string): string {
  return `/commercial/quotations/${encodeURIComponent(quotationId)}?done=${encodeURIComponent(done)}`;
}

function optionalText(formData: FormData, key: string): string | null {
  const value = String(formData.get(key) ?? "").trim();
  return value || null;
}

function optionalUuid(formData: FormData, key: string): string | null {
  const value = optionalText(formData, key);
  if (!value) return null;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  )
    ? value
    : null;
}

export async function issueQuotationAction(
  _previous: CommercialActionState,
  formData: FormData,
): Promise<CommercialActionState> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const quotationId = String(formData.get("quotationId") ?? "").trim();
  if (!quotationId) return { ...INITIAL_COMMERCIAL_ACTION_STATE, error: "The quotation was not valid." };
  try {
    await apiPost(
      `/v1/quotations/${encodeURIComponent(quotationId)}/issue`,
      {},
      session.phone,
      idempotency(formData),
    );
  } catch (error) {
    return actionError(error, "The quotation could not be issued. Try again.");
  }
  revalidatePath("/commercial");
  revalidatePath(`/commercial/quotations/${quotationId}`);
  redirect(detailHref(quotationId, "issued"));
}

export async function acceptQuotationAction(
  _previous: CommercialActionState,
  formData: FormData,
): Promise<CommercialActionState> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const quotationId = String(formData.get("quotationId") ?? "").trim();
  if (!quotationId) return { ...INITIAL_COMMERCIAL_ACTION_STATE, error: "The quotation was not valid." };
  try {
    await apiPost(
      `/v1/quotations/${encodeURIComponent(quotationId)}/accept`,
      {},
      session.phone,
      idempotency(formData),
    );
  } catch (error) {
    return actionError(error, "The acceptance could not be saved. Try again.");
  }
  revalidatePath("/commercial");
  revalidatePath(`/commercial/quotations/${quotationId}`);
  redirect(detailHref(quotationId, "accepted"));
}

export async function rejectQuotationAction(
  _previous: CommercialActionState,
  formData: FormData,
): Promise<CommercialActionState> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const quotationId = String(formData.get("quotationId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  if (!quotationId) return { ...INITIAL_COMMERCIAL_ACTION_STATE, error: "The quotation was not valid." };
  if (!reason) {
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error: "Add the customer's rejection reason.",
      fieldErrors: { reason: "Add the customer's rejection reason." },
      code: "VALIDATION_FAILED",
    };
  }
  if (reason.length > 500) {
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error: "Keep the rejection reason under 500 characters.",
      fieldErrors: { reason: "Keep the rejection reason under 500 characters." },
      code: "VALIDATION_FAILED",
    };
  }
  try {
    await apiPost(
      `/v1/quotations/${encodeURIComponent(quotationId)}/reject`,
      { reason },
      session.phone,
      idempotency(formData),
    );
  } catch (error) {
    return actionError(error, "The rejection could not be saved. Try again.");
  }
  revalidatePath("/commercial");
  revalidatePath(`/commercial/quotations/${quotationId}`);
  redirect(detailHref(quotationId, "rejected"));
}

export async function amendQuotationAction(
  _previous: CommercialActionState,
  formData: FormData,
): Promise<CommercialActionState> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const quotationId = String(formData.get("quotationId") ?? "").trim();
  if (!quotationId) return { ...INITIAL_COMMERCIAL_ACTION_STATE, error: "The quotation was not valid." };
  let amendedId = quotationId;
  try {
    const amended = await apiPost<{ id?: string }>(
      `/v1/quotations/${encodeURIComponent(quotationId)}/amend`,
      {},
      session.phone,
      idempotency(formData),
    );
    if (amended?.id) amendedId = amended.id;
  } catch (error) {
    return actionError(error, "The quotation could not be amended. Try again.");
  }
  revalidatePath("/commercial");
  revalidatePath(`/commercial/quotations/${amendedId}`);
  redirect(detailHref(amendedId, "amended"));
}

export async function generateQuotationPdfAction(
  _previous: CommercialActionState,
  formData: FormData,
): Promise<CommercialActionState> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const quotationId = String(formData.get("quotationId") ?? "").trim();
  const force = formData.get("force") === "true";
  if (!quotationId) return { ...INITIAL_COMMERCIAL_ACTION_STATE, error: "The quotation was not valid." };
  try {
    await apiPost(
      `/v1/quotations/${encodeURIComponent(quotationId)}/pdf`,
      { force },
      session.phone,
      idempotency(formData),
    );
  } catch (error) {
    return actionError(error, "The PDF could not be generated. Try again.");
  }
  revalidatePath("/commercial");
  revalidatePath(`/commercial/quotations/${quotationId}`);
  redirect(detailHref(quotationId, "pdf-generated"));
}

export async function sendQuotationAction(
  _previous: CommercialActionState,
  formData: FormData,
): Promise<CommercialActionState> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const quotationId = String(formData.get("quotationId") ?? "").trim();
  if (!quotationId) return { ...INITIAL_COMMERCIAL_ACTION_STATE, error: "The quotation was not valid." };
  try {
    await apiPost(
      `/v1/quotations/${encodeURIComponent(quotationId)}/send`,
      { channel: "link" },
      session.phone,
      idempotency(formData),
    );
  } catch (error) {
    return actionError(error, "The signed link could not be created. Try again.");
  }
  revalidatePath("/commercial");
  revalidatePath(`/commercial/quotations/${quotationId}`);
  redirect(detailHref(quotationId, "sent"));
}

export async function savePurchaseOrderAction(
  _previous: CommercialActionState,
  formData: FormData,
): Promise<CommercialActionState> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const quotationId = String(formData.get("quotationId") ?? "").trim();
  const poId = String(formData.get("poId") ?? "").trim();
  const poNumber = String(formData.get("poNumber") ?? "").trim();
  if (!quotationId) return { ...INITIAL_COMMERCIAL_ACTION_STATE, error: "The quotation was not valid." };
  if (!poNumber) {
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error: "Enter the customer PO number.",
      fieldErrors: { po_number: "Enter the customer PO number." },
      code: "VALIDATION_FAILED",
    };
  }
  const parsedLines = parsePurchaseOrderLinesJson(
    String(formData.get("linesJson") ?? ""),
  );
  if ("error" in parsedLines) {
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error: parsedLines.error,
      fieldErrors: { lines: parsedLines.error },
      code: "VALIDATION_FAILED",
    };
  }
  const payload = {
    quotation_id: quotationId,
    po_number: poNumber,
    po_date: optionalText(formData, "poDate"),
    billing_address: optionalText(formData, "billingAddress"),
    delivery_address: optionalText(formData, "deliveryAddress"),
    pan: optionalText(formData, "pan")?.toUpperCase() ?? null,
    gstin: optionalText(formData, "gstin")?.toUpperCase() ?? null,
    contact: optionalText(formData, "contact"),
    terms: optionalText(formData, "terms"),
    document_attachment_id: optionalUuid(formData, "documentAttachmentId"),
    lines: parsedLines.lines,
  };
  try {
    if (poId) {
      const { quotation_id: _ignored, pan: panValue, ...rest } = payload;
      // PAN is returned masked only; blank input must keep the stored value.
      const updatePayload: Record<string, unknown> = { ...rest };
      if (panValue) updatePayload.pan = panValue;
      await apiPatch(
        `/v1/purchase-orders/${encodeURIComponent(poId)}`,
        updatePayload,
        session.phone,
        idempotency(formData),
      );
    } else {
      await apiPost(
        "/v1/purchase-orders",
        payload,
        session.phone,
        idempotency(formData),
      );
    }
  } catch (error) {
    return actionError(
      error,
      "The purchase order could not be saved. Try again.",
    );
  }
  revalidatePath("/commercial");
  revalidatePath(`/commercial/quotations/${quotationId}`);
  redirect(detailHref(quotationId, poId ? "po-updated" : "po-captured"));
}

export async function approvePurchaseOrderAction(
  _previous: CommercialActionState,
  formData: FormData,
): Promise<CommercialActionState> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const quotationId = String(formData.get("quotationId") ?? "").trim();
  const poId = String(formData.get("poId") ?? "").trim();
  const exceptionReason = String(formData.get("exceptionReason") ?? "").trim();
  if (!quotationId || !poId) return { ...INITIAL_COMMERCIAL_ACTION_STATE, error: "The purchase order was not valid." };
  if (exceptionReason.length > 500) {
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error: "Keep the exception reason under 500 characters.",
      fieldErrors: { exception_reason: "Keep the exception reason under 500 characters." },
      code: "VALIDATION_FAILED",
    };
  }
  let status = "approved";
  try {
    const result = await apiPost<{ status?: string }>(
      `/v1/purchase-orders/${encodeURIComponent(poId)}/approve`,
      { exception_reason: exceptionReason || null },
      session.phone,
      idempotency(formData),
    );
    if (result?.status) status = result.status;
  } catch (error) {
    return actionError(error, "The purchase order could not be approved. Try again.");
  }
  revalidatePath("/commercial");
  revalidatePath("/commercial/approvals");
  revalidatePath(`/commercial/quotations/${quotationId}`);
  redirect(detailHref(quotationId, status === "pending_approval" ? "po-submitted" : "po-approved"));
}

export async function createReleaseAction(
  _previous: CommercialActionState,
  formData: FormData,
): Promise<CommercialActionState> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const quotationId = String(formData.get("quotationId") ?? "").trim();
  const purchaseOrderId = optionalUuid(formData, "purchaseOrderId");
  const exceptionType = optionalText(formData, "exceptionType");
  const exceptionReason = optionalText(formData, "exceptionReason");
  if (!quotationId) return { ...INITIAL_COMMERCIAL_ACTION_STATE, error: "The quotation was not valid." };
  const parsedLines = parseReleaseLinesJson(
    String(formData.get("linesJson") ?? ""),
  );
  if ("error" in parsedLines) {
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error: parsedLines.error,
      fieldErrors: { lines: parsedLines.error },
      code: "VALIDATION_FAILED",
    };
  }
  if (!purchaseOrderId && !exceptionReason) {
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error: "Release requires an approved PO, or a warranty/AMC exception reason.",
      fieldErrors: {
        exception_reason: "Record why parts are released without an approved PO.",
      },
      code: "VALIDATION_FAILED",
    };
  }
  try {
    await apiPost(
      "/v1/releases",
      {
        quotation_id: quotationId,
        purchase_order_id: purchaseOrderId,
        exception_type: purchaseOrderId ? null : exceptionType,
        exception_reason: purchaseOrderId ? null : exceptionReason,
        lines: parsedLines.lines,
      },
      session.phone,
      idempotency(formData),
    );
  } catch (error) {
    return actionError(error, "The parts release could not be recorded. Try again.");
  }
  revalidatePath("/commercial");
  revalidatePath(`/commercial/quotations/${quotationId}`);
  revalidatePath("/inventory");
  redirect(detailHref(quotationId, "released"));
}

export async function reverseReleaseAction(
  _previous: CommercialActionState,
  formData: FormData,
): Promise<CommercialActionState> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const quotationId = String(formData.get("quotationId") ?? "").trim();
  const releaseId = String(formData.get("releaseId") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  if (!quotationId || !releaseId) return { ...INITIAL_COMMERCIAL_ACTION_STATE, error: "The release was not valid." };
  if (reason.length > 500) {
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error: "Keep the reversal reason under 500 characters.",
      fieldErrors: { reason: "Keep the reversal reason under 500 characters." },
      code: "VALIDATION_FAILED",
    };
  }
  try {
    await apiPost(
      `/v1/releases/${encodeURIComponent(releaseId)}/reverse`,
      { reason: reason || null },
      session.phone,
      idempotency(formData),
    );
  } catch (error) {
    return actionError(error, "The release could not be reversed. Try again.");
  }
  revalidatePath("/commercial");
  revalidatePath(`/commercial/quotations/${quotationId}`);
  revalidatePath("/inventory");
  redirect(detailHref(quotationId, "reversed"));
}

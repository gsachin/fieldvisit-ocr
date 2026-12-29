"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPatch, apiPost } from "@/infrastructure/api";
import {
  INVENTORY_ROLES,
  PARTS_RELEASE_ROLES,
  TICKET_APPROVER_ROLES,
  requireRole,
} from "@/infrastructure/auth";
import {
  INITIAL_COMMERCIAL_ACTION_STATE,
  parsePurchaseOrderLinesJson,
  parseQuotationLinesJson,
  parseReleaseLinesJson,
  rupeesToPaise,
  type CommercialActionState,
} from "@/lib/commercial-actions";
import { gstinValidationError, panValidationError } from "@/lib/indian-identifiers";

const ERROR_MESSAGES: Record<string, string> = {
  QUOTE_NOT_DRAFT: "Only a draft quotation can be edited or submitted for approval.",
  QUOTE_EXPIRED:
    "This quotation has expired. Amend it to a new version to continue.",
  QUOTE_NOT_ISSUED: "Only an issued quotation can be accepted, rejected or sent.",
  QUOTE_NOT_ACCEPTED: "Parts release requires a customer-accepted quotation.",
  QUOTE_NOT_AMENDABLE: "Only an issued or expired quotation can be amended.",
  QUOTE_NOT_COMMERCIAL_APPROVED:
    "Stock can only be verified after Accounts approval.",
  QUOTE_NOT_INVENTORY_VERIFIED:
    "Stock must be verified before the quotation can be issued to the customer.",
  APPROVAL_NOT_CONFIGURED:
    "No approval rule matches this quotation. Ask your administrator to configure quotation approval rules.",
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
  RELEASE_ALREADY_POSTED: "This release has already deducted its stock.",
  RELEASE_BLOCKED:
    "Insufficient stock at the material's default location to release these parts.",
  RELEASE_HAS_PENDING_MOVEMENTS:
    "Decide or withdraw pending material movements linked to this release before reversing it.",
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
    const firstFieldMessage = Object.values(fieldErrors)[0];
    const message =
      (error.code === "GSTIN_INVALID" || error.code === "VALIDATION_FAILED") &&
      firstFieldMessage
        ? firstFieldMessage
        : ERROR_MESSAGES[error.code] ??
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
  // T14/Q3: POST …/issue is submit-for-approval only (never issues directly).
  try {
    await apiPost(
      `/v1/quotations/${encodeURIComponent(quotationId)}/issue`,
      {},
      session.phone,
      idempotency(formData),
    );
  } catch (error) {
    return actionError(
      error,
      "The quotation could not be submitted for approval. Try again.",
    );
  }
  revalidatePath("/commercial");
  revalidatePath("/commercial/approvals");
  revalidatePath(`/commercial/quotations/${quotationId}`);
  redirect(detailHref(quotationId, "submitted"));
}

/**
 * T14/D3: point-in-time stock verification (approve -> inventory_verified,
 * return with a mandatory reason -> draft). Mirrors backend require_inventory.
 */
export async function verifyStockAction(
  _previous: CommercialActionState,
  formData: FormData,
): Promise<CommercialActionState> {
  const session = await requireRole(INVENTORY_ROLES);
  const quotationId = String(formData.get("quotationId") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  if (!quotationId) return { ...INITIAL_COMMERCIAL_ACTION_STATE, error: "The quotation was not valid." };
  if (decision !== "approve" && decision !== "return") {
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error: "Choose whether stock is verified or returned.",
      code: "VALIDATION_FAILED",
    };
  }
  if (decision === "return" && !reason) {
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error: "Add a reason for returning the quotation.",
      fieldErrors: { reason: "Add a reason for returning the quotation." },
      code: "VALIDATION_FAILED",
    };
  }
  if (reason.length > 500) {
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error: "Keep the reason under 500 characters.",
      fieldErrors: { reason: "Keep the reason under 500 characters." },
      code: "VALIDATION_FAILED",
    };
  }
  try {
    await apiPost(
      `/v1/quotations/${encodeURIComponent(quotationId)}/verify-stock`,
      { decision, reason: reason || null },
      session.phone,
      idempotency(formData),
    );
  } catch (error) {
    return actionError(error, "Stock verification could not be saved. Try again.");
  }
  revalidatePath("/commercial");
  revalidatePath(`/commercial/quotations/${quotationId}`);
  redirect(
    detailHref(quotationId, decision === "approve" ? "stock-verified" : "stock-returned"),
  );
}

/**
 * T14/§3 row 6: formal issuance of an inventory-verified quotation
 * (allocates the number, stamps issued_at, emits outbox and generates PDF).
 */
export async function sendForAcceptanceAction(
  _previous: CommercialActionState,
  formData: FormData,
): Promise<CommercialActionState> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const quotationId = String(formData.get("quotationId") ?? "").trim();
  if (!quotationId) return { ...INITIAL_COMMERCIAL_ACTION_STATE, error: "The quotation was not valid." };
  try {
    await apiPost(
      `/v1/quotations/${encodeURIComponent(quotationId)}/send-for-acceptance`,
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

function quotationPayloadFromForm(
  formData: FormData,
):
  | { payload: Record<string, unknown> }
  | { error: CommercialActionState } {
  const parsedLines = parseQuotationLinesJson(
    String(formData.get("linesJson") ?? ""),
  );
  if ("error" in parsedLines) {
    return {
      error: {
        ...INITIAL_COMMERCIAL_ACTION_STATE,
        error: parsedLines.error,
        fieldErrors: { lines: parsedLines.error },
        code: "VALIDATION_FAILED",
      },
    };
  }
  const contingency = rupeesToPaise(String(formData.get("contingency") ?? ""));
  if (contingency === null) {
    return {
      error: {
        ...INITIAL_COMMERCIAL_ACTION_STATE,
        error: "Enter the contingency in rupees (up to 2 decimals).",
        fieldErrors: { contingency: "Enter a valid contingency amount." },
        code: "VALIDATION_FAILED",
      },
    };
  }
  const customerGstin = optionalText(formData, "customerGstin")?.toUpperCase() ?? null;
  const customerGstinError = gstinValidationError(customerGstin);
  if (customerGstinError) {
    return {
      error: {
        ...INITIAL_COMMERCIAL_ACTION_STATE,
        error: customerGstinError,
        fieldErrors: { customer_gstin: customerGstinError },
        code: "VALIDATION_FAILED",
      },
    };
  }
  return {
    payload: {
      lines: parsedLines.lines,
      valid_until: optionalText(formData, "validUntil"),
      terms: optionalText(formData, "terms"),
      description: optionalText(formData, "description"),
      customer_gstin: customerGstin,
      contingency_paise: contingency,
    },
  };
}

/** T14/§12 web preparation: create a draft quotation (preparers only). */
export async function createQuotationAction(
  _previous: CommercialActionState,
  formData: FormData,
): Promise<CommercialActionState> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const ticketId = String(formData.get("ticketId") ?? "").trim();
  if (!ticketId) {
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error: "Choose the ticket this quotation is for.",
      fieldErrors: { ticketId: "Choose the ticket this quotation is for." },
      code: "VALIDATION_FAILED",
    };
  }
  const built = quotationPayloadFromForm(formData);
  if ("error" in built) return built.error;
  let createdId = "";
  try {
    const created = await apiPost<{ id?: string }>(
      "/v1/quotations",
      { ticket_id: ticketId, ...built.payload },
      session.phone,
      idempotency(formData),
    );
    createdId = created?.id ?? "";
  } catch (error) {
    return actionError(error, "The quotation could not be created. Try again.");
  }
  if (!createdId) {
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error: "The quotation was saved but could not be opened. Return to the register.",
      code: "UNKNOWN",
    };
  }
  revalidatePath("/commercial");
  redirect(detailHref(createdId, "created"));
}

/** T14/§12 web preparation: edit a draft quotation (preparers only). */
export async function updateQuotationAction(
  _previous: CommercialActionState,
  formData: FormData,
): Promise<CommercialActionState> {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const quotationId = String(formData.get("quotationId") ?? "").trim();
  if (!quotationId) return { ...INITIAL_COMMERCIAL_ACTION_STATE, error: "The quotation was not valid." };
  const built = quotationPayloadFromForm(formData);
  if ("error" in built) return built.error;
  try {
    await apiPatch(
      `/v1/quotations/${encodeURIComponent(quotationId)}`,
      built.payload,
      session.phone,
      idempotency(formData),
    );
  } catch (error) {
    return actionError(error, "The quotation could not be updated. Try again.");
  }
  revalidatePath("/commercial");
  revalidatePath(`/commercial/quotations/${quotationId}`);
  redirect(detailHref(quotationId, "updated"));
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
  const poPan = optionalText(formData, "pan")?.toUpperCase() ?? null;
  const poGstin = optionalText(formData, "gstin")?.toUpperCase() ?? null;
  const poTaxErrors: Record<string, string> = {};
  const poGstinError = gstinValidationError(poGstin);
  if (poGstinError) poTaxErrors.gstin = poGstinError;
  const poPanError = panValidationError(poPan);
  if (poPanError) poTaxErrors.pan = poPanError;
  if (Object.keys(poTaxErrors).length > 0) {
    return {
      ...INITIAL_COMMERCIAL_ACTION_STATE,
      error: Object.values(poTaxErrors)[0],
      fieldErrors: poTaxErrors,
      code: "VALIDATION_FAILED",
    };
  }
  const payload = {
    quotation_id: quotationId,
    po_number: poNumber,
    po_date: optionalText(formData, "poDate"),
    billing_address: optionalText(formData, "billingAddress"),
    delivery_address: optionalText(formData, "deliveryAddress"),
    pan: poPan,
    gstin: poGstin,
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
  const session = await requireRole(PARTS_RELEASE_ROLES);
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
  const session = await requireRole(PARTS_RELEASE_ROLES);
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

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPatch, apiPost, apiUploadForm } from "@/infrastructure/api";
import { TICKET_APPROVER_ROLES, requireRole } from "@/infrastructure/auth";
import { decisionSchema } from "@/domain/schemas";
import type { ServiceReport, Ticket } from "@/domain/types";

export async function decideTicketAction(formData: FormData) {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const ticketId = String(formData.get("ticketId") ?? "");
  const parsed = decisionSchema.safeParse({
    decision: String(formData.get("decision") ?? ""),
    comment: String(formData.get("comment") ?? ""),
  });
  if (!ticketId || !parsed.success) {
    redirect("/tickets?error=The%20decision%20was%20not%20valid.");
  }
  const { decision, comment } = parsed.data;
  if ((decision === "return" || decision === "reject") && !comment) {
    const message =
      decision === "return"
        ? "Add a note explaining what needs correction."
        : "Add a note explaining why the ticket is rejected.";
    redirect(`/tickets/${ticketId}?error=${encodeURIComponent(message)}`);
  }

  try {
    await apiPost<Ticket>(
      `/v1/tickets/${ticketId}/decision`,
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
        ? error.code === "TICKET_NOT_PENDING_APPROVAL"
          ? "This ticket has already been decided."
          : error.code === "FORBIDDEN"
            ? "Your role cannot decide this ticket."
            : error.message
        : "The decision could not be saved.";
    redirect(`/tickets/${ticketId}?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/tickets");
  revalidatePath(`/tickets/${ticketId}`);
  redirect(`/tickets?decided=${decision}`);
}

export async function updateTicketBillingModeAction(formData: FormData) {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const ticketId = String(formData.get("ticketId") ?? "").trim();
  const billingMode = String(formData.get("billingMode") ?? "").trim();
  if (
    !ticketId ||
    !["customer_billable", "warranty", "contract", "internal"].includes(
      billingMode,
    )
  ) {
    redirect(
      `/tickets/${ticketId || ""}?error=${encodeURIComponent(
        "Choose customer billable, warranty, contract or internal.",
      )}`,
    );
  }
  try {
    await apiPatch<Ticket>(
      `/v1/tickets/${ticketId}/billing-mode`,
      { billing_mode: billingMode },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.code === "FORBIDDEN"
          ? "Your role cannot change the ticket billing mode."
          : error.message
        : "The ticket billing mode could not be updated.";
    redirect(`/tickets/${ticketId}?error=${encodeURIComponent(message)}`);
  }
  revalidatePath(`/tickets/${ticketId}`);
  revalidatePath("/tickets");
  redirect(`/tickets/${ticketId}?updated=billing`);
}

export async function regenerateServiceReportPdfAction(formData: FormData) {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const ticketId = String(formData.get("ticketId") ?? "");
  if (!ticketId) redirect("/tickets?error=The%20ticket%20was%20not%20valid.");
  try {
    await apiPost<ServiceReport>(
      `/v1/tickets/${ticketId}/service-report/pdf`,
      { force: true },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "The service report PDF could not be generated.";
    redirect(`/tickets/${ticketId}?error=${encodeURIComponent(message)}`);
  }
  revalidatePath(`/tickets/${ticketId}`);
  redirect(`/tickets/${ticketId}`);
}

export async function amendServiceReportAction(formData: FormData) {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const ticketId = String(formData.get("ticketId") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();
  const completionNotes = String(formData.get("completionNotes") ?? "").trim();
  if (!ticketId || !reason) {
    redirect(
      `/tickets/${ticketId}?error=${encodeURIComponent("Give a reason for the amendment.")}`,
    );
  }
  try {
    await apiPost<ServiceReport>(
      `/v1/tickets/${ticketId}/service-report/amend`,
      { reason, completion_notes: completionNotes || null },
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "The service report could not be amended.";
    redirect(`/tickets/${ticketId}?error=${encodeURIComponent(message)}`);
  }
  revalidatePath(`/tickets/${ticketId}`);
  redirect(`/tickets/${ticketId}`);
}

export async function uploadSignedReportCopyAction(formData: FormData) {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const ticketId = String(formData.get("ticketId") ?? "");
  const file = formData.get("file");
  if (!ticketId || !(file instanceof File) || file.size === 0) {
    redirect(
      `/tickets/${ticketId}?error=${encodeURIComponent("Choose the signed report scan to upload.")}`,
    );
  }
  const upload = new FormData();
  upload.set("file", file);
  try {
    await apiUploadForm<ServiceReport>(
      `/v1/tickets/${ticketId}/service-report/signed-copy`,
      upload,
      session.phone,
      crypto.randomUUID(),
    );
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "The signed copy could not be uploaded.";
    redirect(`/tickets/${ticketId}?error=${encodeURIComponent(message)}`);
  }
  revalidatePath(`/tickets/${ticketId}`);
  redirect(`/tickets/${ticketId}`);
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { ApiError, apiPost } from "@/infrastructure/api";
import { TICKET_APPROVER_ROLES, requireRole } from "@/infrastructure/auth";
import { decisionSchema } from "@/domain/schemas";
import type { Ticket } from "@/domain/types";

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
  if (decision === "return" && !comment) {
    redirect(
      `/tickets/${ticketId}?error=${encodeURIComponent("Add a note explaining what needs correction.")}`,
    );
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

import Link from "next/link";

import { CommercialNav } from "@/components/CommercialNav";
import {
  QuotationForm,
  type QuotationFormOption,
} from "@/components/QuotationForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import type { TicketList } from "@/domain/types";
import { apiGet } from "@/infrastructure/api";
import {
  COMMERCIAL_ROLES,
  TICKET_APPROVER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import {
  emptyQuotationLine,
  type QuotationFormValues,
} from "@/lib/commercial-actions";

export const metadata = { title: "New quotation" };

export const dynamic = "force-dynamic";

/**
 * T14/§12 web quotation preparation: draft create form for web preparers
 * (reporting_manager / system_admin). Accounts users reach this route through
 * the commercial union gate but do not prepare drafts.
 */
export default async function NewQuotationPage() {
  const session = await requireRole(COMMERCIAL_ROLES);
  const canPrepare = hasRole(session, TICKET_APPROVER_ROLES);

  let ticketOptions: QuotationFormOption[] = [];
  let materialOptions: QuotationFormOption[] = [];
  let loadError: string | null = null;
  if (canPrepare) {
    const [ticketsResult, materialsResult] = await Promise.allSettled([
      apiGet<TicketList>("/v1/tickets?limit=200", session.phone),
      apiGet<{ items?: { id: string; code: string; name: string }[] }>(
        "/v1/materials?limit=200",
        session.phone,
      ),
    ]);
    if (ticketsResult.status === "fulfilled") {
      ticketOptions = ticketsResult.value.items.map((ticket) => ({
        id: ticket.id,
        label: `${ticket.code} · ${ticket.centre_name ?? "Centre"} · ${ticket.status.replaceAll("_", " ")}`,
      }));
    } else {
      loadError =
        ticketsResult.reason instanceof Error
          ? ticketsResult.reason.message
          : "Tickets could not load.";
    }
    if (materialsResult.status === "fulfilled") {
      materialOptions = (materialsResult.value.items ?? []).map((material) => ({
        id: material.id,
        label: `${material.code} · ${material.name}`,
      }));
    }
  }

  const initial: QuotationFormValues = {
    ticketId: "",
    customerGstin: "",
    validUntil: "",
    terms: "",
    contingency: "",
    lines: [emptyQuotationLine("part")],
  };

  return (
    <>
      <PageHeader
        title="New quotation"
        subtitle="Prepare a draft quotation for a ticket: lines, validity, GSTIN, terms and contingency. The quotation is submitted for Accounts approval from the draft page; the server calculates GST."
        meta={
          <Link className="btn" href="/commercial">
            Back to register
          </Link>
        }
      />
      <CommercialNav active="register" canRegister />
      {!canPrepare ? (
        <div className="callout" role="note">
          <p>
            Web quotation preparation is restricted to reporting managers and
            system admins. Accounts users review and decide submitted
            quotations in the{" "}
            <Link className="inline-link" href="/commercial/approvals">
              Approval inbox
            </Link>
            .
          </p>
        </div>
      ) : (
        <Panel
          title="Draft quotation"
          aside={
            <span className="panel-aside">
              Contingency is added after GST; the number is assigned only when
              issued to the customer.
            </span>
          }
        >
          {loadError ? (
            <div className="banner banner-error" role="alert">
              {loadError} You can still enter the ticket UUID manually.
            </div>
          ) : null}
          <QuotationForm
            mode="create"
            initial={initial}
            tickets={ticketOptions}
            materials={materialOptions}
          />
        </Panel>
      )}
    </>
  );
}

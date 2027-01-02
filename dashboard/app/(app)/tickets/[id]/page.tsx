import Link from "next/link";
import { notFound } from "next/navigation";

import { AttachmentGrid } from "@/components/AttachmentGrid";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { TicketDecisionForm } from "@/components/TicketDecisionForm";
import { ApiError, apiGet } from "@/infrastructure/api";
import { TICKET_APPROVER_ROLES, requireRole } from "@/infrastructure/auth";
import { billingModeLabel, BILLING_MODE_OPTIONS } from "@/lib/commercial-release";
import { formatDateTime, statusLabel } from "@/lib/format";
import { movementQuantitySummary } from "@/lib/stock-movement";
import type {
  Attachment,
  Equipment,
  MaterialTransaction,
  MaterialTransactionList,
  ServiceReport,
  Ticket,
  TicketEvent,
} from "@/domain/types";

import {
  amendServiceReportAction,
  regenerateServiceReportPdfAction,
  updateTicketBillingModeAction,
  uploadSignedReportCopyAction,
} from "./actions";

const EVENT_LABELS: Record<string, string> = {
  "ticket.created": "Ticket created",
  "ticket.status_changed": "Status changed",
  "ticket.approve": "Approved by manager",
  "ticket.reject": "Rejected by manager",
  "ticket.return": "Returned for correction",
  "ticket.material_proposed": "Material proposed",
  "ticket.material_approve": "Material approved",
  "ticket.material_reject": "Material rejected",
  "ticket.billing_mode_changed": "Billing mode changed",
  "ticket.verification_issued": "Owner code issued",
  "ticket.verification_verified": "Owner verified",
  "ticket.verification_failed": "Owner verification failed",
  "ticket.completed": "Visit completed",
  "ticket.feedback": "Feedback received",
};

function eventLabel(eventType: string): string {
  if (EVENT_LABELS[eventType]) return EVENT_LABELS[eventType];
  return eventType
    .replace(/^ticket\./, "")
    .replaceAll("_", " ")
    .replace(/^./, (letter) => letter.toUpperCase());
}

function eventStatus(event: TicketEvent): string {
  if (event.from_status && event.to_status) {
    return `${statusLabel(event.from_status)} → ${statusLabel(event.to_status)}`;
  }
  if (event.to_status) return statusLabel(event.to_status);
  return "";
}

export const metadata = { title: "Ticket detail" };

export const dynamic = "force-dynamic";

async function loadSection<T>(
  request: Promise<T>,
  fallback: T,
  label: string,
  warnings: string[],
): Promise<T> {
  try {
    return await request;
  } catch (err) {
    // A missing optional record (404, e.g. report not yet generated) is a
    // normal empty state; auth/network/server failures are surfaced.
    if (err instanceof ApiError && err.status === 404) return fallback;
    warnings.push(label);
    return fallback;
  }
}


export default async function TicketPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; updated?: string }>;
}) {
  const session = await requireRole(TICKET_APPROVER_ROLES);
  const { id } = await params;
  const { error, updated } = await searchParams;

  let ticket: Ticket | null = null;
  let loadError: string | null = null;
  try {
    ticket = await apiGet<Ticket>(`/v1/tickets/${id}`, session.phone);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    loadError =
      err instanceof Error ? err.message : "The ticket could not load.";
  }

  if (!ticket) {
    return (
      <>
        <PageHeader title="Ticket unavailable" />
        <div className="banner banner-error" role="alert">
          {loadError ?? "The ticket could not load."}
        </div>
        <Link className="btn" href="/tickets">
          Back to tickets
        </Link>
      </>
    );
  }

  const sectionWarnings: string[] = [];
  const [materials, attachments, serviceReport, equipment] = await Promise.all([
    loadSection(
      apiGet<MaterialTransactionList>(
        `/v1/tickets/${ticket.id}/materials`,
        session.phone,
      ),
      { items: [], next_cursor: null },
      "materials",
      sectionWarnings,
    ),
    loadSection(
      apiGet<Attachment[]>(
        `/v1/tickets/${ticket.id}/attachments`,
        session.phone,
      ),
      [] as Attachment[],
      "evidence",
      sectionWarnings,
    ),
    loadSection(
      apiGet<ServiceReport>(
        `/v1/tickets/${ticket.id}/service-report`,
        session.phone,
      ),
      null,
      "service report",
      sectionWarnings,
    ),
    ticket.equipment_id
      ? loadSection(
          apiGet<Equipment>(
            `/v1/equipment/${ticket.equipment_id}`,
            session.phone,
          ),
          null,
          "linked equipment",
          sectionWarnings,
        )
      : Promise.resolve(null),
  ]);

  const lastDecision = [...ticket.events]
    .reverse()
    .find((event) =>
      ["ticket.approve", "ticket.reject", "ticket.return"].includes(
        event.event_type,
      ),
    );
  const location = ticket.location;

  return (
    <>
      <Breadcrumbs
        route="/tickets/[id]"
        roles={session.roles}
        currentLabel={ticket.code}
      />

      <PageHeader
        title={ticket.code}
        subtitle={`${ticket.service_type_label ?? "Service"} · ${
          ticket.centre_name ?? "Centre"
        }`}
        meta={
          <div className="header-pills">
            <StatusPill status={ticket.status} />
          </div>
        }
      />

      {updated === "billing" ? (
        <div className="banner banner-ok" role="status">
          Ticket billing mode updated. The change is recorded in the audit trail
          and ticket history.
        </div>
      ) : null}
      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}
      {sectionWarnings.length > 0 ? (
        <div className="banner banner-warn" role="status">
          Some sections could not be loaded for your role or session (
          {sectionWarnings.join(", ")}).{" "}
          <Link className="inline-link" href={`/tickets/${ticket.id}`}>
            Retry
          </Link>
        </div>
      ) : null}

      <div className="case-grid">
        <div className="case-main">
          <Panel title="Visit details">
            <dl className="kv two-col">
              <div>
                <dt>Centre</dt>
                <dd>
                  <Link
                    className="inline-link"
                    href={`/centres/${ticket.centre_id}`}
                  >
                    {ticket.centre_name ?? "Open centre record"}
                  </Link>
                </dd>
              </div>
              <div>
                <dt>Service purpose</dt>
                <dd>{ticket.service_type_label ?? "—"}</dd>
              </div>
              <div>
                <dt>Billing mode</dt>
                <dd>{billingModeLabel(ticket.billing_mode)}</dd>
              </div>
              <div>
                <dt>Equipment</dt>
                <dd>
                  {ticket.equipment_label ?? "Not linked"}
                  {equipment?.nameplate_attachment_id ? (
                    <div className="evidence-grid">
                      <a
                        className="evidence-item"
                        href={`/api/attachments/${equipment.nameplate_attachment_id}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={`/api/attachments/${equipment.nameplate_attachment_id}`}
                          alt="Equipment nameplate"
                          loading="lazy"
                        />
                        <span className="evidence-label">Nameplate</span>
                      </a>
                    </div>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt>Raised by</dt>
                <dd>{ticket.visitor_name ?? "—"}</dd>
              </div>
              <div>
                <dt>Raised</dt>
                <dd>{formatDateTime(ticket.created_at)}</dd>
              </div>
              <div>
                <dt>Approved</dt>
                <dd>{formatDateTime(ticket.approved_at)}</dd>
              </div>
              <div>
                <dt>Started</dt>
                <dd>{formatDateTime(ticket.started_at)}</dd>
              </div>
              <div>
                <dt>Completed</dt>
                <dd>{formatDateTime(ticket.completed_at)}</dd>
              </div>
              <div>
                <dt>Owner verification</dt>
                <dd>{statusLabel(ticket.verification_status)}</dd>
              </div>
              {ticket.job_outcome ? (
                <div>
                  <dt>Job outcome</dt>
                  <dd>
                    {statusLabel(ticket.job_outcome)}
                    {ticket.follow_up_date
                      ? ` · follow up ${ticket.follow_up_date}`
                      : ""}
                    {ticket.job_outcome_reason
                      ? ` — ${ticket.job_outcome_reason}`
                      : ""}
                  </dd>
                </div>
              ) : null}
            </dl>

            {ticket.summary ? (
              <div className="callout">
                <strong>Visit note</strong>
                <p>{ticket.summary}</p>
              </div>
            ) : null}

            {location &&
            location.latitude !== null &&
            location.longitude !== null ? (
              <div className="callout">
                <strong>Location at submission</strong>
                <p className="mono">
                  {location.latitude.toFixed(5)},{" "}
                  {location.longitude.toFixed(5)}
                  {location.accuracy !== null
                    ? ` · ±${Math.round(location.accuracy)} m`
                    : ""}
                </p>
              </div>
            ) : null}
          </Panel>

          <Panel
            title="Billing mode"
            aside={
              <span className="panel-aside">
                {billingModeLabel(ticket.billing_mode)}
              </span>
            }
          >
            <p className="decision-comment">
              Only customer-billable chargeable <strong>used</strong> or{" "}
              <strong>replaced</strong> consumption needs an approved
              quotation/PO parts release. Warranty, contract and internal
              tickets skip the customer release gate; damage, returns,
              adjustments, opening stock, receipts and transfers never need
              one.
            </p>
            <form action={updateTicketBillingModeAction} className="billing-mode-form">
              <input type="hidden" name="ticketId" value={ticket.id} />
              <div className="field">
                <label htmlFor="ticket-billing-mode">Ticket billing mode</label>
                <select
                  id="ticket-billing-mode"
                  name="billingMode"
                  defaultValue={ticket.billing_mode ?? "customer_billable"}
                >
                  {BILLING_MODE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <span className="field-hint">
                  Manager/system-admin change; recorded in ticket history and
                  audit.
                </span>
              </div>
              <div className="form-actions">
                <button className="btn" type="submit">
                  Update billing mode
                </button>
              </div>
            </form>
          </Panel>

          {ticket.completion_notes ? (
            <Panel title="Completion notes">
              <p className="decision-comment">{ticket.completion_notes}</p>
            </Panel>
          ) : null}

          {serviceReport ? (
            <Panel
              title="Service report"
              aside={
                <span className="panel-aside">
                  {serviceReport.report_number} · PDF{" "}
                  {serviceReport.pdf_status.replaceAll("_", " ")}
                </span>
              }
            >
              <dl className="kv two-col">
                <div>
                  <dt>Service Report No.</dt>
                  <dd>{serviceReport.report_number}</dd>
                </div>
                <div>
                  <dt>PDF template</dt>
                  <dd>{serviceReport.pdf_template_version ?? "—"}</dd>
                </div>
                <div>
                  <dt>PDF generated</dt>
                  <dd>{formatDateTime(serviceReport.pdf_generated_at)}</dd>
                </div>
                <div>
                  <dt>Signed copy</dt>
                  <dd>
                    {serviceReport.signed_uploaded_at
                      ? formatDateTime(serviceReport.signed_uploaded_at)
                      : "Not uploaded"}
                  </dd>
                </div>
              </dl>
              <div className="queue-toolbar">
                {serviceReport.pdf_status === "ready" ? (
                  <a
                    className="btn"
                    href={`/api/service-reports/${ticket.id}/pdf`}
                  >
                    Download PDF
                  </a>
                ) : null}
                <form action={regenerateServiceReportPdfAction}>
                  <input type="hidden" name="ticketId" value={ticket.id} />
                  <button className="btn" type="submit">
                    {serviceReport.pdf_status === "ready"
                      ? "Regenerate PDF"
                      : "Generate PDF"}
                  </button>
                </form>
                {serviceReport.signed_uploaded_at ? (
                  <a
                    className="btn"
                    href={`/api/service-reports/${ticket.id}/signed-copy`}
                  >
                    Download signed copy
                  </a>
                ) : null}
              </div>
              <form action={uploadSignedReportCopyAction} encType="multipart/form-data">
                <input type="hidden" name="ticketId" value={ticket.id} />
                <div className="field">
                  <label htmlFor="signed-copy">Signed customer copy (scan/photo)</label>
                  <input
                    id="signed-copy"
                    name="file"
                    type="file"
                    accept="image/*,application/pdf"
                    required
                  />
                </div>
                <button className="btn" type="submit">
                  Upload signed copy
                </button>
              </form>
              <form action={amendServiceReportAction}>
                <input type="hidden" name="ticketId" value={ticket.id} />
                <div className="field">
                  <label htmlFor="amend-reason">
                    Amend report (v{serviceReport.version} → keeps{" "}
                    {serviceReport.report_number})
                  </label>
                  <input
                    id="amend-reason"
                    name="reason"
                    type="text"
                    placeholder="Reason for amendment"
                    required
                  />
                </div>
                <div className="field">
                  <label htmlFor="amend-notes">
                    Corrected completion notes (optional)
                  </label>
                  <textarea
                    id="amend-notes"
                    name="completionNotes"
                    rows={3}
                  />
                </div>
                <button className="btn" type="submit">
                  Amend report
                </button>
              </form>
            </Panel>
          ) : null}

          <Panel
            title="Materials"
            aside={
              <span className="panel-aside">
                Stock changes only after inventory approval
              </span>
            }
          >
            {materials.items.length === 0 ? (
              <p className="muted">No materials recorded for this visit.</p>
            ) : (
              <ul className="material-list">
                {materials.items.map((item: MaterialTransaction) => (
                  <li key={item.id}>
                    <span>
                      <span className="queue-title">
                        {item.material_name ?? item.material_code ?? "Material"}
                      </span>
                      <span className="queue-sub">
                        {item.material_code ?? "—"} ·{" "}
                        {movementQuantitySummary(
                          item.transaction_type,
                          item.quantity,
                          item.unit,
                        )}
                      </span>
                    </span>
                    <StatusPill status={item.status} />
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title="Evidence">
            <AttachmentGrid items={attachments} />
          </Panel>

          <Panel title="Feedback">
            {ticket.feedback_rating !== null ? (
              <div className="decision-summary">
                <p className="decision-comment">
                  Rated {ticket.feedback_rating} out of 5
                  {ticket.feedback_text ? ` — ${ticket.feedback_text}` : ""}
                </p>
              </div>
            ) : (
              <p className="muted">No feedback recorded yet.</p>
            )}
          </Panel>

          <Panel title="History">
            {ticket.events.length === 0 ? (
              <p className="muted">No history has been recorded yet.</p>
            ) : (
              <ol className="event-list">
                {ticket.events.map((event) => (
                  <li className="event-item" key={event.id}>
                    <div className="event-title">{eventLabel(event.event_type)}</div>
                    <div className="event-meta">
                      {formatDateTime(event.created_at)}
                      {eventStatus(event) ? ` · ${eventStatus(event)}` : ""}
                    </div>
                    {event.comment ? (
                      <p className="event-comment">{event.comment}</p>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <aside className="case-side">
          <Panel title="Manager decision">
            {ticket.status === "pending_approval" ? (
              <TicketDecisionForm ticketId={ticket.id} />
            ) : (
              <div className="decision-summary">
                <StatusPill status={ticket.status} />
                <p className="decision-comment">
                  {lastDecision?.comment ??
                    "No manager note was recorded for this ticket."}
                </p>
                <dl className="kv">
                  <div>
                    <dt>Approval state</dt>
                    <dd>{statusLabel(ticket.approval_state)}</dd>
                  </div>
                  <div>
                    <dt>Decided</dt>
                    <dd>{formatDateTime(lastDecision?.created_at ?? null)}</dd>
                  </div>
                </dl>
              </div>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}

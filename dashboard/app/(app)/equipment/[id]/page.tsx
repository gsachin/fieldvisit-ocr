import Link from "next/link";
import { notFound } from "next/navigation";

import { StatusPill } from "@/components/StatusPill";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { ApiError, apiGet } from "@/infrastructure/api";
import {
  MODEL_REVIEW_ROLES,
  TICKET_APPROVER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import { formatDateTime, statusLabel } from "@/lib/format";
import {
  equipmentCentreLabel,
  equipmentReviewLabel,
  formatEquipmentDate,
  modelReviewStateLabel,
  nameplateAttachmentHref,
  reviewStatusTone,
} from "@/lib/model-review";
import type { EquipmentHistory } from "@/domain/types";

export const metadata = { title: "Equipment history" };

export const dynamic = "force-dynamic";

export default async function EquipmentHistoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(MODEL_REVIEW_ROLES);
  const { id } = await params;
  let history: EquipmentHistory | null = null;
  let error: string | null = null;
  try {
    history = await apiGet<EquipmentHistory>(
      `/v1/equipment/${encodeURIComponent(id)}/history`,
      session.phone,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    error =
      "The equipment history could not load. Check your connection and try again.";
  }
  if (!history && !error) notFound();
  const canOpenTickets = hasRole(session, TICKET_APPROVER_ROLES);

  if (!history) {
    return (
      <>
        <PageHeader title="Equipment history" />
        <div className="banner banner-error" role="alert">
          {error}
        </div>
        <Link className="btn" href="/equipment/review">
          Back to model review
        </Link>
      </>
    );
  }

  const equipment = history.equipment;
  const linkedModel =
    equipment.model_id !== null
      ? [equipment.model_code, equipment.model_name]
          .filter((value): value is string => Boolean(value))
          .join(" · ") || "Linked"
      : "No catalogue model linked";

  return (
    <>
      <PageHeader
        title="Equipment & service history"
        subtitle={equipmentReviewLabel(equipment)}
        meta={
          <>
            <span>{history.ticket_count}</span>
            <span className="meta-label">
              linked service {history.ticket_count === 1 ? "ticket" : "tickets"} visible
            </span>
          </>
        }
      />
      <p className="queue-toolbar">
        <Link
          className="btn"
          href={`/equipment/review?equipment=${encodeURIComponent(
            equipment.id,
          )}`}
        >
          ← Back to model review
        </Link>
      </p>

      <Panel title="Equipment" className="equipment-history-facts">
        <div className="equipment-review-grid">
          <div className="equipment-review-evidence">
            {equipment.nameplate_attachment_id ? (
              <a
                className="equipment-nameplate-link"
                href={nameplateAttachmentHref(
                  equipment.nameplate_attachment_id,
                )}
                target="_blank"
                rel="noreferrer"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={nameplateAttachmentHref(
                    equipment.nameplate_attachment_id,
                  )}
                  alt={`Nameplate photo for ${equipmentReviewLabel(
                    equipment,
                  )}`}
                  loading="lazy"
                />
                <span className="evidence-label">
                  Nameplate photo (opens full size)
                </span>
              </a>
            ) : (
              <p className="equipment-no-photo">No nameplate photo</p>
            )}
          </div>
          <dl className="kv two-col">
            <div>
              <dt>Centre</dt>
              <dd>
                <Link
                  className="inline-link"
                  href={`/centres/${equipment.centre_id}`}
                >
                  {equipmentCentreLabel(equipment)}
                </Link>
              </dd>
            </div>
            <div>
              <dt>Review state</dt>
              <dd>
                <StatusPill
                  status={reviewStatusTone(equipment.model_review_state)}
                  label={modelReviewStateLabel(equipment.model_review_state)}
                />
              </dd>
            </div>
            <div>
              <dt>Make</dt>
              <dd>{equipment.make ?? "—"}</dd>
            </div>
            <div>
              <dt>Serial number</dt>
              <dd>{equipment.serial_number ?? "—"}</dd>
            </div>
            <div>
              <dt>Asset reference</dt>
              <dd>{equipment.asset_ref ?? "—"}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>{equipment.status}</dd>
            </div>
            <div>
              <dt>Installed</dt>
              <dd>{formatEquipmentDate(equipment.install_date)}</dd>
            </div>
            <div>
              <dt>Warranty until</dt>
              <dd>{formatEquipmentDate(equipment.warranty_until)}</dd>
            </div>
            <div>
              <dt>Printed model</dt>
              <dd>{equipment.model_text ?? "—"}</dd>
            </div>
            <div>
              <dt>Catalogue model</dt>
              <dd>{linkedModel}</dd>
            </div>
            {equipment.model_reviewed_at ? (
              <div>
                <dt>Reviewed</dt>
                <dd>
                  {formatDateTime(equipment.model_reviewed_at)}
                  {equipment.model_reviewed_by_name
                    ? ` · ${equipment.model_reviewed_by_name}`
                    : ""}
                </dd>
              </div>
            ) : null}
            {equipment.model_review_note ? (
              <div>
                <dt>Review note</dt>
                <dd>{equipment.model_review_note}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      </Panel>

      <Panel title={`Service history (${history.ticket_count})`}>
        {history.tickets.length === 0 ? (
          <EmptyState
            title="No linked service tickets visible"
            body="No tickets linked to this equipment are visible for your role, or none have been recorded yet."
          />
        ) : (
          <div className="equipment-history-tickets">
            {history.tickets.map((ticket) => (
              <article
                key={ticket.id}
                className="equipment-history-ticket"
                aria-label={`Service ticket ${ticket.code}`}
              >
                <header className="equipment-history-ticket-head">
                  <h3 className="form-section-title">
                    {canOpenTickets ? (
                      <Link
                        className="inline-link"
                        href={`/tickets/${ticket.id}`}
                      >
                        {ticket.code}
                      </Link>
                    ) : (
                      ticket.code
                    )}
                  </h3>
                  <StatusPill status={ticket.status} />
                  <span className="muted">
                    {ticket.service_type_label ??
                      ticket.service_type_code ??
                      "Service"}
                  </span>
                </header>
                <dl className="kv two-col">
                  <div>
                    <dt>Created</dt>
                    <dd>{formatDateTime(ticket.created_at)}</dd>
                  </div>
                  <div>
                    <dt>Completed</dt>
                    <dd>{formatDateTime(ticket.completed_at)}</dd>
                  </div>
                  <div>
                    <dt>Verification</dt>
                    <dd>{statusLabel(ticket.verification_status)}</dd>
                  </div>
                  <div>
                    <dt>Engineer</dt>
                    <dd>{ticket.visitor_name ?? "—"}</dd>
                  </div>
                  {ticket.job_outcome ? (
                    <div>
                      <dt>Job outcome</dt>
                      <dd>{statusLabel(ticket.job_outcome)}</dd>
                    </div>
                  ) : null}
                  {ticket.feedback_rating !== null ? (
                    <div>
                      <dt>Feedback</dt>
                      <dd>
                        {ticket.feedback_rating}/5
                        {ticket.feedback_text
                          ? ` · ${ticket.feedback_text}`
                          : ""}
                      </dd>
                    </div>
                  ) : null}
                </dl>
                {ticket.completion_notes ? (
                  <p className="body-text">
                    <strong>Completion notes:</strong>{" "}
                    {ticket.completion_notes}
                  </p>
                ) : null}
                {ticket.materials.length > 0 ? (
                  <div>
                    <h4 className="subhead">Materials ({ticket.materials.length})</h4>
                    <ul className="plain-list">
                      {ticket.materials.map((material) => (
                        <li key={material.id}>
                          {material.material_code ?? "—"} ·{" "}
                          {material.material_name ?? "Material"} ·{" "}
                          {material.transaction_type} · {material.quantity}{" "}
                          {material.unit} · {statusLabel(material.status)}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {ticket.attachments.length > 0 ? (
                  <div>
                    <h4 className="subhead">
                      Attachments ({ticket.attachments.length})
                    </h4>
                    <ul className="plain-list">
                      {ticket.attachments.map((attachment) =>
                        canOpenTickets ? (
                          <li key={attachment.id}>
                            <a
                              className="inline-link"
                              href={`/api/attachments/${encodeURIComponent(
                                attachment.id,
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {attachment.original_filename ??
                                statusLabel(attachment.kind)}
                            </a>{" "}
                            ({attachment.kind.replaceAll("_", " ")})
                          </li>
                        ) : (
                          <li key={attachment.id}>
                            {attachment.original_filename ??
                              statusLabel(attachment.kind)}{" "}
                            ({attachment.kind.replaceAll("_", " ")})
                          </li>
                        ),
                      )}
                    </ul>
                  </div>
                ) : null}
                {ticket.events.length > 0 ? (
                  <details className="equipment-history-events">
                    <summary>
                      Timeline ({ticket.events.length} events)
                    </summary>
                    <ol className="plain-list">
                      {ticket.events.map((event) => (
                        <li key={event.id}>
                          {formatDateTime(event.created_at)} ·{" "}
                          {statusLabel(event.event_type)}
                          {event.from_status || event.to_status
                            ? ` (${event.from_status ?? "—"} → ${
                                event.to_status ?? "—"
                              })`
                            : ""}
                          {event.comment ? ` · ${event.comment}` : ""}
                        </li>
                      ))}
                    </ol>
                  </details>
                ) : null}
              </article>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}

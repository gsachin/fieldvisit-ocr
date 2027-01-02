"use client";

import Link from "next/link";
import { Fragment, useState } from "react";

import type { AuditEvent } from "@/domain/types";
import {
  auditActorLabel,
  auditActorRolesText,
  auditEntityLabel,
  auditEventEntityLink,
  auditEventTicket,
  auditPayloadText,
  auditTimestampTitle,
} from "@/lib/audit";
import { formatDateTime, statusLabel } from "@/lib/format";

function CopyButton({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("failed");
    }
  }

  return (
    <span className="audit-copy-wrap">
      <button
        type="button"
        className="btn audit-copy"
        onClick={() => void copy()}
        aria-label={`Copy ${label}`}
      >
        Copy
      </button>
      <span className="field-hint" role="status" aria-live="polite">
        {state === "copied"
          ? "Copied"
          : state === "failed"
            ? "Copy failed"
            : ""}
      </span>
    </span>
  );
}

export function AuditViewer({
  events,
  canOpenTicket = false,
}: {
  events: AuditEvent[];
  canOpenTicket?: boolean;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (events.length === 0) {
    return (
      <div className="empty" role="status">
        <strong>No audit events match these filters</strong>
        <span>Clear or adjust the filters to see more events.</span>
      </div>
    );
  }
  return (
    <div
      className="audit-table-wrap"
      role="region"
      aria-label="Audit events table, horizontally scrollable"
      tabIndex={0}
    >
      <table className="audit-table">
        <caption className="sr-only">
          Audit events, newest first. Masked before/after details are available
          in the Details column.
        </caption>
        <thead>
          <tr>
            <th scope="col">When (IST)</th>
            <th scope="col">Actor</th>
            <th scope="col">Action</th>
            <th scope="col">Entity</th>
            <th scope="col">Reason / note</th>
            <th scope="col">Request ID</th>
            <th scope="col">Details</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => {
            const expanded = Boolean(open[event.id]);
            const panelId = `audit-viewer-panel-${event.id}`;
            const entityLink = auditEventEntityLink(event);
            const ticket = auditEventTicket(event);
            const roles = auditActorRolesText(event);
            const beforeStatus =
              typeof event.before?.status === "string"
                ? event.before.status
                : null;
            const afterStatus =
              typeof event.after?.status === "string"
                ? event.after.status
                : null;
            const statusChanged =
              beforeStatus && afterStatus && beforeStatus !== afterStatus;
            const beforeText = auditPayloadText(event.before);
            const afterText = auditPayloadText(event.after);
            return (
              <Fragment key={event.id}>
                <tr className="audit-table-row">
                  <td className="audit-time-cell">
                    <time
                      dateTime={event.created_at}
                      title={auditTimestampTitle(event.created_at)}
                    >
                      {formatDateTime(event.created_at)}
                    </time>
                  </td>
                  <td>
                    <span className="audit-actor-name">
                      {auditActorLabel(event)}
                    </span>
                    <span className="queue-sub">
                      {roles || "—"}
                      {event.actor_phone_masked
                        ? ` · ${event.actor_phone_masked}`
                        : ""}
                    </span>
                  </td>
                  <td>
                    <code className="audit-action-label mono" title={event.action}>
                      {event.action}
                    </code>
                    <span className="queue-sub">
                      {statusLabel(event.action)}
                    </span>
                  </td>
                  <td>
                    {entityLink ? (
                      <Link className="inline-link" href={entityLink.href}>
                        {auditEntityLabel(event.entity)}
                      </Link>
                    ) : (
                      <span>{auditEntityLabel(event.entity)}</span>
                    )}
                    <span className="queue-sub mono" title={event.entity_id}>
                      {event.entity_id.slice(0, 8)}…
                    </span>
                  </td>
                  <td className="audit-summary-cell">
                    {event.summary}
                    {statusChanged ? (
                      <span className="pill pill-neutral">
                        {statusLabel(beforeStatus)} → {statusLabel(afterStatus)}
                      </span>
                    ) : null}
                    {event.reason ? (
                      <div className="queue-sub">Reason: {event.reason}</div>
                    ) : null}
                  </td>
                  <td className="audit-request-cell">
                    {event.request_id ? (
                      <>
                        <code className="audit-request-id">
                          {event.request_id}
                        </code>{" "}
                        <CopyButton
                          value={event.request_id}
                          label="request ID"
                        />
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn audit-expand"
                      aria-expanded={expanded}
                      aria-controls={panelId}
                      onClick={() =>
                        setOpen((previous) => ({
                          ...previous,
                          [event.id]: !previous[event.id],
                        }))
                      }
                    >
                      {expanded ? "Hide" : "Details"}
                    </button>
                  </td>
                </tr>
                <tr
                  id={panelId}
                  className="audit-detail-row"
                  hidden={!expanded}
                >
                  <td colSpan={7}>
                    <div className="audit-event-links">
                      {entityLink ? (
                        <Link className="inline-link" href={entityLink.href}>
                          {entityLink.label}
                        </Link>
                      ) : null}
                      {ticket ? (
                        canOpenTicket ? (
                          <Link
                            className="inline-link"
                            href={`/tickets/${ticket.id}`}
                          >
                            Ticket {ticket.code ?? ticket.id.slice(0, 8)}
                          </Link>
                        ) : (
                          <span className="muted">
                            Ticket {ticket.code ?? ticket.id.slice(0, 8)}
                          </span>
                        )
                      ) : null}
                      <span className="muted">
                        Raw action code: <code>{event.action}</code>
                      </span>
                    </div>
                    <div className="audit-diff-grid">
                      <div>
                        <div className="audit-pre-head">
                          <h4>Before (masked)</h4>
                          {event.before ? (
                            <CopyButton
                              value={beforeText}
                              label="before JSON"
                            />
                          ) : null}
                        </div>
                        <pre className="audit-json">{beforeText}</pre>
                      </div>
                      <div>
                        <div className="audit-pre-head">
                          <h4>After (masked)</h4>
                          {event.after ? (
                            <CopyButton
                              value={afterText}
                              label="after JSON"
                            />
                          ) : null}
                        </div>
                        <pre className="audit-json">{afterText}</pre>
                      </div>
                    </div>
                    <p className="field-hint">
                      Price/GST and cost/valuation values are masked according
                      to your role; sensitive recipient/contact fields are
                      removed for non-system-admin readers.
                    </p>
                  </td>
                </tr>
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

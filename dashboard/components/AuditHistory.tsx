"use client";

import Link from "next/link";
import { useState } from "react";

import type { AuditEvent } from "@/domain/types";
import {
  auditActorLabel,
  auditActorRolesText,
  auditEventEntityLink,
  auditEventTicket,
  auditPayloadText,
  auditTimestampTitle,
} from "@/lib/audit";
import { formatDateTime, statusLabel } from "@/lib/format";

function RequestIdCopy({ value }: { value: string }) {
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
    <span className="audit-request">
      <span className="muted">Request ID</span>{" "}
      <code>{value}</code>{" "}
      <button
        type="button"
        className="btn audit-copy"
        onClick={() => void copy()}
        aria-label={`Copy request ID ${value}`}
      >
        Copy
      </button>
      <span role="status" aria-live="polite" className="field-hint">
        {state === "copied"
          ? "Copied"
          : state === "failed"
            ? "Copy failed — select the ID manually."
            : ""}
      </span>
    </span>
  );
}

export function AuditHistory({
  events,
  canOpenTicket = false,
  showEntityLink = true,
}: {
  events: AuditEvent[];
  canOpenTicket?: boolean;
  showEntityLink?: boolean;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  if (events.length === 0) {
    return (
      <div className="empty" role="status">
        <strong>No history yet.</strong>
        <span>
          Material edits, stock movements, holds and decisions will appear
          here as they happen.
        </span>
      </div>
    );
  }
  return (
    <div className="audit-history">
      {events.map((event) => {
        const expanded = Boolean(open[event.id]);
        const panelId = `audit-panel-${event.id}`;
        const entityLink = showEntityLink
          ? auditEventEntityLink(event)
          : null;
        const ticket = auditEventTicket(event);
        const roles = auditActorRolesText(event);
        const beforeStatus =
          typeof event.before?.status === "string"
            ? event.before.status
            : null;
        const afterStatus =
          typeof event.after?.status === "string" ? event.after.status : null;
        const statusChanged =
          beforeStatus && afterStatus && beforeStatus !== afterStatus;
        return (
          <article className="audit-event" key={event.id}>
            <button
              type="button"
              className="audit-event-toggle"
              aria-expanded={expanded}
              aria-controls={panelId}
              onClick={() =>
                setOpen((previous) => ({
                  ...previous,
                  [event.id]: !previous[event.id],
                }))
              }
            >
              <span className="audit-event-summary">
                <span className="audit-event-title">{event.summary}</span>
                <span className="audit-event-meta">
                  <time
                    dateTime={event.created_at}
                    title={auditTimestampTitle(event.created_at)}
                  >
                    {formatDateTime(event.created_at)}
                  </time>
                  {" · "}
                  {auditActorLabel(event)}
                  {roles ? ` (${roles})` : ""}
                  {event.actor_phone_masked
                    ? ` · ${event.actor_phone_masked}`
                    : ""}
                  {event.reason ? ` · Reason: ${event.reason}` : ""}
                </span>
              </span>
              <span className="audit-event-tags">
                {statusChanged ? (
                  <span className="pill pill-neutral">
                    {statusLabel(beforeStatus)} → {statusLabel(afterStatus)}
                  </span>
                ) : null}
                <span className="pill pill-neutral">
                  {statusLabel(event.action)}
                </span>
                <span aria-hidden="true" className="audit-event-chev">
                  {expanded ? "▾" : "▸"}
                </span>
              </span>
            </button>
            <div
              id={panelId}
              className="audit-event-detail"
              hidden={!expanded}
            >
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
              </div>
              {event.reason ? (
                <p className="body-text">
                  <strong>Reason:</strong> {event.reason}
                </p>
              ) : null}
              <div className="audit-diff-grid">
                <div>
                  <h4>Before</h4>
                  <pre className="audit-json">
                    {auditPayloadText(event.before)}
                  </pre>
                </div>
                <div>
                  <h4>After</h4>
                  <pre className="audit-json">
                    {auditPayloadText(event.after)}
                  </pre>
                </div>
              </div>
              {event.request_id ? (
                <RequestIdCopy value={event.request_id} />
              ) : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}

import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import { APPROVER_ROLES, requireRole } from "@/infrastructure/auth";
import { relativeAge } from "@/lib/format";
import type { TicketList } from "@/domain/types";

const STATUSES = [
  "pending_approval",
  "approved",
  "in_progress",
  "completed",
] as const;
type Status = (typeof STATUSES)[number] | "all";

const FILTERS: { value: Status; label: string }[] = [
  { value: "pending_approval", label: "Pending approval" },
  { value: "approved", label: "Approved" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Completed" },
  { value: "all", label: "All" },
];

const DECIDED: Record<string, string> = {
  approve: "approved",
  reject: "rejected",
  return: "returned for correction",
};

export const dynamic = "force-dynamic";

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; decided?: string; error?: string }>;
}) {
  const session = await requireRole(APPROVER_ROLES);
  const params = await searchParams;
  const requested = params.status ?? "pending_approval";
  const status: Status =
    requested === "all" || (STATUSES as readonly string[]).includes(requested)
      ? (requested as Status)
      : "pending_approval";

  let data: TicketList | null = null;
  let error: string | null = null;
  try {
    const filter = status === "all" ? "" : `&status=${status}`;
    data = await apiGet<TicketList>(
      `/v1/tickets?limit=100${filter}`,
      session.phone,
    );
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The ticket queue could not load.";
  }

  const items = data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Service tickets"
        subtitle="Equipment visits waiting for a manager or already in progress."
        meta={
          <>
            <span>{items.length}</span>
            <span className="meta-label">{status.replaceAll("_", " ")}</span>
          </>
        }
      />

      {params.decided && DECIDED[params.decided] ? (
        <div className="banner banner-ok" role="status">
          Ticket {DECIDED[params.decided]}.
        </div>
      ) : null}
      {params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
        </div>
      ) : null}

      <div className="queue-toolbar">
        <div className="filters" aria-label="Filter by status">
          {FILTERS.map((entry) => (
            <Link
              key={entry.value}
              href={`/tickets?status=${entry.value}`}
              aria-current={entry.value === status ? "page" : undefined}
            >
              {entry.label}
            </Link>
          ))}
        </div>
      </div>

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}{" "}
          <Link className="inline-link" href={`/tickets?status=${status}`}>
            Retry
          </Link>
        </div>
      ) : null}

      {!error && items.length === 0 ? (
        <div className="queue">
          <EmptyState
            title="No tickets in this queue"
            body="Service tickets arrive here after a field user submits a visit from the Android app."
          />
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className="queue">
          <div className="queue-head" aria-hidden="true">
            <span>Ticket</span>
            <span>Centre / equipment</span>
            <span>Service / visitor</span>
            <span>Age</span>
            <span>Status</span>
            <span />
          </div>
          {items.map((ticket) => (
            <Link
              key={ticket.id}
              href={`/tickets/${ticket.id}`}
              className="queue-row"
            >
              <span className="queue-kind ticket-code">{ticket.code}</span>
              <span className="queue-centre">
                <span className="queue-title">
                  {ticket.centre_name ?? "Centre"}
                </span>
                <span className="queue-sub">
                  {ticket.equipment_label ?? "No equipment linked"}
                </span>
              </span>
              <span className="queue-person">
                {ticket.service_type_label ?? "Service"}
                {ticket.visitor_name ? ` · ${ticket.visitor_name}` : ""}
              </span>
              <span className="queue-age">
                {relativeAge(ticket.created_at)}
              </span>
              <span className="queue-status">
                <StatusPill status={ticket.status} />
              </span>
              <span className="queue-chev" aria-hidden="true">
                ›
              </span>
            </Link>
          ))}
        </div>
      ) : null}
    </>
  );
}

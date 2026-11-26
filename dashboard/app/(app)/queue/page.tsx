import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { KindBadge } from "@/components/KindBadge";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import { APPROVER_ROLES, requireRole } from "@/infrastructure/auth";
import {
  relativeAge,
  requestCentreName,
  requestDistrict,
} from "@/lib/format";
import type { ChangeRequestList } from "@/domain/types";

const STATUSES = ["pending", "approved", "returned", "rejected"] as const;
type Status = (typeof STATUSES)[number];

const DECIDED: Record<string, string> = {
  approve: "approved",
  reject: "rejected",
  return: "returned",
};

export const dynamic = "force-dynamic";

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; decided?: string; error?: string }>;
}) {
  const session = await requireRole(APPROVER_ROLES);
  const params = await searchParams;
  const requested = params.status ?? "pending";
  const status: Status = (STATUSES as readonly string[]).includes(requested)
    ? (requested as Status)
    : "pending";

  let data: ChangeRequestList | null = null;
  let error: string | null = null;
  try {
    data = await apiGet<ChangeRequestList>(
      `/v1/change-requests?status=${status}&limit=100`,
      session.phone,
    );
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The approval queue could not load.";
  }

  const items = data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Centre approvals"
        subtitle="Proposed centres and updates waiting for a decision."
        meta={
          <>
            <span>{items.length}</span>
            <span className="meta-label">{status}</span>
          </>
        }
      />

      {params.decided && DECIDED[params.decided] ? (
        <div className="banner banner-ok" role="status">
          Request {DECIDED[params.decided]}.
        </div>
      ) : null}
      {params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
        </div>
      ) : null}

      <div className="queue-toolbar">
        <div className="filters" aria-label="Filter by status">
          {STATUSES.map((entry) => (
            <Link
              key={entry}
              href={`/queue?status=${entry}`}
              aria-current={entry === status ? "page" : undefined}
            >
              {entry.charAt(0).toUpperCase() + entry.slice(1)}
            </Link>
          ))}
        </div>
      </div>

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}{" "}
          <Link className="inline-link" href={`/queue?status=${status}`}>
            Retry
          </Link>
        </div>
      ) : null}

      {!error && items.length === 0 ? (
        <div className="queue">
          <EmptyState
            title="No requests in this queue"
            body="New centre proposals arrive here after a field user submits them from the Android app."
          />
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className="queue">
          <div className="queue-head" aria-hidden="true">
            <span>Type</span>
            <span>Centre</span>
            <span>Requested by</span>
            <span>Age</span>
            <span>Status</span>
            <span />
          </div>
          {items.map((item) => (
            <Link
              key={item.id}
              href={`/queue/${item.id}`}
              className="queue-row"
            >
              <span className="queue-kind">
                <KindBadge kind={item.kind} />
              </span>
              <span className="queue-centre">
                <span className="queue-title">{requestCentreName(item)}</span>
                <span className="queue-sub">{requestDistrict(item)}</span>
              </span>
              <span className="queue-person">
                {item.requester_name ?? "Unknown requester"}
              </span>
              <span className="queue-age">
                {relativeAge(item.created_at)}
              </span>
              <span className="queue-status">
                <StatusPill status={item.status} />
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

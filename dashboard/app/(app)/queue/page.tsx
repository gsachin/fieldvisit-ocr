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
import {
  QUEUE_PAGE_LIMIT,
  QUEUE_STATUSES,
  decisionOutcomeLabel,
  isQueueDecision,
  parseQueueRequestId,
  parseQueueStatus,
  queueRequestHref,
  queueReturnTo,
  queueStatusLabel,
  validateQueueReturnTo,
} from "@/lib/queue";
import type { ChangeRequest, ChangeRequestList } from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    cursor?: string;
    decided?: string;
    request?: string;
    returnTo?: string;
    error?: string;
  }>;
}) {
  const session = await requireRole(APPROVER_ROLES);
  const params = await searchParams;
  const status = parseQueueStatus(params.status);
  const cursor = (params.cursor ?? "").trim() || null;
  const decided =
    params.decided && isQueueDecision(params.decided) ? params.decided : null;
  const decidedRequestId = parseQueueRequestId(params.request);

  const query = new URLSearchParams({
    status,
    limit: String(QUEUE_PAGE_LIMIT),
  });
  if (cursor) query.set("cursor", cursor);

  let data: ChangeRequestList | null = null;
  let error: string | null = null;
  try {
    data = await apiGet<ChangeRequestList>(
      `/v1/change-requests?${query.toString()}`,
      session.phone,
    );
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The approval queue could not load.";
  }

  let decidedRequest: ChangeRequest | null = null;
  if (decided && decidedRequestId) {
    try {
      decidedRequest = await apiGet<ChangeRequest>(
        `/v1/change-requests/${decidedRequestId}`,
        session.phone,
      );
    } catch {
      decidedRequest = null;
    }
  }

  const items = data?.items ?? [];
  const counts = data?.counts ?? {};
  const nextCursor = data?.next_cursor ?? null;
  const statusCount = counts[status];
  const returnTo = validateQueueReturnTo(
    queueReturnTo({ status, cursor }),
    status,
  );
  const pendingSuffix =
    counts.pending !== undefined ? ` (${counts.pending} left)` : "";
  const centreLinkId =
    decidedRequest?.duplicate_of_centre_id ?? decidedRequest?.centre_id ?? null;

  return (
    <>
      <PageHeader
        title="Centre approvals"
        subtitle="Proposed centres and updates waiting for a decision."
        meta={
          <>
            <span>{statusCount ?? "—"}</span>
            <span className="meta-label">{status}</span>
          </>
        }
      />

      {decided ? (
        <div id="queue-result" className="banner banner-ok" role="status">
          {decidedRequest ? (
            <>
              <strong>{requestCentreName(decidedRequest)}</strong>{" "}
              {decisionOutcomeLabel(decided)}.{" "}
              {["approve", "link_duplicate"].includes(decided) &&
              centreLinkId ? (
                <>
                  <Link
                    className="inline-link"
                    href={`/centres/${centreLinkId}`}
                  >
                    Open centre record
                  </Link>{" "}
                </>
              ) : null}
              {["return", "reject", "reject_duplicate"].includes(decided) ? (
                <>
                  <Link
                    className="inline-link"
                    href={queueRequestHref(
                      decidedRequest.id,
                      validateQueueReturnTo(params.returnTo, status),
                    )}
                  >
                    Open request
                  </Link>{" "}
                </>
              ) : null}
            </>
          ) : (
            <>Request {decisionOutcomeLabel(decided)}. </>
          )}
          <Link className="inline-link" href="/queue?status=pending">
            Back to pending{pendingSuffix}
          </Link>
        </div>
      ) : null}
      {params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
        </div>
      ) : null}

      <div className="queue-toolbar">
        <div className="filters" aria-label="Filter by status">
          {QUEUE_STATUSES.map((entry) => (
            <Link
              key={entry}
              href={`/queue?status=${entry}`}
              aria-current={entry === status ? "page" : undefined}
            >
              {queueStatusLabel(entry)}
              {counts[entry] !== undefined ? ` (${counts[entry]})` : ""}
            </Link>
          ))}
        </div>
      </div>

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}{" "}
          <Link
            className="inline-link"
            href={queueReturnTo({ status, cursor })}
          >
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
              href={queueRequestHref(item.id, returnTo)}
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
          {nextCursor || cursor ? (
            <div className="ledger-pager">
              <span className="muted">
                {items.length} shown
                {statusCount !== undefined ? ` of ${statusCount}` : ""}
              </span>
              {cursor ? (
                <Link
                  className="btn"
                  href={queueReturnTo({ status })}
                >
                  Newest first
                </Link>
              ) : null}
              {nextCursor ? (
                <Link
                  className="btn"
                  href={queueReturnTo({ status, cursor: nextCursor })}
                >
                  Load older
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

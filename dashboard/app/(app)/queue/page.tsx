import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { KindBadge } from "@/components/KindBadge";
import { QueueFocusBanner } from "@/components/QueueFocusBanner";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import { APPROVER_ROLES, requireRole } from "@/infrastructure/auth";
import {
  formatDateTime,
  relativeAge,
  requestCentreHeading,
  requestDistrict,
  utcTimestampTitle,
} from "@/lib/format";
import {
  QUEUE_KIND_OPTIONS,
  QUEUE_ORDER_OPTIONS,
  QUEUE_STATUSES,
  changeRequestFieldChips,
  decisionOutcomeLabel,
  isQueueDecision,
  parseQueueFilters,
  parseQueueRequestId,
  queueActiveFilterChips,
  queueAgeCue,
  queueMetaLabel,
  maskRequesterPhone,
  queueRequestHref,
  queueReturnTo,
  queueStatusLabel,
  returnedLoopLabel,
  validateQueueReturnTo,
} from "@/lib/queue";
import type { ChangeRequest, ChangeRequestList } from "@/domain/types";

export const metadata = { title: "Centre approvals" };

export const dynamic = "force-dynamic";

function snippet(value: string | null | undefined, max = 90): string {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export default async function QueuePage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    cursor?: string;
    kind?: string;
    q?: string;
    requester_phone?: string;
    centre_id?: string;
    order?: string;
    decided?: string;
    request?: string;
    returnTo?: string;
    error?: string;
  }>;
}) {
  const session = await requireRole(APPROVER_ROLES);
  const params = await searchParams;
  const parsed = parseQueueFilters({
    status: params.status,
    cursor: params.cursor,
    kind: params.kind,
    q: params.q,
    requester_phone: params.requester_phone,
    centre_id: params.centre_id,
    order: params.order,
  });
  const filters = parsed.filters;
  const status = filters.status;
  const decided =
    params.decided && isQueueDecision(params.decided) ? params.decided : null;
  const decidedRequestId = parseQueueRequestId(params.request);

  let data: ChangeRequestList | null = null;
  let error: string | null = parsed.error;
  if (!parsed.error) {
    try {
      data = await apiGet<ChangeRequestList>(
        `/v1/change-requests?${parsed.query}`,
        session.phone,
      );
    } catch (err) {
      error =
        err instanceof Error ? err.message : "The approval queue could not load.";
    }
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
  const filterReturnInput = {
    status,
    kind: filters.kind || undefined,
    q: filters.q || undefined,
    requesterPhone: filters.requester_phone || undefined,
    centreId: filters.centre_id || undefined,
    order: filters.order,
  };
  const returnTo = validateQueueReturnTo(
    queueReturnTo({ ...filterReturnInput, cursor: filters.cursor }),
    status,
  );
  const clearFiltersHref = queueReturnTo({ status, order: filters.order });
  const pendingSuffix =
    counts.pending !== undefined ? ` (${counts.pending} left)` : "";
  const centreLinkId =
    decidedRequest?.duplicate_of_centre_id ?? decidedRequest?.centre_id ?? null;
  const activeChips = queueActiveFilterChips(filters);
  const hasFilters = Boolean(
    filters.kind || filters.q || filters.requester_phone || filters.centre_id,
  );
  const subtitle =
    status === "pending"
      ? "Proposed centres and updates waiting for a decision."
      : status === "approved"
        ? "Centre proposals and updates approved by reviewers."
        : status === "returned"
          ? "Requests returned for correction until a fresh proposal is submitted."
          : "Centre proposals and updates rejected by reviewers.";
  const emptyCopy =
    status === "pending"
      ? {
          title: "Queue is clear — you're all caught up",
          body: "No pending centre proposals or updates need a decision right now.",
        }
      : status === "approved"
        ? {
            title: "No approved requests yet",
            body: "Approved centre proposals and updates will appear here.",
          }
        : status === "returned"
          ? {
              title: "Nothing returned for correction",
              body: "Requests returned to the field team appear here until a corrected proposal is submitted.",
            }
          : {
              title: "No rejected requests yet",
              body: "Rejected centre proposals and updates will appear here.",
            };

  return (
    <>
      <PageHeader
        title="Centre approvals"
        subtitle={subtitle}
        meta={
          <>
            <span className="queue-meta-count">{statusCount ?? "—"}</span>
            <span className="meta-label">{queueMetaLabel(status)}</span>
          </>
        }
      />

      {decided ? (
        <QueueFocusBanner id="queue-result" role="status" tone="ok">
          {decidedRequest ? (
            <>
              <strong>{requestCentreHeading(decidedRequest)}</strong>{" "}
              {decisionOutcomeLabel(decided)}.{" "}
              {decidedRequest.requester_phone ? (
                <>
                  Requester notified:{" "}
                  <span className="mono">
                    {maskRequesterPhone(decidedRequest.requester_phone)}
                  </span>
                  .{" "}
                </>
              ) : null}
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
        </QueueFocusBanner>
      ) : null}
      {params.error ? (
        <QueueFocusBanner role="alert" tone="error">
          {params.error}
        </QueueFocusBanner>
      ) : null}

      <p className="report-scope-note" role="note">
        Centre proposals and updates are reviewed here. Decisions are recorded
        against your reviewer account and the requester is notified.
      </p>
      <details className="inline-help queue-help">
        <summary>How decisions work</summary>
        <ul>
          <li>
            <strong>Approve</strong> creates or updates the approved centre
            record and increments its version where applicable.
          </li>
          <li>
            <strong>Return for correction</strong> requires a reviewer note;
            the requester must submit a fresh request.
          </li>
          <li>
            <strong>Reject</strong> requires a reviewer note and closes the
            request without changing the centre.
          </li>
          <li>
            <strong>Duplicate resolution</strong> links the proposal to an
            existing centre or rejects it as a duplicate with a note.
          </li>
          <li>The requester is notified when a decision is recorded.</li>
        </ul>
      </details>

      <div className="queue-toolbar">
        <nav className="filters" aria-label="Change request status">
          {QUEUE_STATUSES.map((entry) => (
            <Link
              key={entry}
              href={queueReturnTo({
                status: entry,
                kind: filters.kind || undefined,
                q: filters.q || undefined,
                requesterPhone: filters.requester_phone || undefined,
                centreId: filters.centre_id || undefined,
              })}
              aria-current={entry === status ? "page" : undefined}
            >
              {queueStatusLabel(entry)}
              {counts[entry] !== undefined ? ` (${counts[entry]})` : ""}
            </Link>
          ))}
        </nav>
      </div>

      <section
        className="queue-priority-summary"
        aria-label="Queue priority summary"
      >
        <div className="priority-summary-card">
          <span className="priority-summary-label">Pending approvals</span>
          <span className="priority-summary-value">
            {counts.pending ?? 0}
          </span>
          <span className="priority-hint">Waiting for reviewer decision</span>
        </div>
        <div className="priority-summary-card">
          <span className="priority-summary-label">
            Returned awaiting new submission
          </span>
          <span className="priority-summary-value">
            {counts.returned ?? 0}
          </span>
          <span className="priority-hint">
            Field team must submit a fresh request
          </span>
        </div>
      </section>

      <form
        className="ledger-filters queue-filters"
        action="/queue"
        method="get"
        aria-label="Filter approval queue"
      >
        <input type="hidden" name="status" value={status} />
        <div className="field">
          <label htmlFor="queue-q">Search</label>
          <input
            id="queue-q"
            name="q"
            type="search"
            maxLength={100}
            defaultValue={filters.q}
            placeholder="Centre, code, district, requester or request ID"
          />
        </div>
        <div className="field">
          <label htmlFor="queue-kind">Type</label>
          <select id="queue-kind" name="kind" defaultValue={filters.kind}>
            {QUEUE_KIND_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="queue-requester">Requester phone</label>
          <input
            id="queue-requester"
            name="requester_phone"
            type="tel"
            maxLength={24}
            defaultValue={filters.requester_phone}
            placeholder="+91…"
          />
        </div>
        <div className="field">
          <label htmlFor="queue-centre">Centre ID</label>
          <input
            id="queue-centre"
            name="centre_id"
            defaultValue={filters.centre_id}
            placeholder="Centre UUID"
          />
        </div>
        <div className="field">
          <label htmlFor="queue-order">Order</label>
          <select id="queue-order" name="order" defaultValue={filters.order}>
            {QUEUE_ORDER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="ledger-actions">
          <button className="btn btn-primary" type="submit">
            Apply filters
          </button>
          {activeChips.length > 0 ? (
            <Link className="btn" href={clearFiltersHref}>
              Clear filters
            </Link>
          ) : null}
        </div>
      </form>

      {activeChips.length > 0 ? (
        <div
          className="commercial-active-filters queue-active-filters"
          aria-label="Active filters"
        >
          <span className="muted">Active filters:</span>
          {activeChips.map((chip) => (
            <Link key={chip.key} className="filter-chip" href={chip.href}>
              {chip.label} <span aria-hidden="true">×</span>
            </Link>
          ))}
          <Link className="inline-link" href={clearFiltersHref}>
            Clear all
          </Link>
        </div>
      ) : null}

      {error ? (
        <QueueFocusBanner role="alert" tone="error">
          {error}{" "}
          <Link
            className="inline-link"
            href={clearFiltersHref}
          >
            Reset filters
          </Link>
        </QueueFocusBanner>
      ) : null}

      {!error && items.length === 0 ? (
        <div className="queue">
          <EmptyState
            title={emptyCopy.title}
            body={emptyCopy.body}
            action={
              <div className="decision-actions">
                {hasFilters ? (
                  <Link className="btn" href={clearFiltersHref}>
                    Clear filters
                  </Link>
                ) : null}
                {status !== "pending" ? (
                  <Link className="btn" href="/queue?status=pending">
                    View pending queue
                  </Link>
                ) : null}
              </div>
            }
          />
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className="queue">
          <div className="queue-head" aria-hidden="true">
            <span>Type</span>
            <span>Centre</span>
            <span>Requested by</span>
            <span>{status === "pending" ? "Age" : "Received"}</span>
            <span>Status</span>
            <span />
          </div>
          {items.map((item) => {
            const fieldChips = changeRequestFieldChips(item);
            const evidence =
              item.evidence_count ??
              item.submission_summary?.attachment_count ??
              0;
            const ageCue = queueAgeCue(item);
            const loopLabel = returnedLoopLabel(item);
            const isDecided = item.status !== "pending";
            const reviewerNote = (item.decision_comment ?? "").trim();
            return (
              <div key={item.id} className="queue-row-wrap">
                <Link
                  href={queueRequestHref(item.id, returnTo)}
                  className="queue-row"
                >
                  <span className="queue-kind">
                    <KindBadge kind={item.kind} />
                  </span>
                  <span className="queue-centre">
                    <span className="queue-title">
                      {requestCentreHeading(item)}
                    </span>
                    <span className="queue-sub">
                      {requestDistrict(item)}
                      {item.reason ? ` · Reason: ${snippet(item.reason, 70)}` : ""}
                    </span>
                    <span className="queue-chips">
                      {fieldChips.map((label) => (
                        <span key={label} className="queue-chip">
                          {label}
                        </span>
                      ))}
                      <span className="queue-chip">Evidence: {evidence}</span>
                      {loopLabel ? (
                        <span
                          className={`queue-chip ${
                            loopLabel === "New proposal received"
                              ? "queue-chip-new"
                              : "queue-chip-return"
                          }`}
                        >
                          {loopLabel}
                        </span>
                      ) : null}
                    </span>
                    {isDecided && reviewerNote ? (
                      <span className="queue-sub queue-comment">
                        {item.status === "returned"
                          ? "Return note: "
                          : "Decision note: "}
                        {snippet(reviewerNote, 100)}
                      </span>
                    ) : null}
                  </span>
                  <span className="queue-person">
                    {item.requester_name ?? "Unknown requester"}
                    {isDecided ? (
                      <span className="queue-sub queue-decided-by">
                        Decided by {item.reviewer_name ?? "—"}
                        {item.decided_at
                          ? ` · ${relativeAge(item.decided_at)}`
                          : ""}
                      </span>
                    ) : null}
                  </span>
                  {isDecided ? (
                    <span className="queue-age queue-age-received">
                      <time
                        dateTime={item.created_at}
                        title={utcTimestampTitle(item.created_at)}
                      >
                        {formatDateTime(item.created_at)}
                      </time>
                    </span>
                  ) : (
                    <span
                      className={`queue-age ${ageCue ? "queue-age-old" : ""}`}
                    >
                      <time
                        dateTime={item.created_at}
                        title={utcTimestampTitle(item.created_at)}
                      >
                        {relativeAge(item.created_at)}
                      </time>
                      {ageCue ? (
                        <span className="queue-age-cue"> · {ageCue}</span>
                      ) : null}
                    </span>
                  )}
                  <span className="queue-status">
                    <StatusPill status={item.status} />
                  </span>
                  <span className="queue-chev" aria-hidden="true">
                    ›
                  </span>
                </Link>
                {item.superseded_by_request_id || item.supersedes_request_id ? (
                  <div className="queue-row-related">
                    {item.superseded_by_request_id ? (
                      <Link
                        className="inline-link"
                        href={queueRequestHref(
                          item.superseded_by_request_id,
                          returnTo,
                        )}
                      >
                        View resubmitted proposal
                      </Link>
                    ) : null}
                    {item.supersedes_request_id ? (
                      <Link
                        className="inline-link"
                        href={queueRequestHref(
                          item.supersedes_request_id,
                          returnTo,
                        )}
                      >
                        View returned request
                      </Link>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
          {nextCursor || filters.cursor ? (
            <div className="ledger-pager">
              <span className="muted">
                {items.length} shown
                {statusCount !== undefined ? ` of ${statusCount}` : ""}
                {" · "}
                {filters.order === "oldest" ? "oldest first" : "newest first"}
              </span>
              {filters.cursor ? (
                <Link
                  className="btn"
                  href={queueReturnTo(filterReturnInput)}
                >
                  {filters.order === "oldest" ? "Oldest first" : "Newest first"}
                </Link>
              ) : null}
              {nextCursor ? (
                <Link
                  className="btn"
                  href={queueReturnTo({
                    ...filterReturnInput,
                    cursor: nextCursor,
                  })}
                >
                  {filters.order === "oldest" ? "Next page" : "Load older"}
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

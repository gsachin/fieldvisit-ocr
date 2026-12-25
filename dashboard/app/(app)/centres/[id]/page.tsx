import Link from "next/link";
import { notFound } from "next/navigation";

import { CentreCorrectionForm } from "@/components/CentreCorrectionForm";
import { ContactVerificationPanel } from "@/components/ContactVerificationPanel";
import { DiffTable } from "@/components/DiffTable";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { ApiError, apiGet } from "@/infrastructure/api";
import {
  APPROVER_ROLES,
  AUDIT_ROLES,
  CENTRE_ROLES,
  MASTER_DATA_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import { addressVerificationStatusLabel } from "@/lib/centre-correction";
import {
  addressVerificationHelp,
  centreCoordinates,
  centreServiceLabel,
  formatPhoneDisplay,
  mapDirectionsHref,
  phoneHref,
} from "@/lib/centre-detail";
import {
  centreRequestSummary,
  centreRequestsApiPath,
  centreRequestsHref,
  parseCentreRequestCursor,
  parseCentreRequestStatus,
} from "@/lib/centre-requests";
import { changeRequestDiffRows } from "@/lib/change-request-diff";
import { formatDateTime, formatValue, kindLabel } from "@/lib/format";
import { queueRequestHref } from "@/lib/queue";
import type {
  Centre,
  CentreContactVerification,
  ChangeRequest,
  ChangeRequestList,
} from "@/domain/types";

export const metadata = { title: "Centre detail" };

export const dynamic = "force-dynamic";

export default async function CentrePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    correction?: string;
    verification?: string;
    request_status?: string;
    requests_cursor?: string;
  }>;
}) {
  const session = await requireRole(CENTRE_ROLES);
  const { id } = await params;
  const { correction, request_status: requestStatusParam, requests_cursor } =
    await searchParams;
  const requestStatus = parseCentreRequestStatus(requestStatusParam);
  const requestCursor = parseCentreRequestCursor(requests_cursor);

  let centre: Centre | null = null;
  let error: string | null = null;
  try {
    centre = await apiGet<Centre>(`/v1/centres/${id}`, session.phone);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    error =
      err instanceof Error ? err.message : "The centre could not load.";
  }

  if (!centre) {
    return (
      <>
        <PageHeader title="Centre unavailable" />
        <div className="banner banner-error" role="alert">
          {error ?? "The centre could not load."}
        </div>
        <Link className="btn" href="/centres">
          Back to centres
        </Link>
      </>
    );
  }

  let verification: CentreContactVerification | null = null;
  try {
    verification = await apiGet<CentreContactVerification>(
      `/v1/centres/${id}/contact-verification`,
      session.phone,
    );
  } catch {
    verification = null;
  }
  let changeRequests: ChangeRequest[] = [];
  let changeRequestsNextCursor: string | null = null;
  let changeRequestCounts: Record<string, number> | null = null;
  let requestsError: string | null = null;
  try {
    const response = await apiGet<ChangeRequestList>(
      centreRequestsApiPath(id, {
        status: requestStatus,
        cursor: requestCursor,
      }),
      session.phone,
    );
    changeRequests = response.items ?? [];
    changeRequestsNextCursor = response.next_cursor ?? null;
    changeRequestCounts = response.counts ?? null;
  } catch (err) {
    requestsError =
      err instanceof Error ? err.message : "Change requests could not load.";
  }
  const canVerify = hasRole(session, APPROVER_ROLES);
  const canViewAudit = hasRole(session, AUDIT_ROLES);
  const canCorrect = hasRole(session, MASTER_DATA_ROLES);
  const requestSummary = centreRequestSummary(changeRequestCounts);
  // MDA-256: show current vs proposed values for a pending request on the
  // centre record itself, not only in the approval queue.
  const pendingRequests = changeRequests.filter(
    (item) => item.status === "pending",
  );
  const pendingNotOnPage = requestSummary
    ? (requestSummary.entries.find((entry) => entry.status === "pending")
        ?.count ?? 0) - pendingRequests.length
    : 0;
  const requestStatusLabel = requestStatus
    ? requestStatus.charAt(0).toUpperCase() + requestStatus.slice(1)
    : null;
  const coordinates = centreCoordinates(centre);
  const directionsHref = mapDirectionsHref(coordinates);
  const headerSubtitle =
    [
      centre.centre_code,
      centre.address.line1,
      centre.address.district,
      centre.address.pin ? `PIN ${centre.address.pin}` : null,
    ]
      .filter((part): part is string => Boolean(part && String(part).trim()))
      .join(" · ") || "—";

  return (
    <>
      <div className="crumb">
        <Link href="/centres">Centres</Link>
        <span aria-hidden="true">/</span>
        <span>{centre.centre_name}</span>
      </div>

      <PageHeader
        title={centre.centre_name}
        subtitle={headerSubtitle}
        meta={
          <div className="header-pills">
            <StatusPill status={centre.status} />
            <span className="mono">v{centre.version}</span>
          </div>
        }
      />

      <p className="report-scope-note" role="note">
        {canCorrect
          ? "You can propose corrections; approved changes are reviewed in the Centre approvals queue."
          : "Read-only centre view: master data admins or system admins can propose centre corrections."}{" "}
        {canVerify
          ? "You can review centre change requests and contact verification codes."
          : "Only approval roles can review centre requests or issue and verify contact codes."}
      </p>

      {correction === "1" ? (
        <div className="banner banner-ok" role="status">
          Correction request submitted — it is now in the{" "}
          <Link className="inline-link" href="/queue?status=pending">
            Centre approvals queue
          </Link>
          .
        </div>
      ) : null}

      <div className="case-grid">
        <div className="case-main">
          {pendingRequests.map((pending) => (
            <Panel
              key={pending.id}
              title="Pending change request"
              aside={<StatusPill status={pending.status} />}
            >
              <p className="body-text">
                {kindLabel(pending.kind)} request {pending.id.slice(0, 8)}
                {pending.requester_name
                  ? ` by ${pending.requester_name}`
                  : ""}{" "}
                · {formatDateTime(pending.created_at)}
                {canVerify ? (
                  <>
                    {" "}
                    <Link
                      className="inline-link"
                      href={queueRequestHref(
                        pending.id,
                        "/queue?status=pending",
                      )}
                    >
                      Review in approval queue
                    </Link>
                  </>
                ) : null}
              </p>
              {pending.reason ? (
                <p className="body-text">
                  <strong>Reason:</strong> {pending.reason}
                </p>
              ) : null}
              <DiffTable
                rows={changeRequestDiffRows(pending)}
                mode={pending.kind === "create" ? "create" : "update"}
              />
              {!canVerify ? (
                <p className="field-hint">
                  An approval role must review this request in the centre
                  approvals queue before the centre record changes.
                </p>
              ) : null}
            </Panel>
          ))}

          <Panel title="Address">
            <dl className="kv two-col">
              <div>
                <dt>Line 1</dt>
                <dd>{formatValue(centre.address.line1)}</dd>
              </div>
              <div>
                <dt>Line 2</dt>
                <dd>{formatValue(centre.address.line2)}</dd>
              </div>
              <div>
                <dt>Locality</dt>
                <dd>{formatValue(centre.address.locality)}</dd>
              </div>
              <div>
                <dt>District</dt>
                <dd>{formatValue(centre.address.district)}</dd>
              </div>
              <div>
                <dt>State</dt>
                <dd>{formatValue(centre.address.state)}</dd>
              </div>
              <div>
                <dt>PIN</dt>
                <dd>{formatValue(centre.address.pin)}</dd>
              </div>
              <div>
                <dt>Post office</dt>
                <dd>{formatValue(centre.address.post_office)}</dd>
              </div>
              {centre.address.post_office_name ? (
                <div>
                  <dt>Post office name</dt>
                  <dd>{formatValue(centre.address.post_office_name)}</dd>
                </div>
              ) : null}
              <div>
                <dt>Address verification</dt>
                <dd>
                  {addressVerificationStatusLabel(
                    centre.address.verification_status,
                  )}
                </dd>
              </div>
            </dl>
            <p className="field-hint">
              {addressVerificationHelp(centre.address.verification_status)}
            </p>
          </Panel>

          <Panel title="Services">
            {centre.services.length ? (
              <ul
                className="plain-list service-tags"
                aria-label="Services offered"
              >
                {centre.services.map((service, index) => {
                  const label = centreServiceLabel(service);
                  return label ? (
                    <li key={`${service}-${index}`}>
                      <span className="service-tag">{label}</span>
                    </li>
                  ) : null;
                })}
              </ul>
            ) : (
              <p className="muted">No services recorded.</p>
            )}
          </Panel>

          {canCorrect ? (
            <Panel
              title="Propose correction"
              aside={
                <span className="panel-aside">
                  Submits a request to the Centre approvals queue
                </span>
              }
            >
              <CentreCorrectionForm centre={centre} />
            </Panel>
          ) : null}
        </div>

        <aside className="case-side">
          <Panel title="Contact">
            <dl className="kv">
              <div>
                <dt>Owner</dt>
                <dd>{formatValue(centre.owner_name)}</dd>
              </div>
              <div>
                <dt>Contact</dt>
                <dd>{formatValue(centre.contact_name)}</dd>
              </div>
              <div>
                <dt>Phones</dt>
                <dd>
                  {centre.phones.length ? (
                    <ul className="plain-list phone-list">
                      {centre.phones.map((phone, index) => {
                        const href = phoneHref(phone);
                        const label = formatPhoneDisplay(phone) || phone;
                        return (
                          <li key={`${phone}-${index}`}>
                            {href ? (
                              <a className="inline-link mono" href={href}>
                                {label}
                              </a>
                            ) : (
                              <span className="mono">{label}</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div>
                <dt>Hours</dt>
                <dd>{formatValue(centre.working_hours)}</dd>
              </div>
              <div>
                <dt>Centre code</dt>
                <dd className="mono">{formatValue(centre.centre_code)}</dd>
              </div>
            </dl>
          </Panel>

          <Panel title="Tax identity">
            <dl className="kv">
              <div>
                <dt>GSTIN</dt>
                <dd className="mono">{formatValue(centre.gstin)}</dd>
              </div>
              <div>
                <dt>PAN</dt>
                <dd className="mono">{formatValue(centre.pan_masked)}</dd>
              </div>
            </dl>
            <p className="field-hint">
              PAN is shown masked only; the raw PAN is never displayed.
            </p>
          </Panel>

          <Panel title="Contact verification">
            <ContactVerificationPanel
              centreId={centre.id}
              status={verification}
              canApprove={canVerify}
              defaultPhone={centre.phones[0] ?? ""}
            />
          </Panel>

          <Panel title="Record">
            <dl className="kv">
              <div>
                <dt>Centre ID</dt>
                <dd className="mono">{centre.id}</dd>
              </div>
              <div>
                <dt>Version</dt>
                <dd>v{centre.version}</dd>
              </div>
              <div>
                <dt>Last approved</dt>
                <dd>{formatDateTime(centre.approved_at)}</dd>
              </div>
              <div>
                <dt>Updated</dt>
                <dd>{formatDateTime(centre.updated_at)}</dd>
              </div>
              <div>
                <dt>Coordinates</dt>
                <dd>
                  <span className="mono">
                    {coordinates
                      ? `${coordinates.latitude}, ${coordinates.longitude}`
                      : "—"}
                  </span>
                  {directionsHref ? (
                    <>
                      {" "}
                      <a
                        className="inline-link"
                        href={directionsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Get directions
                        <span aria-hidden="true"> ↗</span>
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </>
                  ) : null}
                </dd>
              </div>
            </dl>
            {canViewAudit ? (
              <p className="field-hint">
                <Link
                  className="inline-link"
                  href={`/audit?entity=centre&entity_id=${centre.id}`}
                >
                  View centre audit / version history
                </Link>
              </p>
            ) : null}
          </Panel>

          <Panel
            title="Change requests"
            aside={
              requestSummary
                ? requestSummary.total > 0
                  ? (
                      <span className="panel-aside">
                        {changeRequests.length} shown of{" "}
                        {requestSummary.total} total
                      </span>
                    )
                  : undefined
                : changeRequests.length > 0
                  ? (
                      <span className="panel-aside">
                        {changeRequests.length} shown
                      </span>
                    )
                  : undefined
            }
          >
            {requestSummary ? (
              <nav
                className="filters request-status-tabs"
                aria-label="Filter centre change requests by status"
              >
                <Link
                  href={centreRequestsHref(centre.id)}
                  aria-current={!requestStatus ? "page" : undefined}
                >
                  All ({requestSummary.total})
                </Link>
                {requestSummary.entries.map((entry) => (
                  <Link
                    key={entry.status}
                    href={centreRequestsHref(centre.id, {
                      status: entry.status,
                    })}
                    aria-current={
                      requestStatus === entry.status ? "page" : undefined
                    }
                  >
                    {entry.label} ({entry.count})
                  </Link>
                ))}
              </nav>
            ) : null}

            {requestsError ? (
              <div className="banner banner-error" role="alert">
                {requestsError}{" "}
                <Link
                  className="inline-link"
                  href={centreRequestsHref(centre.id, {
                    status: requestStatus,
                  })}
                >
                  Retry
                </Link>
              </div>
            ) : null}

            {!requestsError && pendingNotOnPage > 0 ? (
              <p className="field-hint">
                {pendingNotOnPage} pending request
                {pendingNotOnPage === 1 ? " is" : "s are"} not on this page.{" "}
                <Link
                  className="inline-link"
                  href={centreRequestsHref(centre.id, { status: "pending" })}
                >
                  View pending requests
                </Link>
              </p>
            ) : null}

            {!requestsError && changeRequests.length === 0 ? (
              <p className="muted">
                {requestStatusLabel
                  ? `No ${requestStatusLabel.toLowerCase()} change requests recorded for this centre.`
                  : "No change requests recorded for this centre yet."}
                {requestStatus ? (
                  <>
                    {" "}
                    <Link
                      className="inline-link"
                      href={centreRequestsHref(centre.id)}
                    >
                      View all requests
                    </Link>
                  </>
                ) : null}
              </p>
            ) : null}

            {changeRequests.length > 0 ? (
              <>
                <ul className="plain-list previous-requests">
                  {changeRequests.map((item) => (
                    <li key={item.id}>
                      <StatusPill status={item.status} />{" "}
                      {canVerify ? (
                        <Link
                          className="inline-link"
                          href={queueRequestHref(
                            item.id,
                            "/queue?status=pending",
                          )}
                        >
                          {kindLabel(item.kind)} request {item.id.slice(0, 8)}
                        </Link>
                      ) : (
                        <span>
                          {kindLabel(item.kind)} request {item.id.slice(0, 8)}
                        </span>
                      )}{" "}
                      · {formatDateTime(item.decided_at ?? item.created_at)}
                      {item.requester_name || item.requester_phone ? (
                        <span className="queue-sub">
                          Raised by{" "}
                          {item.requester_name ?? item.requester_phone}
                        </span>
                      ) : null}
                      {item.decided_at && item.reviewer_name ? (
                        <span className="queue-sub">
                          Decided by {item.reviewer_name}
                        </span>
                      ) : null}
                      {item.decision_comment ? (
                        <span className="queue-sub">
                          Note: {item.decision_comment}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
                {requestCursor || changeRequestsNextCursor ? (
                  <div className="ledger-pager">
                    <span className="muted">
                      {changeRequests.length} shown
                      {requestSummary
                        ? ` of ${requestSummary.total} total`
                        : ""}
                      {requestCursor ? " · older page" : ""}
                    </span>
                    <div className="decision-actions">
                      {requestCursor ? (
                        <Link
                          className="btn"
                          href={centreRequestsHref(centre.id, {
                            status: requestStatus,
                          })}
                        >
                          Newest requests
                        </Link>
                      ) : null}
                      {changeRequestsNextCursor ? (
                        <Link
                          className="btn"
                          href={centreRequestsHref(centre.id, {
                            status: requestStatus,
                            cursor: changeRequestsNextCursor,
                          })}
                        >
                          Older requests
                        </Link>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </>
            ) : null}
          </Panel>
        </aside>
      </div>
    </>
  );
}

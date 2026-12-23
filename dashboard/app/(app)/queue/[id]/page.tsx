import Link from "next/link";
import { notFound } from "next/navigation";

import { AttachmentGrid } from "@/components/AttachmentGrid";
import { DecisionForm } from "@/components/DecisionForm";
import { DiffTable, type DiffRow } from "@/components/DiffTable";
import { MatchList } from "@/components/MatchList";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { ApiError, apiGet, apiPost } from "@/infrastructure/api";
import {
  APPROVER_ROLES,
  AUDIT_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import {
  addressText,
  formatDateTime,
  kindLabel,
  proposedAddress,
  proposedCentre,
  relativeAge,
  requestCentreCode,
  requestCentreHeading,
  requestCentreName,
  requestDistrict,
  utcTimestampTitle,
} from "@/lib/format";
import {
  queueRequestHref,
  validateQueueReturnTo,
  type QueueStatus,
} from "@/lib/queue";
import type {
  AddressValues,
  Attachment,
  Centre,
  CentreValues,
  ChangeRequest,
  ChangeRequestList,
  MatchResponse,
  ReadinessDuplicate,
  Submission,
} from "@/domain/types";

const CENTRE_LABELS: Record<string, string> = {
  centre_name: "Centre name",
  centre_code: "Centre code",
  owner_name: "Owner",
  contact_name: "Contact person",
  phones: "Phones",
  services: "Services",
  working_hours: "Working hours",
  gstin: "GSTIN",
  pan_masked: "PAN (masked)",
  pan_present: "PAN present",
};

const ADDRESS_LABELS: Record<string, string> = {
  line1: "Address line 1",
  line2: "Address line 2",
  locality: "Locality",
  district: "District",
  state: "State",
  pin: "PIN",
  post_office: "Post office",
  post_office_name: "Post office name",
};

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


function createRows(request: ChangeRequest): DiffRow[] {
  const centre = request.proposed_values.centre ?? {};
  const address = request.proposed_values.address ?? {};
  const location = request.proposed_values.location ?? {};
  return [
    ...Object.entries(CENTRE_LABELS).map(([key, label]) => ({
      label,
      proposed: centre[key as keyof CentreValues],
    })),
    ...Object.entries(ADDRESS_LABELS).map(([key, label]) => ({
      label,
      proposed: address[key as keyof AddressValues],
    })),
    { label: "Latitude", proposed: location.latitude ?? centre.latitude },
    { label: "Longitude", proposed: location.longitude ?? centre.longitude },
  ];
}

function updateRows(request: ChangeRequest): DiffRow[] {
  const previousCentre = request.previous_values?.centre ?? {};
  const previousAddress = request.previous_values?.address ?? {};
  const changes = request.proposed_values.changes ?? {};
  const rows: DiffRow[] = Object.entries(changes).map(([key, value]) => ({
    label: CENTRE_LABELS[key] ?? key,
    current: previousCentre[key as keyof CentreValues],
    proposed: value,
    changed: true,
  }));
  const address = request.proposed_values.address;
  if (address) {
    for (const [key, label] of Object.entries(ADDRESS_LABELS)) {
      if (key in address) {
        rows.push({
          label,
          current: previousAddress[key as keyof AddressValues],
          proposed: address[key as keyof AddressValues],
          changed: true,
        });
      }
    }
  }
  return rows;
}

function matchBody(request: ChangeRequest) {
  const centre = proposedCentre(request);
  const address = proposedAddress(request);
  const location = request.proposed_values.location ?? {};
  return {
    centre_name: centre.centre_name ?? "",
    phones: centre.phones ?? [],
    pin: address.pin ?? null,
    address_text: addressText(address),
    latitude: location.latitude ?? centre.latitude ?? null,
    longitude: location.longitude ?? centre.longitude ?? null,
  };
}

function DecisionSummary({ request }: { request: ChangeRequest }) {
  return (
    <div className="decision-summary">
      <StatusPill status={request.status} />
      <p className="decision-comment">
        {request.decision_comment ?? "No reviewer note was recorded."}
      </p>
      <dl className="kv">
        <div>
          <dt>Reviewer</dt>
          <dd>{request.reviewer_name ?? "—"}</dd>
        </div>
        <div>
          <dt>Decided</dt>
          <dd>{formatDateTime(request.decided_at)}</dd>
        </div>
        {request.centre_id ? (
          <div>
            <dt>Centre</dt>
            <dd>
              <Link
                className="inline-link"
                href={`/centres/${request.centre_id}`}
              >
                Open centre record
              </Link>
            </dd>
          </div>
        ) : null}
        {request.duplicate_of_centre_id ? (
          <div>
            <dt>Duplicate of</dt>
            <dd>
              <Link
                className="inline-link"
                href={`/centres/${request.duplicate_of_centre_id}`}
              >
                Open existing centre
              </Link>
            </dd>
          </div>
        ) : null}
      </dl>
    </div>
  );
}

export default async function RequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; returnTo?: string }>;
}) {
  const session = await requireRole(APPROVER_ROLES);
  const { id } = await params;
  const { error, returnTo: returnToRaw } = await searchParams;

  let request: ChangeRequest | null = null;
  let loadError: string | null = null;
  try {
    request = await apiGet<ChangeRequest>(
      `/v1/change-requests/${id}`,
      session.phone,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    loadError =
      err instanceof Error ? err.message : "The request could not load.";
  }

  const fallbackReturnTo = validateQueueReturnTo(
    returnToRaw,
    (request?.status ?? "pending") as QueueStatus,
  );
  if (!request) {
    return (
      <>
        <PageHeader title="Request unavailable" />
        <div className="banner banner-error" role="alert">
          {loadError ?? "The request could not load."}
        </div>
        <Link className="btn" href={fallbackReturnTo}>
          Back to the queue
        </Link>
      </>
    );
  }
  const returnTo = validateQueueReturnTo(
    returnToRaw,
    request.status as QueueStatus,
  );

  const sectionWarnings: string[] = [];
  const submission = request.submission_id
    ? await loadSection(
        apiGet<Submission>(
          `/v1/submissions/${request.submission_id}`,
          session.phone,
        ),
        null,
        "submission evidence",
        sectionWarnings,
      )
    : null;
  const attachments = submission
    ? await loadSection(
        apiGet<Attachment[]>(
          `/v1/submissions/${submission.id}/attachments`,
          session.phone,
        ),
        [] as Attachment[],
        "evidence photos",
        sectionWarnings,
      )
    : [];
  const matches = await loadSection(
    apiPost<MatchResponse>(
      "/v1/centres/match",
      matchBody(request),
      session.phone,
    ),
    null,
    "duplicate-centre matches",
    sectionWarnings,
  );

  const centreRecordId = request.centre_id;
  const centreRecord = centreRecordId
    ? await loadSection(
        apiGet<Centre>(`/v1/centres/${centreRecordId}`, session.phone),
        null,
        "centre record",
        sectionWarnings,
      )
    : null;
  const previousRequests = centreRecordId
    ? await loadSection(
        apiGet<ChangeRequestList>(
          `/v1/change-requests?centre_id=${centreRecordId}&limit=20`,
          session.phone,
        ),
        { items: [] as ChangeRequest[], next_cursor: null, counts: {} },
        "previous requests for this centre",
        sectionWarnings,
      )
    : null;

  const rows =
    request.kind === "create" ? createRows(request) : updateRows(request);
  const readiness = request.readiness ?? null;
  const storedDuplicateId =
    request.duplicate_candidate_id ??
    request.proposed_values.duplicate_candidate_id ??
    null;
  const duplicateCandidates: ReadinessDuplicate[] =
    request.kind !== "create"
      ? []
      : readiness && readiness.duplicates.length > 0
        ? readiness.duplicates
        : (matches?.candidates ?? [])
            .filter((candidate) => candidate.centre_id !== request.centre_id)
            .map((candidate) => ({
              centre_id: candidate.centre_id,
              centre_name: candidate.centre_name,
              centre_code: candidate.centre_code ?? null,
              score: candidate.score,
              reasons: candidate.reasons,
            }));
  const blockers = readiness?.blockers ?? [];
  const approveBlocked = readiness ? !readiness.ready : false;
  const expectedVersion =
    request.previous_values?.centre_version !== undefined
      ? Number(request.previous_values.centre_version)
      : (readiness?.expected_centre_version ?? null);
  const currentVersion = centreRecord?.version ?? readiness?.current_centre_version ?? null;
  const staleVersion =
    expectedVersion !== null &&
    currentVersion !== null &&
    expectedVersion !== currentVersion;
  const canViewAudit = hasRole(session, AUDIT_ROLES);
  const lastApproved =
    previousRequests?.items.find(
      (item) => item.status === "approved" && item.id !== request.id,
    ) ?? null;
  const flaggedCandidate = storedDuplicateId
    ? duplicateCandidates.find(
        (candidate) => candidate.centre_id === storedDuplicateId,
      )
    : null;

  return (
    <>
      <div className="crumb">
        <Link href={returnTo}>Centre approvals</Link>
        <span aria-hidden="true">/</span>
        <span>{kindLabel(request.kind)}</span>
      </div>

      <PageHeader
        title={requestCentreHeading(request)}
        subtitle={`${kindLabel(request.kind)} requested by ${
          request.requester_name ?? "an unknown user"
        } ${relativeAge(request.created_at)}.`}
        meta={
          <div className="header-pills">
            <StatusPill status={request.status} />
            <span className="mono">{request.id.slice(0, 8)}</span>
            {request.centre_id ? (
              <Link
                className="inline-link"
                href={`/centres/${request.centre_id}`}
              >
                Open centre record
              </Link>
            ) : null}
            <time
              dateTime={request.created_at}
              title={utcTimestampTitle(request.created_at)}
              className="muted"
            >
              {formatDateTime(request.created_at)}
            </time>
          </div>
        }
      />

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}
      {sectionWarnings.length > 0 ? (
        <div className="banner banner-warn" role="status">
          Some sections could not be loaded for your role or session (
          {sectionWarnings.join(", ")}).{" "}
          <Link className="inline-link" href={queueRequestHref(request.id, returnTo)}>
            Retry
          </Link>
        </div>
      ) : null}

      <div className="case-grid queue-case-grid">
        <div className="case-main">
          <Panel
            className="queue-panel-proposed"
            title="Proposed record"
            aside={
              <span className="panel-aside">
                {request.kind === "create"
                  ? "New master record"
                  : "Changes to the approved record"}
              </span>
            }
          >
            <DiffTable
              rows={rows}
              mode={request.kind === "create" ? "create" : "update"}
            />
          </Panel>

          {submission ? (
            <Panel
              className="queue-panel-submission"
              title="Submission"
              aside={
                <Link
                  className="inline-link"
                  href={`/submissions/${submission.id}`}
                >
                  Open full submission
                </Link>
              }
            >
              <dl className="kv">
                <div>
                  <dt>Received</dt>
                  <dd>{formatDateTime(submission.received_at)}</dd>
                </div>
                <div>
                  <dt>Sender</dt>
                  <dd className="mono">{submission.sender_phone}</dd>
                </div>
                <div>
                  <dt>Missing fields</dt>
                  <dd>
                    {submission.missing_fields.length
                      ? submission.missing_fields.join(", ")
                      : "None"}
                  </dd>
                </div>
              </dl>
              {submission.warnings.length ? (
                <div className="callout callout-warn">
                  <strong>Extraction warnings</strong>
                  <ul>
                    {submission.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </Panel>
          ) : null}
        </div>

        <aside className="case-side">
          {request.status === "pending" ? (
            <Panel
              className="queue-panel-readiness"
              title="Approval readiness"
              aside={
                <span className="panel-aside">
                  {readiness
                    ? readiness.ready
                      ? "Ready for approval"
                      : "Blocked"
                    : "Unavailable"}
                </span>
              }
            >
              {readiness ? (
                <div className="readiness">
                  <ul className="plain-list readiness-list">
                    {readiness.checks.map((check) => (
                      <li
                        key={check.key}
                        className={`readiness-check readiness-${check.status}`}
                      >
                        <StatusPill
                          status={
                            check.status === "blocked"
                              ? "rejected"
                              : check.status === "warning"
                                ? "pending"
                                : "approved"
                          }
                          label={
                            check.status === "blocked"
                              ? "Blocked"
                              : check.status === "warning"
                                ? "Warning"
                                : "OK"
                          }
                        />
                        <span>
                          <strong>{check.label}</strong>
                          {check.detail ? ` — ${check.detail}` : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {staleVersion ? (
                    <div className="callout callout-warn" role="alert">
                      <strong>Centre changed since this request was prepared.</strong>{" "}
                      The centre is now version {currentVersion}; this request was
                      prepared for version {expectedVersion}. Return it for
                      correction so a fresh request can be submitted.
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="muted">
                  Readiness checks are unavailable. Approve may fail if mandatory
                  fields, the centre code, tax IDs or the centre version are
                  invalid.
                </p>
              )}
            </Panel>
          ) : null}

          <Panel className="queue-panel-decision" title="Decision">
            {request.status === "pending" ? (
              <DecisionForm
                requestId={request.id}
                centreId={request.centre_id}
                returnTo={returnTo}
                approveBlocked={approveBlocked}
                blockers={blockers}
                duplicateCandidates={duplicateCandidates}
                flaggedDuplicateId={
                  request.kind === "create" ? storedDuplicateId : null
                }
              />
            ) : (
              <DecisionSummary request={request} />
            )}
          </Panel>

          {centreRecordId ? (
            <Panel
              className="queue-panel-previous"
              title="Previous requests for this centre"
              aside={
                centreRecord ? (
                  <span className="panel-aside">
                    v{centreRecord.version} · approved{" "}
                    {formatDateTime(centreRecord.approved_at)}
                  </span>
                ) : undefined
              }
            >
              {centreRecord ? (
                <dl className="kv">
                  <div>
                    <dt>Centre</dt>
                    <dd>
                      <Link
                        className="inline-link"
                        href={`/centres/${centreRecord.id}`}
                      >
                        {centreRecord.centre_name}
                      </Link>
                    </dd>
                  </div>
                  <div>
                    <dt>Current version</dt>
                    <dd>
                      v{centreRecord.version}
                      {expectedVersion !== null
                        ? ` · this request prepared for v${expectedVersion}`
                        : ""}
                    </dd>
                  </div>
                  <div>
                    <dt>Last approved change</dt>
                    <dd>
                      {lastApproved
                        ? `${formatDateTime(lastApproved.decided_at)} · ${
                            lastApproved.reviewer_name ?? "—"
                          }${
                            lastApproved.decision_comment
                              ? ` — ${lastApproved.decision_comment}`
                              : ""
                          }`
                        : `${formatDateTime(centreRecord.approved_at)} · ${
                            centreRecord.centre_name
                          }`}
                    </dd>
                  </div>
                  {staleVersion ? (
                    <div>
                      <dt>Version check</dt>
                      <dd>
                        <span className="field-error">
                          Stale — centre is now v{currentVersion}; request was
                          prepared for v{expectedVersion}.
                        </span>
                      </dd>
                    </div>
                  ) : null}
                </dl>
              ) : (
                <p className="muted">Centre record unavailable.</p>
              )}
              {canViewAudit && centreRecord ? (
                <p className="field-hint">
                  <Link
                    className="inline-link"
                    href={`/audit?entity=centre&entity_id=${centreRecord.id}`}
                  >
                    View centre audit / version history
                  </Link>
                </p>
              ) : null}
              {previousRequests ? (
                previousRequests.items.length === 0 ? (
                  <p className="muted">No requests recorded for this centre yet.</p>
                ) : (
                  <ul className="plain-list previous-requests">
                    {previousRequests.items.map((item) => (
                      <li key={item.id}>
                        <StatusPill status={item.status} />{" "}
                        <Link
                          className="inline-link"
                          href={queueRequestHref(item.id, returnTo)}
                        >
                          {kindLabel(item.kind)} request {item.id.slice(0, 8)}
                        </Link>{" "}
                        · {formatDateTime(item.decided_at ?? item.created_at)}
                        {item.reviewer_name ? ` · ${item.reviewer_name}` : ""}
                        {item.id === request.id ? (
                          <span className="queue-sub">This request</span>
                        ) : null}
                        {item.decision_comment ? (
                          <span className="queue-sub">
                            Note: {item.decision_comment}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )
              ) : (
                <p className="muted">Previous requests unavailable.</p>
              )}
            </Panel>
          ) : null}

          <Panel className="queue-panel-evidence" title="Evidence">
            <AttachmentGrid items={attachments} />
            {submission?.raw_ocr ? (
              <details className="ocr">
                <summary>OCR text</summary>
                <pre>{submission.raw_ocr}</pre>
              </details>
            ) : null}
          </Panel>

          <Panel className="queue-panel-duplicates" title="Possible duplicates">
            {storedDuplicateId ? (
              <p className="field-hint">
                Requester flagged a possible duplicate
                {flaggedCandidate
                  ? `: ${flaggedCandidate.centre_name}.`
                  : ` (centre ${storedDuplicateId.slice(0, 8)}).`}
              </p>
            ) : null}
            {matches ? (
              <MatchList
                candidates={matches.candidates}
                currentCentreId={request.centre_id}
                kind={request.kind}
              />
            ) : (
              <p className="muted">Duplicate check unavailable.</p>
            )}
          </Panel>

          <Panel className="queue-panel-request" title="Request">
            <dl className="kv">
              <div>
                <dt>Requester</dt>
                <dd>
                  {request.requester_name ?? "Unknown"}
                  {request.requester_phone ? (
                    <span className="mono subvalue">
                      {request.requester_phone}
                    </span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt>Received</dt>
                <dd>{formatDateTime(request.created_at)}</dd>
              </div>
              <div>
                <dt>District</dt>
                <dd>{requestDistrict(request)}</dd>
              </div>
              <div>
                <dt>Reason</dt>
                <dd>{request.reason ?? "—"}</dd>
              </div>
              <div>
                <dt>Request ID</dt>
                <dd className="mono">{request.id}</dd>
              </div>
              <div>
                <dt>Centre code</dt>
                <dd className="mono">
                  {requestCentreCode(request) ?? "Not assigned"}
                </dd>
              </div>
              {centreRecord ? (
                <div>
                  <dt>Centre version</dt>
                  <dd>
                    v{centreRecord.version}
                    {expectedVersion !== null
                      ? ` (request prepared for v${expectedVersion})`
                      : ""}
                  </dd>
                </div>
              ) : null}
              {storedDuplicateId ? (
                <div>
                  <dt>Flagged duplicate</dt>
                  <dd className="mono">{storedDuplicateId}</dd>
                </div>
              ) : null}
            </dl>
          </Panel>
        </aside>
      </div>
    </>
  );
}

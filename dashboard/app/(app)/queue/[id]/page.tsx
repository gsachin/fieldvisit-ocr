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
import { APPROVER_ROLES, requireRole } from "@/infrastructure/auth";
import {
  addressText,
  formatDateTime,
  kindLabel,
  proposedAddress,
  proposedCentre,
  relativeAge,
  requestCentreName,
} from "@/lib/format";
import type {
  AddressValues,
  Attachment,
  CentreValues,
  ChangeRequest,
  MatchResponse,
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
      </dl>
    </div>
  );
}

export default async function RequestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await requireRole(APPROVER_ROLES);
  const { id } = await params;
  const { error } = await searchParams;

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

  if (!request) {
    return (
      <>
        <PageHeader title="Request unavailable" />
        <div className="banner banner-error" role="alert">
          {loadError ?? "The request could not load."}
        </div>
        <Link className="btn" href="/queue">
          Back to the queue
        </Link>
      </>
    );
  }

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

  const rows =
    request.kind === "create" ? createRows(request) : updateRows(request);

  return (
    <>
      <div className="crumb">
        <Link href="/queue">Centre approvals</Link>
        <span aria-hidden="true">/</span>
        <span>{kindLabel(request.kind)}</span>
      </div>

      <PageHeader
        title={requestCentreName(request)}
        subtitle={`${kindLabel(request.kind)} requested by ${
          request.requester_name ?? "an unknown user"
        } ${relativeAge(request.created_at)}.`}
        meta={
          <div className="header-pills">
            <StatusPill status={request.status} />
            <span className="mono">{request.id.slice(0, 8)}</span>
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
          <Link className="inline-link" href={`/queue/${request.id}`}>
            Retry
          </Link>
        </div>
      ) : null}

      <div className="case-grid">
        <div className="case-main">
          <Panel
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
          <Panel title="Decision">
            {request.status === "pending" ? (
              <DecisionForm requestId={request.id} />
            ) : (
              <DecisionSummary request={request} />
            )}
          </Panel>

          <Panel title="Evidence">
            <AttachmentGrid items={attachments} />
            {submission?.raw_ocr ? (
              <details className="ocr">
                <summary>OCR text</summary>
                <pre>{submission.raw_ocr}</pre>
              </details>
            ) : null}
          </Panel>

          <Panel title="Possible duplicates">
            {matches ? (
              <MatchList
                candidates={matches.candidates}
                currentCentreId={request.centre_id}
              />
            ) : (
              <p className="muted">Duplicate check unavailable.</p>
            )}
          </Panel>

          <Panel title="Request">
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
                <dt>Reason</dt>
                <dd>{request.reason ?? "—"}</dd>
              </div>
              <div>
                <dt>Request ID</dt>
                <dd className="mono">{request.id}</dd>
              </div>
            </dl>
          </Panel>
        </aside>
      </div>
    </>
  );
}

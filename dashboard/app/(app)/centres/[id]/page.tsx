import Link from "next/link";
import { notFound } from "next/navigation";

import { CentreCorrectionForm } from "@/components/CentreCorrectionForm";
import { ContactVerificationPanel } from "@/components/ContactVerificationPanel";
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
import { formatDateTime, formatValue, kindLabel } from "@/lib/format";
import { queueRequestHref } from "@/lib/queue";
import type {
  Centre,
  CentreContactVerification,
  ChangeRequest,
  ChangeRequestList,
} from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function CentrePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ correction?: string; verification?: string }>;
}) {
  const session = await requireRole(CENTRE_ROLES);
  const { id } = await params;
  const { correction } = await searchParams;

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
  try {
    const response = await apiGet<ChangeRequestList>(
      `/v1/change-requests?centre_id=${id}&limit=20`,
      session.phone,
    );
    changeRequests = response.items;
  } catch {
    changeRequests = [];
  }
  const canVerify = hasRole(session, APPROVER_ROLES);
  const canViewAudit = hasRole(session, AUDIT_ROLES);
  const canCorrect = hasRole(session, MASTER_DATA_ROLES);

  return (
    <>
      <div className="crumb">
        <Link href="/centres">Centres</Link>
        <span aria-hidden="true">/</span>
        <span>{centre.centre_name}</span>
      </div>

      <PageHeader
        title={centre.centre_name}
        subtitle={centre.address.line1}
        meta={
          <div className="header-pills">
            <StatusPill status={centre.status} />
            <span className="mono">v{centre.version}</span>
          </div>
        }
      />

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
              <div>
                <dt>Verification</dt>
                <dd>{centre.address.verification_status}</dd>
              </div>
            </dl>
          </Panel>

          <Panel title="Services">
            {centre.services.length ? (
              <ul className="plain-list">
                {centre.services.map((service) => (
                  <li key={service}>{service}</li>
                ))}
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
                <dd className="mono">
                  {centre.phones.length ? centre.phones.join(", ") : "—"}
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
                <dt>Approved</dt>
                <dd>{formatDateTime(centre.approved_at)}</dd>
              </div>
              <div>
                <dt>Coordinates</dt>
                <dd className="mono">
                  {centre.latitude !== null && centre.longitude !== null
                    ? `${centre.latitude}, ${centre.longitude}`
                    : "—"}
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
              changeRequests.length > 0 ? (
                <span className="panel-aside">
                  {changeRequests.length} shown
                </span>
              ) : undefined
            }
          >
            {changeRequests.length === 0 ? (
              <p className="muted">
                No change requests recorded for this centre yet.
              </p>
            ) : (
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
                    {item.decision_comment ? (
                      <span className="queue-sub">
                        Note: {item.decision_comment}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}

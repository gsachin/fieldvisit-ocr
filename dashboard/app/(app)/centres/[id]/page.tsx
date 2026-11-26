import Link from "next/link";
import { notFound } from "next/navigation";

import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { ApiError, apiGet } from "@/infrastructure/api";
import { INTERNAL_ROLES, requireRole } from "@/infrastructure/auth";
import { formatDateTime, formatValue } from "@/lib/format";
import type { Centre } from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function CentrePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(INTERNAL_ROLES);
  const { id } = await params;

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

          <Panel title="Record">
            <dl className="kv">
              <div>
                <dt>Centre ID</dt>
                <dd className="mono">{centre.id}</dd>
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
          </Panel>
        </aside>
      </div>
    </>
  );
}

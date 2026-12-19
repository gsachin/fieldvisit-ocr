import Link from "next/link";
import { notFound } from "next/navigation";

import { MaterialDecisionForm } from "@/components/MaterialDecisionForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { ApiError, apiGet } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import { formatDateTime } from "@/lib/format";
import type { MaterialTransaction } from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function MaterialTransactionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const { id } = await params;
  const { error } = await searchParams;

  let item: MaterialTransaction | null = null;
  let loadError: string | null = null;
  try {
    item = await apiGet<MaterialTransaction>(
      `/v1/inventory/transactions/${id}`,
      session.phone,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    loadError =
      err instanceof Error ? err.message : "The movement could not load.";
  }

  if (!item) {
    return (
      <>
        <PageHeader title="Movement unavailable" />
        <div className="banner banner-error" role="alert">
          {loadError ?? "The movement could not load."}
        </div>
        <Link className="btn" href="/inventory">
          Back to inventory
        </Link>
      </>
    );
  }

  return (
    <>
      <div className="crumb">
        <Link href="/inventory">Inventory</Link>
        <span aria-hidden="true">/</span>
        <span>{item.material_code ?? "Material movement"}</span>
      </div>

      <PageHeader
        title={item.material_name ?? "Material movement"}
        subtitle={`${item.transaction_type} ${item.quantity} ${item.unit}${
          item.ticket_code ? ` · ${item.ticket_code}` : ""
        }`}
        meta={
          <div className="header-pills">
            <StatusPill status={item.status} />
            <span className="mono">{item.id.slice(0, 8)}</span>
          </div>
        }
      />

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="case-grid">
        <div className="case-main">
          <Panel title="Movement">
            <dl className="kv two-col">
              <div>
                <dt>Material</dt>
                <dd>{item.material_name ?? "—"}</dd>
              </div>
              <div>
                <dt>Code</dt>
                <dd className="mono">{item.material_code ?? "—"}</dd>
              </div>
              <div>
                <dt>Movement</dt>
                <dd>{item.transaction_type}</dd>
              </div>
              <div>
                <dt>Condition</dt>
                <dd>{item.condition ?? "—"}</dd>
              </div>
              <div>
                <dt>Quantity</dt>
                <dd className="mono">
                  {item.quantity} {item.unit}
                </dd>
              </div>
              <div>
                <dt>Stock location</dt>
                <dd>{item.stock_location ?? "Unassigned"}</dd>
              </div>
              <div>
                <dt>Submitted by</dt>
                <dd>{item.submitted_by_name ?? "—"}</dd>
              </div>
              <div>
                <dt>Submitted</dt>
                <dd>{formatDateTime(item.created_at)}</dd>
              </div>
              <div>
                <dt>Ticket</dt>
                <dd>
                  {item.ticket_id ? (
                    <Link
                      className="inline-link"
                      href={`/tickets/${item.ticket_id}`}
                    >
                      {item.ticket_code ?? "Open ticket"}
                    </Link>
                  ) : (
                    "No ticket"
                  )}
                </dd>
              </div>
              <div>
                <dt>Approved by</dt>
                <dd>{item.approved_by_name ?? "—"}</dd>
              </div>
              <div>
                <dt>Decided</dt>
                <dd>{formatDateTime(item.approved_at)}</dd>
              </div>
            </dl>

            {item.reason ? (
              <div className="callout">
                <strong>Reason</strong>
                <p>{item.reason}</p>
              </div>
            ) : null}
          </Panel>

          <Panel title="Material slip">
            {item.evidence_attachment_id ? (
              <a
                className="material-evidence"
                href={`/api/attachments/${item.evidence_attachment_id}`}
                target="_blank"
                rel="noreferrer"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/attachments/${item.evidence_attachment_id}`}
                  alt="Material slip"
                />
              </a>
            ) : (
              <p className="muted">No material slip was attached.</p>
            )}
          </Panel>
        </div>

        <aside className="case-side">
          <Panel title="Inventory decision">
            {item.status === "proposed" ? (
              <MaterialDecisionForm transactionId={item.id} />
            ) : (
              <div className="decision-summary">
                <StatusPill status={item.status} />
                <p className="decision-comment">
                  {item.status === "approved"
                    ? "Stock is updated from this approved movement."
                    : "This movement was rejected and does not change stock."}
                </p>
                <dl className="kv">
                  <div>
                    <dt>Decided by</dt>
                    <dd>{item.approved_by_name ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Decided</dt>
                    <dd>{formatDateTime(item.approved_at)}</dd>
                  </div>
                </dl>
              </div>
            )}
          </Panel>
        </aside>
      </div>
    </>
  );
}

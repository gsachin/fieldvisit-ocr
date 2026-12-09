import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { APPROVER_ROLES, requireRole } from "@/infrastructure/auth";
import { formatPaise } from "@/lib/finance-export";
import { relativeAge } from "@/lib/format";
import type { ApprovalInboxItem, ApprovalInboxList } from "@/domain/types";

import { decideCommercialApprovalAction } from "./actions";

export const dynamic = "force-dynamic";

function entityLabel(item: ApprovalInboxItem): string {
  if (item.entity_type === "purchase_order") {
    return `PO ${item.po_number ?? ""}`.trim();
  }
  return item.quotation_number ?? "Quotation (number assigned on approval)";
}

function amountText(item: ApprovalInboxItem): string {
  if (item.entity_type === "purchase_order") {
    const mismatch =
      item.po_mismatch_paise !== null && item.po_mismatch_paise !== 0
        ? ` · Δ ₹${formatPaise(Math.abs(item.po_mismatch_paise))}`
        : "";
    return `₹${formatPaise(item.po_value_paise ?? 0)}${mismatch}`;
  }
  return `₹${formatPaise(item.quotation_total_paise ?? 0)}`;
}

const DECIDED: Record<string, string> = {
  approved: "Step approved.",
  rejected: "Step rejected — the document returns to draft.",
};

/**
 * MOD-04 Slice C approval inbox: the sequence-ready commercial steps
 * the signed-in manager can decide right now (backend mirrors the
 * decide gates: role/delegation eligible, never own documents).
 */
export default async function CommercialApprovalInboxPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string; decided?: string; error?: string }>;
}) {
  const session = await requireRole(APPROVER_ROLES);
  const params = await searchParams;
  const cursor = params.cursor ?? "";

  const query = new URLSearchParams({ limit: "50" });
  if (cursor) query.set("cursor", cursor);

  let data: ApprovalInboxList | null = null;
  let error: string | null = null;
  try {
    data = await apiGet<ApprovalInboxList>(
      `/v1/commercial/approval-inbox?${query.toString()}`,
      session.phone,
    );
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The approval inbox could not load.";
  }

  const items = data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Approval inbox"
        subtitle="Quotation and purchase-order steps waiting on you, in chain order."
        meta={
          <>
            <span>{items.length}</span>
            <span className="meta-label">actionable now</span>
          </>
        }
      />

      {params.decided && DECIDED[params.decided] ? (
        <div className="banner banner-ok" role="status">
          {DECIDED[params.decided]}
        </div>
      ) : null}
      {params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
        </div>
      ) : null}

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}{" "}
          <Link className="inline-link" href="/commercial/approvals">
            Retry
          </Link>
        </div>
      ) : null}

      {!error && items.length === 0 ? (
        <div className="queue">
          <EmptyState
            title="Nothing waiting on you"
            body="Steps appear here when a colleague submits a quotation or PO whose chain reaches your role. Later steps unlock as earlier ones are decided."
          />
        </div>
      ) : null}

      {items.map((item) => (
        <Panel
          key={item.id}
          title={entityLabel(item)}
          aside={<span className="panel-aside">{relativeAge(item.created_at)}</span>}
        >
          <dl className="kv two-col">
            <div>
              <dt>Value</dt>
              <dd>{amountText(item)}</dd>
            </div>
            <div>
              <dt>Step</dt>
              <dd>
                {item.sequence_no} · {item.approver_role.replaceAll("_", " ")}
                {item.delegated_by ? ` (delegated by ${item.delegated_by})` : ""}
              </dd>
            </div>
            <div>
              <dt>Centre / ticket</dt>
              <dd>
                {item.ticket_id ? (
                  <Link className="inline-link" href={`/tickets/${item.ticket_id}`}>
                    {item.centre_name ?? "Centre"} · {item.ticket_code ?? "Ticket"}
                  </Link>
                ) : (
                  (item.centre_name ?? "—")
                )}
              </dd>
            </div>
            <div>
              <dt>Document</dt>
              <dd>
                {item.entity_type === "purchase_order" ? "Purchase order" : "Quotation"} ·{" "}
                {item.entity_status.replaceAll("_", " ")}
              </dd>
            </div>
          </dl>
          <form action={decideCommercialApprovalAction}>
            <input type="hidden" name="decisionId" value={item.id} />
            <div className="field">
              <label htmlFor={`reason-${item.id}`}>Reason (required to reject)</label>
              <input
                id={`reason-${item.id}`}
                name="reason"
                type="text"
                maxLength={500}
                placeholder="Optional for approval"
              />
            </div>
            <div className="queue-toolbar">
              <button className="btn btn-primary" type="submit" name="decision" value="approved">
                Approve step
              </button>
              <button className="btn" type="submit" name="decision" value="rejected">
                Reject step
              </button>
            </div>
          </form>
        </Panel>
      ))}

      {data?.next_cursor ? (
        <div className="queue-toolbar">
          <Link
            className="inline-link"
            href={`/commercial/approvals?cursor=${encodeURIComponent(data.next_cursor)}`}
          >
            Next page →
          </Link>
        </div>
      ) : null}

      <div className="queue-toolbar">
        <Link className="inline-link" href="/commercial">
          ← Commercial register
        </Link>
      </div>
    </>
  );
}

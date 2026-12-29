import Link from "next/link";

import { ApprovalDecisionForm } from "@/components/ApprovalDecisionForm";
import { AttachmentGrid } from "@/components/AttachmentGrid";
import { CommercialNav } from "@/components/CommercialNav";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import {
  COMMERCIAL_ROLES,
  TICKET_APPROVER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import { approvalOutcomeMessage } from "@/lib/commercial-approvals";
import {
  mismatchLabel,
  pdfStatusLabel,
  quotationGrandTotalPaise,
} from "@/lib/commercial-register";
import {
  formatDateTime,
  formatGstPercent,
  formatInrFromPaise,
  relativeAge,
  statusLabel,
} from "@/lib/format";
import type {
  ApprovalChain,
  ApprovalInboxItem,
  ApprovalInboxList,
  PurchaseOrder,
  Quotation,
} from "@/domain/types";

export const metadata = { title: "Commercial approvals" };

export const dynamic = "force-dynamic";

const DECIDED: Record<string, string> = {
  approved: "Step approved.",
  rejected: "Step rejected — the document returns to draft.",
};

function entityLabel(item: ApprovalInboxItem): string {
  if (item.entity_type === "purchase_order") {
    return `PO ${item.po_number ?? ""}`.trim();
  }
  return item.quotation_number
    ? `Quotation ${item.quotation_number}`
    : "Quotation (number assigned on issue)";
}

function formatQuantity(value: number | string | null | undefined): string {
  const number = Number(value);
  if (value === null || value === undefined || !Number.isFinite(number)) {
    return "—";
  }
  return number.toLocaleString("en-IN", { maximumFractionDigits: 3 });
}

function errorMessage(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message ? reason.message : fallback;
}

interface ReviewDetails {
  chain: ApprovalChain | null;
  chainError: string | null;
  quotation: Quotation | null;
  po: PurchaseOrder | null;
  documentError: string | null;
}

function ChainStepper({ chain }: { chain: ApprovalChain }) {
  if (chain.items.length === 0) {
    return (
      <p className="field-hint">No approval steps recorded for this document.</p>
    );
  }
  return (
    <ol className="approval-chain" aria-label="Approval chain steps">
      {chain.items.map((step) => (
        <li
          key={step.id}
          className={`approval-chain-step approval-step-${step.status}`}
          aria-current={step.status === "pending" ? "step" : undefined}
        >
          <span className="approval-chain-seq">{step.sequence_no}</span>
          <span className="approval-chain-role">
            {statusLabel(step.approver_role)}
            {step.on_behalf_of ? ` · on behalf of ${step.on_behalf_of}` : ""}
          </span>
          <StatusPill status={step.status} label={statusLabel(step.status)} />
          <span className="field-hint">
            {step.decided_at ? formatDateTime(step.decided_at) : "Waiting"}
            {step.reason ? ` — ${step.reason}` : ""}
          </span>
        </li>
      ))}
    </ol>
  );
}

function QuotationReview({ quotation }: { quotation: Quotation }) {
  const moneyMasked = quotation.total_paise === null;
  const hasContext = Boolean(
    quotation.description || (quotation.attachments?.length ?? 0) > 0,
  );
  return (
    <details className="approval-review" open>
      <summary>Review quotation before deciding</summary>
      <div className="approval-review-body">
        <dl className="kv two-col">
          <div>
            <dt>Quotation / version</dt>
            <dd>
              {quotation.number ?? "Number assigned on issue"} · v
              {quotation.version}
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <StatusPill status={quotation.status} />
            </dd>
          </div>
          <div>
            <dt>Requester</dt>
            <dd>{quotation.created_by_name ?? quotation.created_by ?? "—"}</dd>
          </div>
          <div>
            <dt>Engineer</dt>
            <dd>{quotation.engineer_name ?? quotation.engineer_id}</dd>
          </div>
          <div>
            <dt>Customer GSTIN</dt>
            <dd>{quotation.customer_gstin ?? "—"}</dd>
          </div>
          <div>
            <dt>Place of supply</dt>
            <dd>{quotation.place_of_supply_state_code ?? "—"}</dd>
          </div>
          <div>
            <dt>Valid until</dt>
            <dd>{quotation.valid_until ?? "—"}</dd>
          </div>
          <div>
            <dt>PDF</dt>
            <dd>
              <StatusPill
                status={quotation.pdf_status}
                label={pdfStatusLabel(quotation.pdf_status)}
              />
            </dd>
          </div>
          <div>
            <dt>Terms</dt>
            <dd>{quotation.terms ?? "—"}</dd>
          </div>
          <div>
            <dt>Internal note</dt>
            <dd>{quotation.description ?? "—"}</dd>
          </div>
        </dl>
        {!hasContext ? (
          <p className="field-hint">
            No internal note or files were added by the field engineer.
          </p>
        ) : null}
        <AttachmentGrid
          items={quotation.attachments ?? []}
          emptyText="No files were attached by the field engineer."
        />
        <div className="audit-table-wrap">
          <table className="audit-table commercial-detail-table">
            <caption className="sr-only">
              Quotation lines with quantity, rates, GST and tax
            </caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Description</th>
                <th scope="col">HSN / SAC</th>
                <th scope="col">Qty</th>
                <th scope="col">Rate</th>
                <th scope="col">Discount</th>
                <th scope="col">GST</th>
                <th scope="col">Taxable</th>
                <th scope="col">Tax</th>
              </tr>
            </thead>
            <tbody>
              {quotation.lines.map((line) => (
                <tr key={line.id}>
                  <td>{line.line_no}</td>
                  <td>{line.description}</td>
                  <td>{line.hsn_sac ?? "—"}</td>
                  <td className="mono">{formatQuantity(line.quantity)}</td>
                  <td className="mono">{formatInrFromPaise(line.rate_paise)}</td>
                  <td className="mono">
                    {formatInrFromPaise(line.discount_paise)}
                  </td>
                  <td className="mono">
                    {formatGstPercent(line.gst_rate_bp)}
                  </td>
                  <td className="mono">
                    {formatInrFromPaise(line.line_total_paise)}
                  </td>
                  <td className="mono">{formatInrFromPaise(line.tax_paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {moneyMasked ? (
          <p className="banner banner-warn" role="status">
            Pricing is hidden until this quotation is issued.
          </p>
        ) : null}
        <dl className="kv two-col commercial-totals">
          <div>
            <dt>Taxable value</dt>
            <dd className="mono">{formatInrFromPaise(quotation.taxable_paise)}</dd>
          </div>
          <div>
            <dt>CGST</dt>
            <dd className="mono">{formatInrFromPaise(quotation.cgst_paise)}</dd>
          </div>
          <div>
            <dt>SGST</dt>
            <dd className="mono">{formatInrFromPaise(quotation.sgst_paise)}</dd>
          </div>
          <div>
            <dt>IGST</dt>
            <dd className="mono">{formatInrFromPaise(quotation.igst_paise)}</dd>
          </div>
          <div>
            <dt>Total tax</dt>
            <dd className="mono">{formatInrFromPaise(quotation.tax_paise)}</dd>
          </div>
          <div>
            <dt>Total</dt>
            <dd className="mono">
              <strong>{formatInrFromPaise(quotation.total_paise)}</strong>
            </dd>
          </div>
          <div>
            <dt>Contingency (outside GST)</dt>
            <dd className="mono">
              {formatInrFromPaise(quotation.contingency_paise)}
            </dd>
          </div>
          <div>
            <dt>Grand total</dt>
            <dd className="mono">
              <strong>
                {formatInrFromPaise(quotationGrandTotalPaise(quotation))}
              </strong>
            </dd>
          </div>
        </dl>
      </div>
    </details>
  );
}

function PurchaseOrderReview({
  po,
  item,
}: {
  po: PurchaseOrder;
  item: ApprovalInboxItem;
}) {
  const mismatch = mismatchLabel(po.mismatch_paise ?? item.po_mismatch_paise);
  return (
    <details className="approval-review" open>
      <summary>Review purchase order before deciding</summary>
      <div className="approval-review-body">
        <dl className="kv two-col">
          <div>
            <dt>PO number / date</dt>
            <dd>
              {po.po_number} · {po.po_date ?? "No PO date"}
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <StatusPill status={po.status} />
            </dd>
          </div>
          <div>
            <dt>PO value</dt>
            <dd className="mono">{formatInrFromPaise(po.value_paise)}</dd>
          </div>
          <div>
            <dt>Quotation total</dt>
            <dd className="mono">
              {formatInrFromPaise(po.quotation_total_paise)}
            </dd>
          </div>
          <div>
            <dt>Mismatch</dt>
            <dd
              className={`mono ${
                po.mismatch_paise !== 0 ? "commercial-mismatch-flag" : ""
              }`}
            >
              {mismatch ?? "—"}
            </dd>
          </div>
          <div>
            <dt>Exception reason</dt>
            <dd>
              {po.exception_reason ?? item.exception_reason ?? "None recorded"}
            </dd>
          </div>
          <div>
            <dt>Customer GSTIN</dt>
            <dd>{po.gstin ?? "—"}</dd>
          </div>
          <div>
            <dt>PAN (masked)</dt>
            <dd>{po.pan_masked ?? "—"}</dd>
          </div>
          <div>
            <dt>Contact</dt>
            <dd>{po.contact ?? "—"}</dd>
          </div>
          <div>
            <dt>Terms</dt>
            <dd>{po.terms ?? "—"}</dd>
          </div>
        </dl>
        {po.document_attachment_id ? (
          <p>
            <a
              className="inline-link"
              href={`/api/attachments/${po.document_attachment_id}`}
              target="_blank"
              rel="noreferrer"
            >
              Open PO document
            </a>
          </p>
        ) : (
          <p className="field-hint">No PO document attached.</p>
        )}
        <div className="audit-table-wrap">
          <table className="audit-table commercial-detail-table">
            <caption className="sr-only">
              Purchase order lines with quantity, rates and tax
            </caption>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Description</th>
                <th scope="col">HSN / SAC</th>
                <th scope="col">Qty</th>
                <th scope="col">Rate</th>
                <th scope="col">GST</th>
                <th scope="col">Taxable</th>
                <th scope="col">Tax</th>
                <th scope="col">Total</th>
              </tr>
            </thead>
            <tbody>
              {po.lines.map((line) => (
                <tr key={line.id}>
                  <td>{line.line_no}</td>
                  <td>{line.description}</td>
                  <td>{line.hsn_sac ?? "—"}</td>
                  <td className="mono">{formatQuantity(line.quantity)}</td>
                  <td className="mono">{formatInrFromPaise(line.rate_paise)}</td>
                  <td className="mono">
                    {formatGstPercent(line.gst_rate_bp)}
                  </td>
                  <td className="mono">{formatInrFromPaise(line.taxable_paise)}</td>
                  <td className="mono">{formatInrFromPaise(line.tax_paise)}</td>
                  <td className="mono">{formatInrFromPaise(line.total_paise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </details>
  );
}

async function loadReviewDetails(
  item: ApprovalInboxItem,
  phone: string,
): Promise<ReviewDetails> {
  const isQuotation = item.entity_type === "quotation";
  const detailPath = isQuotation
    ? `/v1/quotations/${encodeURIComponent(item.entity_id)}`
    : `/v1/purchase-orders/${encodeURIComponent(item.entity_id)}`;
  const chainPath = isQuotation
    ? `/v1/quotations/${encodeURIComponent(item.entity_id)}/approvals`
    : `/v1/purchase-orders/${encodeURIComponent(item.entity_id)}/approvals`;
  const [detailResult, chainResult] = await Promise.allSettled([
    apiGet<Quotation | PurchaseOrder>(detailPath, phone),
    apiGet<ApprovalChain>(chainPath, phone),
  ]);
  return {
    chain: chainResult.status === "fulfilled" ? chainResult.value : null,
    chainError:
      chainResult.status === "rejected"
        ? errorMessage(chainResult.reason, "The approval chain could not load.")
        : null,
    quotation:
      isQuotation && detailResult.status === "fulfilled"
        ? (detailResult.value as Quotation)
        : null,
    po:
      !isQuotation && detailResult.status === "fulfilled"
        ? (detailResult.value as PurchaseOrder)
        : null,
    documentError:
      detailResult.status === "rejected"
        ? errorMessage(detailResult.reason, "The document review could not load.")
        : null,
  };
}

export default async function CommercialApprovalInboxPage({
  searchParams,
}: {
  searchParams: Promise<{
    cursor?: string;
    decided?: string;
    doc?: string;
    error?: string;
  }>;
}) {
  const session = await requireRole(COMMERCIAL_ROLES);
  const params = await searchParams;
  const cursor = params.cursor ?? "";
  const canOpenTicket = hasRole(session, TICKET_APPROVER_ROLES);
  const canRegister = hasRole(session, TICKET_APPROVER_ROLES);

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
  const actionableCount = data?.actionable_count ?? items.length;
  const recentlyDecided = data?.recently_decided ?? [];
  const reviewDetails = await Promise.all(
    items.map((item) => loadReviewDetails(item, session.phone)),
  );
  const outcome = approvalOutcomeMessage(
    params.decided ?? null,
    params.doc ?? null,
  );

  return (
    <>
      <PageHeader
        title="Approval inbox"
        subtitle="Quotation and purchase-order steps waiting on you, in chain order. Review the document before deciding."
        meta={
          <>
            <span>{actionableCount}</span>
            <span className="meta-label">actionable now</span>
          </>
        }
      />
      <CommercialNav
        active="approvals"
        inboxCount={actionableCount}
        canRegister={canRegister}
      />

      {outcome ? (
        <div className="banner banner-ok" role="status">
          {outcome}
        </div>
      ) : params.decided && DECIDED[params.decided] ? (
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

      {items.map((item, index) => {
        const details = reviewDetails[index];
        const isQuotation = item.entity_type === "quotation";
        const label = entityLabel(item);
        const value = isQuotation
          ? formatInrFromPaise(item.quotation_total_paise)
          : formatInrFromPaise(item.po_value_paise);
        const mismatch = mismatchLabel(item.po_mismatch_paise);
        const quotationLinkId = item.quotation_id ?? (isQuotation ? item.entity_id : null);
        const requiresMismatchConfirm =
          !isQuotation &&
          item.po_mismatch_paise !== null &&
          item.po_mismatch_paise !== undefined &&
          item.po_mismatch_paise !== 0;
        return (
          <Panel
            key={item.id}
            title={label}
            aside={
              <span className="panel-aside">
                {relativeAge(item.created_at)} ·{" "}
                {statusLabel(item.approver_role)}
              </span>
            }
          >
            <dl className="kv two-col">
              <div>
                <dt>Value</dt>
                <dd>
                  {value}
                  {mismatch && !isQuotation ? (
                    <span
                      className={`queue-sub ${
                        requiresMismatchConfirm ? "commercial-mismatch-flag" : ""
                      }`}
                    >
                      {" "}
                      · {mismatch}
                    </span>
                  ) : null}
                </dd>
              </div>
              <div>
                <dt>Step</dt>
                <dd>
                  {item.sequence_no} · {statusLabel(item.approver_role)}
                  {item.delegated_by ? ` (delegated by ${item.delegated_by})` : ""}
                </dd>
              </div>
              <div>
                <dt>Centre / ticket</dt>
                <dd>
                  {item.centre_name ?? "—"}
                  {item.ticket_code ? (
                    canOpenTicket && item.ticket_id ? (
                      <>
                        {" · "}
                        <Link
                          className="inline-link"
                          href={`/tickets/${item.ticket_id}`}
                        >
                          {item.ticket_code}
                        </Link>
                      </>
                    ) : (
                      ` · ${item.ticket_code}`
                    )
                  ) : null}
                </dd>
              </div>
              <div>
                <dt>Document</dt>
                <dd>
                  {isQuotation ? "Quotation" : "Purchase order"} ·{" "}
                  {statusLabel(item.entity_status)}
                  {quotationLinkId ? (
                    <>
                      {" · "}
                      <Link
                        className="inline-link"
                        href={`/commercial/quotations/${quotationLinkId}`}
                      >
                        Open quotation workspace
                      </Link>
                    </>
                  ) : null}
                </dd>
              </div>
              {item.exception_reason ? (
                <div>
                  <dt>PO exception reason</dt>
                  <dd>{item.exception_reason}</dd>
                </div>
              ) : null}
            </dl>

            {details?.documentError ? (
              <div className="banner banner-warn" role="alert">
                {details.documentError} The decision form remains available,
                but review the document before deciding if possible.
              </div>
            ) : null}
            {details?.quotation ? (
              <QuotationReview quotation={details.quotation} />
            ) : null}
            {details?.po ? (
              <PurchaseOrderReview po={details.po} item={item} />
            ) : null}

            <div className="approval-chain-wrap">
              <h3 className="approval-chain-title">Approval chain</h3>
              {details?.chainError ? (
                <div className="banner banner-warn" role="alert">
                  {details.chainError}
                </div>
              ) : details?.chain ? (
                <ChainStepper chain={details.chain} />
              ) : (
                <p className="field-hint">Approval chain unavailable.</p>
              )}
            </div>

            <ApprovalDecisionForm
              decisionId={item.id}
              entityLabel={label}
              requiresMismatchConfirm={requiresMismatchConfirm}
            />
          </Panel>
        );
      })}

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

      {!error ? (
        <Panel
          title="Recently decided"
          aside={
            <span className="panel-aside">
              {recentlyDecided.length} recent
            </span>
          }
        >
          {recentlyDecided.length === 0 ? (
            <p className="field-hint">
              Decisions you record appear here with their outcome and reason.
            </p>
          ) : (
            <ul className="plain-list approval-recent-list">
              {recentlyDecided.map((entry) => {
                const entryLabel =
                  entry.entity_type === "purchase_order"
                    ? `PO ${entry.po_number ?? ""}`.trim()
                    : entry.quotation_number
                      ? `Quotation ${entry.quotation_number}`
                      : "Quotation";
                return (
                  <li key={entry.id}>
                    <StatusPill
                      status={entry.status}
                      label={statusLabel(entry.status)}
                    />{" "}
                    {entry.quotation_id ? (
                      <Link
                        className="inline-link"
                        href={`/commercial/quotations/${entry.quotation_id}`}
                      >
                        {entryLabel}
                      </Link>
                    ) : (
                      <strong>{entryLabel}</strong>
                    )}
                    {entry.centre_name ? ` · ${entry.centre_name}` : ""}
                    {entry.decided_at ? ` · ${formatDateTime(entry.decided_at)}` : ""}
                    {entry.reason ? ` — ${entry.reason}` : ""}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      ) : null}
    </>
  );
}

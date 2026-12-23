import Link from "next/link";

import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import {
  APPROVER_ROLES,
  TICKET_APPROVER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import { formatPaise } from "@/lib/finance-export";
import { formatCommercialDate, quoteIdentifier, quoteVersionLabel } from "@/lib/commercial-register";
import { formatDateTime, statusLabel } from "@/lib/format";
import type {
  ApprovalChain,
  CommercialDeliveryEventList,
  CommercialRegisterItem,
  CommercialRegisterList,
  PartsReleaseList,
  PurchaseOrder,
  Quotation,
} from "@/domain/types";

export const dynamic = "force-dynamic";

function formatQuantity(value: number | string | null | undefined): string {
  const number = Number(value);
  if (value === null || value === undefined || !Number.isFinite(number)) {
    return "—";
  }
  return number.toLocaleString("en-IN", { maximumFractionDigits: 3 });
}

function formatGstRate(basisPoints: number): string {
  const percent = basisPoints / 100;
  return `${Number.isInteger(percent) ? percent : percent.toFixed(2)}%`;
}

function errorMessage(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message ? reason.message : fallback;
}

function ApprovalChainBlock({
  title,
  chain,
  error,
  emptyText = "No approval steps recorded for this document.",
}: {
  title: string;
  chain: ApprovalChain | null;
  error: string | null;
  emptyText?: string;
}) {
  return (
    <Panel
      title={title}
      aside={
        chain ? (
          <span className="panel-aside">
            Batch {chain.batch} · {statusLabel(chain.entity_status)}
          </span>
        ) : undefined
      }
    >
      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}
      {chain && chain.items.length === 0 ? (
        <p className="field-hint">{emptyText}</p>
      ) : null}
      {chain && chain.items.length > 0 ? (
        <div className="audit-table-wrap">
          <table className="audit-table commercial-detail-table">
            <caption className="sr-only">{title} steps</caption>
            <thead>
              <tr>
                <th scope="col">Step</th>
                <th scope="col">Approver role</th>
                <th scope="col">Status</th>
                <th scope="col">Decided</th>
                <th scope="col">Reason</th>
              </tr>
            </thead>
            <tbody>
              {chain.items.map((item) => (
                <tr key={item.id}>
                  <td>{item.sequence_no}</td>
                  <td>{statusLabel(item.approver_role)}</td>
                  <td>
                    <StatusPill
                      status={item.status}
                      label={statusLabel(item.status)}
                    />
                  </td>
                  <td>
                    {item.decided_at ? formatDateTime(item.decided_at) : "—"}
                    {item.on_behalf_of
                      ? ` · on behalf of ${item.on_behalf_of}`
                      : ""}
                  </td>
                  <td>{item.reason ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </Panel>
  );
}

export default async function CommercialQuotationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(APPROVER_ROLES);
  const { id } = await params;
  const canOpenTicket = hasRole(session, TICKET_APPROVER_ROLES);

  let quotation: Quotation | null = null;
  let loadError: string | null = null;
  try {
    quotation = await apiGet<Quotation>(
      `/v1/quotations/${encodeURIComponent(id)}`,
      session.phone,
    );
  } catch (err) {
    loadError = errorMessage(err, "The quotation could not load.");
  }

  if (!quotation) {
    return (
      <>
        <PageHeader
          title="Quotation detail"
          subtitle="Commercial quotation record"
        />
        <div className="banner banner-error" role="alert">
          {loadError ?? "The quotation could not be found."}{" "}
          <Link className="inline-link" href="/commercial">
            Back to commercial register
          </Link>
        </div>
      </>
    );
  }

  const [approvalsResult, deliveriesResult, releasesResult, registerResult] =
    await Promise.allSettled([
      apiGet<ApprovalChain>(
        `/v1/quotations/${quotation.id}/approvals`,
        session.phone,
      ),
      apiGet<CommercialDeliveryEventList>(
        `/v1/quotations/${quotation.id}/deliveries`,
        session.phone,
      ),
      apiGet<PartsReleaseList>(
        `/v1/quotations/${quotation.id}/releases`,
        session.phone,
      ),
      apiGet<CommercialRegisterList>(
        `/v1/commercial/register?ticket_id=${encodeURIComponent(
          quotation.ticket_id,
        )}&limit=100`,
        session.phone,
      ),
    ]);

  const approvals =
    approvalsResult.status === "fulfilled" ? approvalsResult.value : null;
  const approvalsError =
    approvalsResult.status === "rejected"
      ? errorMessage(
          approvalsResult.reason,
          "The quotation approval chain could not load.",
        )
      : null;
  const deliveries =
    deliveriesResult.status === "fulfilled" ? deliveriesResult.value : null;
  const deliveriesError =
    deliveriesResult.status === "rejected"
      ? errorMessage(
          deliveriesResult.reason,
          "The delivery history could not load.",
        )
      : null;
  const releases =
    releasesResult.status === "fulfilled" ? releasesResult.value : null;
  const releasesError =
    releasesResult.status === "rejected"
      ? errorMessage(releasesResult.reason, "The releases could not load.")
      : null;

  let registerItem: CommercialRegisterItem | null = null;
  let registerError: string | null = null;
  if (registerResult.status === "fulfilled") {
    registerItem =
      registerResult.value.items.find((item) => item.id === quotation.id) ??
      null;
  } else {
    registerError = errorMessage(
      registerResult.reason,
      "The linked purchase order could not be resolved.",
    );
  }

  let po: PurchaseOrder | null = null;
  let poError: string | null = null;
  if (registerItem?.purchase_order_id) {
    try {
      po = await apiGet<PurchaseOrder>(
        `/v1/purchase-orders/${encodeURIComponent(registerItem.purchase_order_id)}`,
        session.phone,
      );
    } catch (err) {
      poError = errorMessage(err, "The linked purchase order could not load.");
    }
  }

  let poApprovals: ApprovalChain | null = null;
  let poApprovalsError: string | null = null;
  if (po) {
    try {
      poApprovals = await apiGet<ApprovalChain>(
        `/v1/purchase-orders/${encodeURIComponent(po.id)}/approvals`,
        session.phone,
      );
    } catch (err) {
      poApprovalsError = errorMessage(
        err,
        "The purchase-order approval chain could not load.",
      );
    }
  }

  const displayNumber = quoteIdentifier(quotation);
  const centreName = registerItem?.centre_name ?? quotation.centre_id;
  const pdfReady = quotation.pdf_status === "ready";

  return (
    <>
      <PageHeader
        title={`Quotation ${displayNumber}`}
        subtitle={`Version ${quotation.version} · ${statusLabel(
          quotation.status,
        )} · ${centreName}`}
        meta={
          <>
            <Link className="inline-link" href="/commercial">
              ← Commercial register
            </Link>
            <Link className="inline-link" href="/commercial/approvals">
              Approval inbox →
            </Link>
            <Link className="inline-link" href="/commercial/finance-export">
              Finance export →
            </Link>
            <span>
              Updated {formatDateTime(quotation.updated_at)}
            </span>
          </>
        }
      />

      <Panel
        title="Quotation summary"
        aside={
          <span className="header-pills">
            <span
              className="commercial-version-badge"
              title={`Version ${quotation.version}`}
            >
              {quoteVersionLabel(quotation.version)}
            </span>
            <StatusPill status={quotation.status} />
          </span>
        }
      >
        <div className="commercial-detail-actions">
          {pdfReady ? (
            <a
              className="btn btn-primary"
              href={`/api/commercial/quotations/${quotation.id}/pdf`}
              target="_blank"
              rel="noreferrer"
            >
              Download PDF
            </a>
          ) : null}
          <span className="field-hint">
            PDF: {statusLabel(quotation.pdf_status)}
            {quotation.pdf_generated_at
              ? ` · generated ${formatDateTime(quotation.pdf_generated_at)}`
              : ""}
            {quotation.pdf_template_version
              ? ` · template ${quotation.pdf_template_version}`
              : ""}
          </span>
        </div>
        <dl className="kv two-col">
          <div>
            <dt>Quotation</dt>
            <dd>
              {displayNumber}{" "}
              <span className="commercial-version-badge">
                {quoteVersionLabel(quotation.version)}
              </span>
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <StatusPill status={quotation.status} />
            </dd>
          </div>
          <div>
            <dt>Centre</dt>
            <dd>
              <Link
                className="inline-link"
                href={`/centres/${quotation.centre_id}`}
              >
                {centreName}
              </Link>
            </dd>
          </div>
          <div>
            <dt>Ticket</dt>
            <dd>
              {canOpenTicket ? (
                <Link
                  className="inline-link"
                  href={`/tickets/${quotation.ticket_id}`}
                >
                  {registerItem?.ticket_code ?? quotation.ticket_id}
                </Link>
              ) : (
                (registerItem?.ticket_code ?? quotation.ticket_id)
              )}
            </dd>
          </div>
          <div>
            <dt>Engineer</dt>
            <dd>{quotation.engineer_id}</dd>
          </div>
          <div>
            <dt>CRM reference</dt>
            <dd>{quotation.crm_id ?? "—"}</dd>
          </div>
          <div>
            <dt>Valid until</dt>
            <dd>{formatCommercialDate(quotation.valid_until)}</dd>
          </div>
          <div>
            <dt>Issued</dt>
            <dd>
              {quotation.issued_at
                ? formatDateTime(quotation.issued_at)
                : "—"}
            </dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd>{formatDateTime(quotation.created_at)}</dd>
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
            <dt>Terms</dt>
            <dd>{quotation.terms ?? "—"}</dd>
          </div>
        </dl>
      </Panel>

      <Panel title="Quotation lines">
        {quotation.lines.length === 0 ? (
          <p className="field-hint">No quotation lines were returned.</p>
        ) : (
          <div className="audit-table-wrap">
            <table className="audit-table commercial-detail-table">
              <caption className="sr-only">
                Quotation lines with quantity, rates, GST and tax
              </caption>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Description</th>
                  <th scope="col">Type</th>
                  <th scope="col">HSN / SAC</th>
                  <th scope="col">Qty</th>
                  <th scope="col">Unit</th>
                  <th scope="col">Rate</th>
                  <th scope="col">Discount</th>
                  <th scope="col">GST</th>
                  <th scope="col">Taxable</th>
                  <th scope="col">Tax</th>
                  <th scope="col">Line total</th>
                </tr>
              </thead>
              <tbody>
                {quotation.lines.map((line) => (
                  <tr key={line.id}>
                    <td>{line.line_no}</td>
                    <td>{line.description}</td>
                    <td>{statusLabel(line.kind)}</td>
                    <td>{line.hsn_sac ?? "—"}</td>
                    <td className="mono">{formatQuantity(line.quantity)}</td>
                    <td>{line.unit ?? "—"}</td>
                    <td className="mono">₹{formatPaise(line.rate_paise)}</td>
                    <td className="mono">
                      ₹{formatPaise(line.discount_paise)}
                    </td>
                    <td className="mono">{formatGstRate(line.gst_rate_bp)}</td>
                    <td className="mono">
                      ₹{formatPaise(line.line_total_paise)}
                    </td>
                    <td className="mono">₹{formatPaise(line.tax_paise)}</td>
                    <td className="mono">
                      ₹{formatPaise(line.line_total_paise + line.tax_paise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title="GST split and totals">
        <dl className="kv two-col commercial-totals">
          <div>
            <dt>Subtotal</dt>
            <dd className="mono">₹{formatPaise(quotation.subtotal_paise)}</dd>
          </div>
          <div>
            <dt>Discount</dt>
            <dd className="mono">₹{formatPaise(quotation.discount_paise)}</dd>
          </div>
          <div>
            <dt>Taxable value</dt>
            <dd className="mono">₹{formatPaise(quotation.taxable_paise)}</dd>
          </div>
          <div>
            <dt>CGST</dt>
            <dd className="mono">₹{formatPaise(quotation.cgst_paise)}</dd>
          </div>
          <div>
            <dt>SGST</dt>
            <dd className="mono">₹{formatPaise(quotation.sgst_paise)}</dd>
          </div>
          <div>
            <dt>IGST</dt>
            <dd className="mono">₹{formatPaise(quotation.igst_paise)}</dd>
          </div>
          <div>
            <dt>Total tax</dt>
            <dd className="mono">₹{formatPaise(quotation.tax_paise)}</dd>
          </div>
          <div>
            <dt>Total ({quotation.currency})</dt>
            <dd className="mono">
              <strong>₹{formatPaise(quotation.total_paise)}</strong>
            </dd>
          </div>
        </dl>
      </Panel>

      <ApprovalChainBlock
        title="Quotation approval chain"
        chain={approvals}
        error={approvalsError}
      />

      <Panel
        id="purchase-order"
        title={
          po
            ? `Linked purchase order ${po.po_number}`
            : "Linked purchase order"
        }
        aside={
          po ? (
            <StatusPill status={po.status} />
          ) : undefined
        }
      >
        {registerError ? (
          <div className="banner banner-error" role="alert">
            {registerError}
          </div>
        ) : null}
        {poError ? (
          <div className="banner banner-error" role="alert">
            {poError}
          </div>
        ) : null}
        {!registerError && !poError && !registerItem ? (
          <p className="field-hint">
            This quotation was not found in the register scope; the linked
            purchase order could not be resolved.
          </p>
        ) : null}
        {!registerError && !poError && registerItem && !po ? (
          <p className="field-hint">
            No purchase order captured against this quotation.
          </p>
        ) : null}
        {po ? (
          <>
            <dl className="kv two-col">
              <div>
                <dt>PO number</dt>
                <dd>{po.po_number}</dd>
              </div>
              <div>
                <dt>Status</dt>
                <dd>
                  <StatusPill status={po.status} />
                </dd>
              </div>
              <div>
                <dt>PO value</dt>
                <dd className="mono">₹{formatPaise(po.value_paise)}</dd>
              </div>
              <div>
                <dt>Quotation total</dt>
                <dd className="mono">
                  ₹{formatPaise(po.quotation_total_paise)}
                </dd>
              </div>
              <div>
                <dt>Mismatch</dt>
                <dd className="mono">
                  {po.mismatch_paise === 0
                    ? "Matches quotation"
                    : `₹${formatPaise(Math.abs(po.mismatch_paise))} ${
                        po.mismatch_paise > 0 ? "above" : "below"
                      } quotation`}
                </dd>
              </div>
              <div>
                <dt>PO date</dt>
                <dd>{formatCommercialDate(po.po_date)}</dd>
              </div>
              <div>
                <dt>Approved</dt>
                <dd>
                  {po.approved_at
                    ? formatDateTime(po.approved_at)
                    : "Not approved"}
                </dd>
              </div>
              <div>
                <dt>Exception reason</dt>
                <dd>{po.exception_reason ?? "—"}</dd>
              </div>
              <div>
                <dt>GSTIN</dt>
                <dd>{po.gstin ?? "—"}</dd>
              </div>
              <div>
                <dt>PAN</dt>
                <dd>{po.pan_masked ?? "—"}</dd>
              </div>
              <div>
                <dt>Billing address</dt>
                <dd>{po.billing_address ?? "—"}</dd>
              </div>
              <div>
                <dt>Delivery address</dt>
                <dd>{po.delivery_address ?? "—"}</dd>
              </div>
              <div>
                <dt>Contact</dt>
                <dd>{po.contact ?? "—"}</dd>
              </div>
              <div>
                <dt>Terms</dt>
                <dd>{po.terms ?? "—"}</dd>
              </div>
              {po.document_attachment_id ? (
                <div>
                  <dt>PO document</dt>
                  <dd>
                    <a
                      className="inline-link"
                      href={`/api/attachments/${po.document_attachment_id}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open attached document
                    </a>
                  </dd>
                </div>
              ) : null}
            </dl>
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
                    <th scope="col">Discount</th>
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
                      <td className="mono">₹{formatPaise(line.rate_paise)}</td>
                      <td className="mono">
                        ₹{formatPaise(line.discount_paise)}
                      </td>
                      <td className="mono">
                        {formatGstRate(line.gst_rate_bp)}
                      </td>
                      <td className="mono">
                        ₹{formatPaise(line.taxable_paise)}
                      </td>
                      <td className="mono">₹{formatPaise(line.tax_paise)}</td>
                      <td className="mono">₹{formatPaise(line.total_paise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </Panel>

      {po ? (
        <ApprovalChainBlock
          title="Purchase order approval chain"
          chain={poApprovals}
          error={poApprovalsError}
        />
      ) : null}

      <Panel
        title="Delivery and send history"
        aside={
          deliveries ? (
            <span className="panel-aside">
              {deliveries.items.length} event
              {deliveries.items.length === 1 ? "" : "s"}
            </span>
          ) : undefined
        }
      >
        {deliveriesError ? (
          <div className="banner banner-error" role="alert">
            {deliveriesError}
          </div>
        ) : null}
        {deliveries && deliveries.items.length === 0 ? (
          <p className="field-hint">No deliveries recorded yet.</p>
        ) : null}
        {deliveries && deliveries.items.length > 0 ? (
          <div className="audit-table-wrap">
            <table className="audit-table commercial-detail-table">
              <caption className="sr-only">
                Quotation delivery and send history
              </caption>
              <thead>
                <tr>
                  <th scope="col">Sent</th>
                  <th scope="col">Channel</th>
                  <th scope="col">Recipient</th>
                  <th scope="col">Status</th>
                  <th scope="col">Attempts</th>
                  <th scope="col">Expires</th>
                </tr>
              </thead>
              <tbody>
                {deliveries.items.map((event) => (
                  <tr key={event.id}>
                    <td>{formatDateTime(event.created_at)}</td>
                    <td>{statusLabel(event.channel)}</td>
                    <td>{event.recipient_masked ?? "—"}</td>
                    <td>
                      <StatusPill
                        status={event.status}
                        label={statusLabel(event.status)}
                      />
                    </td>
                    <td>{event.attempts}</td>
                    <td>
                      {event.expires_at
                        ? formatDateTime(event.expires_at)
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>

      <Panel
        title="Parts releases"
        aside={
          releases ? (
            <span className="panel-aside">
              {releases.items.length} release
              {releases.items.length === 1 ? "" : "s"}
            </span>
          ) : undefined
        }
      >
        {releasesError ? (
          <div className="banner banner-error" role="alert">
            {releasesError}
          </div>
        ) : null}
        {releases && releases.items.length === 0 ? (
          <p className="field-hint">
            No parts releases recorded for this quotation.
          </p>
        ) : null}
        {releases && releases.items.length > 0 ? (
          <div className="audit-table-wrap">
            <table className="audit-table commercial-detail-table">
              <caption className="sr-only">
                Parts releases linked to this quotation
              </caption>
              <thead>
                <tr>
                  <th scope="col">Released</th>
                  <th scope="col">Material</th>
                  <th scope="col">Qty</th>
                  <th scope="col">Status</th>
                  <th scope="col">Exception</th>
                  <th scope="col">Reversal</th>
                </tr>
              </thead>
              <tbody>
                {releases.items.map((release) => (
                  <tr key={release.id}>
                    <td>{formatDateTime(release.released_at)}</td>
                    <td>{release.material_id}</td>
                    <td className="mono">{formatQuantity(release.quantity)}</td>
                    <td>
                      <StatusPill
                        status={release.status}
                        label={statusLabel(release.status)}
                      />
                    </td>
                    <td>
                      {release.exception_type
                        ? `${statusLabel(release.exception_type)}${
                            release.exception_reason
                              ? ` · ${release.exception_reason}`
                              : ""
                          }`
                        : "—"}
                    </td>
                    <td>{release.reversal_reason ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </Panel>
    </>
  );
}

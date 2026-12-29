import Link from "next/link";

import { AttachmentGrid } from "@/components/AttachmentGrid";
import { CommercialNav } from "@/components/CommercialNav";
import { PurchaseOrderApproveForm } from "@/components/PurchaseOrderApproveForm";
import { PurchaseOrderForm } from "@/components/PurchaseOrderForm";
import { QuotationForm } from "@/components/QuotationForm";
import { QuotationLifecycleActions } from "@/components/QuotationLifecycleActions";
import { ReleasePanel } from "@/components/ReleasePanel";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import {
  ACCOUNTS_ROLES,
  COMMERCIAL_ROLES,
  INVENTORY_ROLES,
  PARTS_RELEASE_ROLES,
  TICKET_APPROVER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import type { PurchaseOrderFormValues, QuotationFormValues } from "@/lib/commercial-actions";
import {
  formatCommercialDate,
  mismatchLabel,
  pdfStatusLabel,
  quoteIdentifier,
  quoteVersionLabel,
  quotationGrandTotalPaise,
} from "@/lib/commercial-register";
import {
  formatDateTime,
  formatGstPercent,
  formatInrFromPaise,
  statusLabel,
} from "@/lib/format";
import type {
  ApprovalChain,
  CommercialDeliveryEventList,
  CommercialRegisterItem,
  CommercialRegisterList,
  PartsReleaseList,
  PurchaseOrder,
  Quotation,
} from "@/domain/types";

export const metadata = { title: "Quotation detail" };

export const dynamic = "force-dynamic";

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


async function loadInboxCount(phone: string): Promise<number | null> {
  try {
    const data = await apiGet<{ actionable_count?: number; items?: unknown[] }>(
      "/v1/commercial/approval-inbox?limit=1",
      phone,
    );
    return typeof data.actionable_count === "number"
      ? data.actionable_count
      : (data.items?.length ?? 0);
  } catch {
    return null;
  }
}

const DONE_MESSAGES: Record<string, string> = {
  created: "Draft quotation created.",
  updated: "Draft quotation saved.",
  submitted: "Quotation submitted for Accounts approval.",
  "stock-verified": "Stock verification passed — the quotation is ready to issue.",
  "stock-returned": "Stock verification returned the quotation to draft.",
  issued: "Quotation issued to the customer — number assigned and PDF generated.",
  accepted: "Field visitor recorded customer acceptance.",
  rejected: "Quotation rejected — the customer reason was saved.",
  amended: "Amended into a new version. The previous version is retained.",
  "pdf-generated": "Quotation PDF generated.",
  sent: "Signed link created and added to the delivery history.",
  "po-captured": "Purchase order captured.",
  "po-updated": "Purchase order updated.",
  "po-approved": "Purchase order approved.",
  "po-submitted": "Purchase order submitted for approval steps.",
  released: "Parts release recorded.",
  reversed: "Release reversed with a compensating record.",
};

function toRupeeInput(paise: number | null | undefined): string {
  if (paise === null || paise === undefined || !Number.isFinite(paise)) {
    return "";
  }
  return (paise / 100).toFixed(2);
}

function percentInput(basisPoints: number | null | undefined): string {
  if (
    basisPoints === null ||
    basisPoints === undefined ||
    !Number.isFinite(basisPoints)
  ) {
    return "";
  }
  const percent = basisPoints / 100;
  return Number.isInteger(percent) ? String(percent) : percent.toFixed(2);
}

function lineGrossPaise(line: Quotation["lines"][number]): number | null {
  if (line.line_total_paise === null || line.tax_paise === null) return null;
  return line.line_total_paise + line.tax_paise;
}

function quotationFormValues(quotation: Quotation): QuotationFormValues {
  return {
    ticketId: quotation.ticket_id,
    customerGstin: quotation.customer_gstin ?? "",
    validUntil: quotation.valid_until ?? "",
    terms: quotation.terms ?? "",
    description: quotation.description ?? "",
    contingency: quotation.contingency_paise
      ? toRupeeInput(quotation.contingency_paise)
      : "",
    lines: quotation.lines.map((line) => ({
      kind: line.kind === "service" ? "service" : "part",
      material_id: line.material_id ?? "",
      service_id: line.service_id ?? "",
      description: line.description,
      hsn_sac: line.hsn_sac ?? "",
      quantity: String(Number(line.quantity)),
      unit: line.unit ?? "",
      rate: toRupeeInput(line.rate_paise),
      discount: toRupeeInput(line.discount_paise),
      gst: percentInput(line.gst_rate_bp),
    })),
  };
}

function quotationPoFormValues(quotation: Quotation): PurchaseOrderFormValues {
  return {
    poNumber: "",
    poDate: "",
    billingAddress: "",
    deliveryAddress: "",
    pan: "",
    gstin: quotation.customer_gstin ?? "",
    contact: "",
    terms: quotation.terms ?? "",
    documentAttachmentId: "",
    lines: quotation.lines.map((line) => ({
      description: line.description,
      hsn_sac: line.hsn_sac ?? "",
      quantity: String(Number(line.quantity)),
      rate: toRupeeInput(line.rate_paise),
      discount: toRupeeInput(line.discount_paise),
      gst: percentInput(line.gst_rate_bp),
    })),
  };
}

function purchaseOrderFormValues(po: PurchaseOrder): PurchaseOrderFormValues {
  return {
    poNumber: po.po_number,
    poDate: po.po_date ?? "",
    billingAddress: po.billing_address ?? "",
    deliveryAddress: po.delivery_address ?? "",
    pan: "",
    gstin: po.gstin ?? "",
    contact: po.contact ?? "",
    terms: po.terms ?? "",
    documentAttachmentId: po.document_attachment_id ?? "",
    lines: po.lines.map((line) => ({
      description: line.description,
      hsn_sac: line.hsn_sac ?? "",
      quantity: String(Number(line.quantity)),
      rate: toRupeeInput(line.rate_paise),
      discount: toRupeeInput(line.discount_paise),
      gst: percentInput(line.gst_rate_bp),
    })),
  };
}

export default async function CommercialQuotationDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ done?: string; error?: string }>;
}) {
  const session = await requireRole(COMMERCIAL_ROLES);
  const { id } = await params;
  const pageParams = (await searchParams) ?? {};
  const canOpenTicket = hasRole(session, TICKET_APPROVER_ROLES);
  const canManage = canOpenTicket;
  const canVerifyStock = hasRole(session, INVENTORY_ROLES);
  const canRelease = hasRole(session, PARTS_RELEASE_ROLES);
  const canDecideAsAccounts = hasRole(session, ACCOUNTS_ROLES);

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

  const [
    approvalsResult,
    deliveriesResult,
    releasesResult,
    registerResult,
    inboxCountResult,
  ] = await Promise.allSettled([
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
      loadInboxCount(session.phone),
    ]);
  const inboxCount =
    inboxCountResult.status === "fulfilled" ? inboxCountResult.value : null;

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
  const parentId = quotation.parent_quotation_id ?? null;
  const parentLabel =
    quotation.parent_number ??
    (parentId ? `quotation ${parentId.slice(0, 8)}` : null);
  const parentVersion =
    quotation.parent_version !== null &&
    quotation.parent_version !== undefined
      ? quotation.parent_version
      : null;
  const supersededById = quotation.superseded_by_quotation_id ?? null;
  const supersededByVersion =
    quotation.superseded_by_version ?? null;
  const pdfReady = quotation.pdf_status === "ready";
  const partLines = quotation.lines
    .filter((line) => line.kind === "part" && line.material_id)
    .map((line) => ({ line, remaining: Number(line.quantity) }));
  if (releases) {
    const activeApproved = releases.items.filter(
      (release) => release.status === "approved",
    );
    const reversedTargets = new Set(
      releases.items
        .filter((release) => release.status === "reversed" && release.reversal_of_id)
        .map((release) => release.reversal_of_id),
    );
    for (const release of activeApproved) {
      if (reversedTargets.has(release.id)) continue;
      const entry = partLines.find(
        (candidate) => candidate.line.id === release.quotation_line_id,
      );
      if (entry) {
        entry.remaining = Math.max(0, entry.remaining - Number(release.quantity));
      }
    }
  }
  const reversibleReleases = (releases?.items ?? [])
    .filter((release) => {
      if (release.status !== "approved") return false;
      return !(releases?.items ?? []).some(
        (other) =>
          other.status === "reversed" && other.reversal_of_id === release.id,
      );
    })
    .map((release) => ({
      id: release.id,
      materialId: release.material_id,
      quantity: release.quantity,
      releasedAt: release.released_at,
      quotationLineId: release.quotation_line_id,
    }));
  const releasableLines = partLines.map((entry) => ({
    lineNo: entry.line.line_no,
    description: entry.line.description,
    remaining: String(entry.remaining),
  }));
  const approvedPo = po && po.status === "approved" ? po : null;
  const verification = quotation.stock_verification ?? null;

  // T14/§10: every revision of the same number is visible on the detail page.
  const revisionRows: {
    id: string;
    version: number;
    status: string;
    created_at: string;
  }[] = (
    registerResult.status === "fulfilled" && quotation.number
      ? registerResult.value.items
          .filter((item) => item.number === quotation.number)
          .map((item) => ({
            id: item.id,
            version: item.version,
            status: item.status,
            created_at: item.created_at,
          }))
      : []
  ).sort((left, right) => left.version - right.version);
  if (revisionRows.length === 0 && quotation.number) {
    revisionRows.push({
      id: quotation.id,
      version: quotation.version,
      status: quotation.status,
      created_at: quotation.created_at,
    });
  }

  const quotationMoneyMasked = quotation.total_paise === null;
  const hasContext = Boolean(
    quotation.description || (quotation.attachments?.length ?? 0) > 0,
  );

  return (
    <>
      <PageHeader
        title={`Quotation ${displayNumber}`}
        subtitle={`Version ${quotation.version} · ${statusLabel(
          quotation.status,
        )} · ${centreName}`}
        meta={
          <span>Updated {formatDateTime(quotation.updated_at)}</span>
        }
      />
      <CommercialNav
        active="register"
        inboxCount={inboxCount}
        canRegister={canManage}
      />

      {pageParams.done && DONE_MESSAGES[pageParams.done] ? (
        <div className="banner banner-ok" role="status">
          {DONE_MESSAGES[pageParams.done]}
        </div>
      ) : null}
      {pageParams.error ? (
        <div className="banner banner-error" role="alert">
          {pageParams.error}
        </div>
      ) : null}

      {canDecideAsAccounts && quotation.status === "pending_approval" ? (
        <div className="callout" role="note">
          <p>
            <strong>Accounts approval:</strong>{" "}
            <Link className="inline-link" href="/commercial/approvals">
              Open the Approval inbox to review and decide this quotation
            </Link>
            .
          </p>
        </div>
      ) : null}

      {canManage && quotation.status === "draft" ? (
        <Panel
          title="Edit draft quotation"
          aside={
            <span className="panel-aside">
              Web preparation · lines, contingency and validity
            </span>
          }
        >
          <details className="approval-review" open>
            <summary>Edit draft lines, GSTIN, terms and contingency</summary>
            <QuotationForm
              mode="edit"
              quotationId={quotation.id}
              initial={quotationFormValues(quotation)}
            />
          </details>
        </Panel>
      ) : null}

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
          <StatusPill
            status={quotation.pdf_status}
            label={pdfStatusLabel(quotation.pdf_status)}
          />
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
            {quotation.pdf_generated_at
              ? `Generated ${formatDateTime(quotation.pdf_generated_at)}`
              : "No PDF generated yet"}
            {quotation.pdf_template_version
              ? ` · template ${quotation.pdf_template_version}`
              : ""}
            {quotation.pdf_error_code
              ? ` · last error ${quotation.pdf_error_code}`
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
            <dt>Requester</dt>
            <dd>{quotation.created_by_name ?? quotation.created_by ?? "—"}</dd>
          </div>
          <div>
            <dt>Engineer</dt>
            <dd>{quotation.engineer_name ?? quotation.engineer_id}</dd>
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
          {quotation.rejection_reason ? (
            <div>
              <dt>Rejection reason</dt>
              <dd>{quotation.rejection_reason}</dd>
            </div>
          ) : null}
        </dl>
      </Panel>

      {parentId || supersededById ? (
        <div className="callout commercial-revision-chain" role="note">
          {parentId && parentLabel ? (
            <p>
              <strong>Revised from:</strong>{" "}
              <Link
                className="inline-link"
                href={`/commercial/quotations/${parentId}`}
              >
                {parentLabel}
              </Link>
              {parentVersion !== null ? ` (v${parentVersion})` : ""}.
            </p>
          ) : null}
          {supersededById ? (
            <p>
              <strong>Superseded by:</strong>{" "}
              <Link
                className="inline-link"
                href={`/commercial/quotations/${supersededById}`}
              >
                {supersededByVersion !== null
                  ? `v${supersededByVersion}`
                  : "newer version"}
              </Link>
              . This version is retained for history.
            </p>
          ) : null}
        </div>
      ) : null}

      <Panel
        title="Quotation context"
        aside={
          <span className="panel-aside">
            Internal note and field-captured files · read-only
          </span>
        }
      >
        {!hasContext ? (
          <p className="field-hint">
            No internal note or files were added by the field engineer.
          </p>
        ) : null}
        <dl className="kv two-col">
          <div>
            <dt>Internal note</dt>
            <dd>{quotation.description ?? "—"}</dd>
          </div>
        </dl>
        <AttachmentGrid
          items={quotation.attachments ?? []}
          emptyText="No files were attached by the field engineer."
        />
      </Panel>

      {canManage ? (
        <Panel
          title="Quotation actions"
          aside={
            <span className="panel-aside">
              Submit, stock verification, issue, customer response, PDF and
              delivery
            </span>
          }
        >
          <QuotationLifecycleActions
            quotationId={quotation.id}
            status={quotation.status}
            pdfStatus={quotation.pdf_status}
            pdfErrorCode={quotation.pdf_error_code ?? null}
            canManage={canManage}
            canVerifyStock={canVerifyStock}
            isSuperseded={Boolean(supersededById)}
          />
        </Panel>
      ) : null}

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
                    <td className="mono">
                      {formatInrFromPaise(lineGrossPaise(line))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel title="GST split and totals">
        {quotation.status === "draft" &&
        quotation.place_of_supply_state_code === null ? (
          <p className="banner" role="status">
            GST not calculated — the company GST state has not been set yet.
          </p>
        ) : null}
        {quotationMoneyMasked ? (
          <p className="banner banner-warn" role="status">
            Pricing is hidden until this quotation is issued.
          </p>
        ) : null}
        <dl className="kv two-col commercial-totals">
          <div>
            <dt>Subtotal</dt>
            <dd className="mono">{formatInrFromPaise(quotation.subtotal_paise)}</dd>
          </div>
          <div>
            <dt>Discount</dt>
            <dd className="mono">{formatInrFromPaise(quotation.discount_paise)}</dd>
          </div>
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
            <dt>Total ({quotation.currency})</dt>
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
            <dt>Grand total ({quotation.currency})</dt>
            <dd className="mono">
              <strong>
                {formatInrFromPaise(quotationGrandTotalPaise(quotation))}
              </strong>
            </dd>
          </div>
        </dl>
      </Panel>

      <Panel
        title="Stock verification"
        aside={
          verification ? (
            <StatusPill
              status={verification.decision === "approve" ? "approved" : "returned"}
              label={verification.decision === "approve" ? "Verified" : "Returned"}
            />
          ) : undefined
        }
      >
        {!verification ? (
          <p className="field-hint">
            No stock verification recorded yet. Inventory verifies stock after
            Accounts approval and before the quotation is issued to the
            customer.
          </p>
        ) : (
          <>
            <dl className="kv two-col">
              <div>
                <dt>Decision</dt>
                <dd>{statusLabel(verification.decision)}</dd>
              </div>
              <div>
                <dt>Verified by</dt>
                <dd>
                  {verification.verified_by_name ?? verification.verified_by}
                </dd>
              </div>
              <div>
                <dt>Verified at</dt>
                <dd>{formatDateTime(verification.verified_at)}</dd>
              </div>
              <div>
                <dt>Material lines checked</dt>
                <dd>{verification.material_line_count}</dd>
              </div>
              {verification.reason ? (
                <div>
                  <dt>Reason</dt>
                  <dd>{verification.reason}</dd>
                </div>
              ) : null}
            </dl>
            {verification.lines.length === 0 ? (
              <p className="field-hint">
                No material lines — no shortage recorded.
              </p>
            ) : (
              <div className="audit-table-wrap">
                <table className="audit-table commercial-detail-table">
                  <caption className="sr-only">
                    Point-in-time stock verification snapshot per material line
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Description</th>
                      <th scope="col">Location</th>
                      <th scope="col">Requested</th>
                      <th scope="col">Available</th>
                      <th scope="col">Shortage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {verification.lines.map((line) => (
                      <tr key={`${line.line_no}-${line.material_id ?? "none"}`}>
                        <td>{line.line_no}</td>
                        <td>{line.description}</td>
                        <td>{line.location}</td>
                        <td className="mono">
                          {formatQuantity(line.requested_quantity)}
                        </td>
                        <td className="mono">
                          {formatQuantity(line.available_quantity)}
                        </td>
                        <td className="mono">
                          {formatQuantity(line.shortage_quantity)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="field-hint">
              Point-in-time check only — no stock was reserved, held or
              deducted.
            </p>
          </>
        )}
      </Panel>

      {quotation.number ? (
        <Panel
          title="Revision history"
          aside={
            <span className="panel-aside">
              {revisionRows.length} revision
              {revisionRows.length === 1 ? "" : "s"} of {quotation.number}
            </span>
          }
        >
          <div className="audit-table-wrap">
            <table className="audit-table commercial-detail-table">
              <caption className="sr-only">
                Every revision of quotation {quotation.number}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Version</th>
                  <th scope="col">Status</th>
                  <th scope="col">Created</th>
                  <th scope="col">Open</th>
                </tr>
              </thead>
              <tbody>
                {revisionRows.map((row) => (
                  <tr key={row.id}>
                    <td>v{row.version}</td>
                    <td>
                      <StatusPill status={row.status} />
                    </td>
                    <td>{formatDateTime(row.created_at)}</td>
                    <td>
                      {row.id === quotation.id ? (
                        <span className="field-hint">Current view</span>
                      ) : (
                        <Link
                          className="inline-link"
                          href={`/commercial/quotations/${row.id}`}
                        >
                          Open v{row.version}
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : null}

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
                  {mismatchLabel(po.mismatch_paise) ?? "—"}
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
                      <td className="mono">{formatInrFromPaise(line.rate_paise)}</td>
                      <td className="mono">
                        {formatInrFromPaise(line.discount_paise)}
                      </td>
                      <td className="mono">
                        {formatGstPercent(line.gst_rate_bp)}
                      </td>
                      <td className="mono">
                        {formatInrFromPaise(line.taxable_paise)}
                      </td>
                      <td className="mono">{formatInrFromPaise(line.tax_paise)}</td>
                      <td className="mono">{formatInrFromPaise(line.total_paise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {po.status === "draft" && canManage ? (
              <div className="po-draft-actions">
                <PurchaseOrderApproveForm
                  quotationId={quotation.id}
                  poId={po.id}
                  poValuePaise={po.value_paise}
                  quotationTotalPaise={po.quotation_total_paise}
                  mismatchPaise={po.mismatch_paise}
                />
                <details className="approval-review">
                  <summary>Edit draft purchase order</summary>
                  <PurchaseOrderForm
                    mode="edit"
                    quotationId={quotation.id}
                    poId={po.id}
                    initial={purchaseOrderFormValues(po)}
                  />
                </details>
              </div>
            ) : po.status !== "draft" ? (
              <p className="field-hint">
                Purchase order is {statusLabel(po.status)}; only draft POs can
                be edited or approved directly.
              </p>
            ) : null}
          </>
        ) : null}
        {!po &&
        !poError &&
        !registerError &&
        canManage &&
        (quotation.status === "issued" || quotation.status === "accepted") ? (
          <details className="approval-review" open>
            <summary>Capture purchase order</summary>
            <PurchaseOrderForm
              mode="create"
              quotationId={quotation.id}
              initial={quotationPoFormValues(quotation)}
            />
          </details>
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
        {releases ? (
          <ReleasePanel
            quotationId={quotation.id}
            quotationStatus={quotation.status}
            partLines={releasableLines}
            approvedPoId={approvedPo?.id ?? null}
            approvedPoNumber={approvedPo?.po_number ?? null}
            releases={reversibleReleases}
            canRelease={canRelease}
          />
        ) : null}
      </Panel>
    </>
  );
}

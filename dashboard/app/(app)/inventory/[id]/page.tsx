import Link from "next/link";
import { notFound } from "next/navigation";

import { AuditHistory } from "@/components/AuditHistory";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { MaterialDecisionForm } from "@/components/MaterialDecisionForm";
import { MaterialSlipEvidence } from "@/components/MaterialSlipEvidence";
import { StockImpactStrip } from "@/components/StockImpactStrip";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { ApiError, apiGet } from "@/infrastructure/api";
import {
  APPROVER_ROLES,
  INVENTORY_ROLES,
  OPENING_STOCK_ROLES,
  OVERRIDE_ROLES,
  RECEIPT_ROLES,
  SYSTEM_ADMIN_ROLES,
  TICKET_APPROVER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import {
  billingModeLabel,
  commercialReleaseInfo,
} from "@/lib/commercial-release";
import { noApproverGuidance } from "@/lib/inventory-stock";
import { formatDateTime, formatInrFromPaise } from "@/lib/format";
import { isLedgerCursor } from "@/lib/inventory-ledger";
import {
  decisionCommentForDisplay,
  isSelfWithdrawal,
  OVERRIDE_HELPER,
  REJECT_REASON_MESSAGE,
} from "@/lib/material-decision";
import { minimumLevelLabel } from "@/lib/inventory-impact";
import {
  findOverrideAuditEvent,
  isOverrideApprovedMovement,
  overrideReasonFromAudit,
} from "@/lib/inventory-outcome";
import {
  correctionReasonFor,
  isDirectPostMovement,
  movementStatusLabel,
  movementTypeLabel,
  projectedStockOnHand,
  receiptReferenceSummary,
  signedTransactionQuantity,
  stockMovementHref,
} from "@/lib/stock-movement";
import type {
  AuditEventList,
  Availability,
  AvailabilityList,
  MaterialTransaction,
} from "@/domain/types";

export const metadata = { title: "Movement detail" };

export const dynamic = "force-dynamic";

export default async function MaterialTransactionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    error?: string;
    errorCode?: string;
    opened?: string;
    submitted?: string;
    received?: string;
    history_cursor?: string;
    decided?: string;
    override?: string;
  }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const canRecordOpening = hasRole(session, OPENING_STOCK_ROLES);
  const canOverride = hasRole(session, OVERRIDE_ROLES);
  const canManageApprovers = hasRole(session, SYSTEM_ADMIN_ROLES);
  const canRecordReceipt = hasRole(session, RECEIPT_ROLES);
  const canOpenTicket = hasRole(session, TICKET_APPROVER_ROLES);
  const canOpenCommercial = hasRole(session, APPROVER_ROLES);
  const { id } = await params;
  const {
    error,
    errorCode,
    opened,
    submitted,
    received,
    history_cursor,
    decided,
    override,
  } = await searchParams;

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

  // S6 stock impact card: current available/hold/proposed figures from the
  // availability read model (server-side, refreshed on every render).
  let stockRow: Availability | null = null;
  let stockError: string | null = null;
  let asOf = new Date().toISOString();
  if (item) {
    try {
      const query = new URLSearchParams({
        material_id: item.material_id,
        limit: "50",
        include_inactive: "true",
      });
      if (item.location_id) query.set("location_id", item.location_id);
      const projection = await apiGet<AvailabilityList>(
        `/v1/inventory/availability?${query.toString()}`,
        session.phone,
      );
      stockRow = item.location_id
        ? projection.items.find((row) => row.location_id === item.location_id) ??
          null
        : (projection.items.find(
            (row) => row.location_code === (item?.stock_location ?? ""),
          ) ??
          projection.items[0] ??
          null);
      asOf = new Date().toISOString();
    } catch (err) {
      stockError =
        err instanceof Error
          ? err.message
          : "Current stock figures could not load.";
    }
  }

  let auditHistory: AuditEventList = { items: [], next_cursor: null };
  let auditHistoryError: string | null = null;
  const historyCursor = isLedgerCursor(history_cursor) ? history_cursor : "";
  if (item) {
    const query = new URLSearchParams({ limit: "50" });
    if (historyCursor) query.set("cursor", historyCursor);
    try {
      auditHistory = await apiGet<AuditEventList>(
        `/v1/audit/entities/inventory_transaction/${item.id}?${query.toString()}`,
        session.phone,
      );
    } catch (err) {
      auditHistoryError =
        err instanceof Error ? err.message : "Movement history could not load.";
    }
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

  const isProposed = item.status === "proposed";
  const isSubmitter = session.userId === item.submitted_by;
  const noApproverHelp = item.no_approver_available
    ? noApproverGuidance({
        canManageUsers: canManageApprovers,
        isSubmitter,
      })
    : null;
  const isWithdrawal = isSelfWithdrawal(item);
  const movementLabel = movementTypeLabel(item.transaction_type, item.quantity);
  const absQuantity = Math.abs(item.quantity);
  const signedQuantity = signedTransactionQuantity(
    item.transaction_type,
    item.quantity,
  );
  const projectedOnHand = stockRow
    ? projectedStockOnHand(stockRow.on_hand, signedQuantity)
    : null;
  const projectedNegative =
    isProposed && projectedOnHand !== null && projectedOnHand < 0;
  const effectiveLocationId = item.location_id ?? stockRow?.location_id ?? null;
  // MDA-163/MDA-164/MDA-187: received and opening rows post immediately.
  const isDirectPost = isDirectPostMovement(item.transaction_type);
  const statusText = movementStatusLabel(item.transaction_type, item.status);
  const receiptSummary =
    item.transaction_type === "received" ? receiptReferenceSummary(item) : "";
  const canRecordCorrection = isDirectPost && item.status === "approved";
  const correctionHref = canRecordCorrection
    ? stockMovementHref({
        materialId: item.material_id,
        locationId: effectiveLocationId,
        kind: "adjustment_decrease",
        reason: correctionReasonFor(item),
        quantity: absQuantity,
        partSerial: item.part_serial ?? null,
      })
    : null;
  const anotherReceiptQuery = new URLSearchParams();
  if (item.supplier_name) anotherReceiptQuery.set("supplier", item.supplier_name);
  if (item.grn_reference) anotherReceiptQuery.set("grn", item.grn_reference);
  if (item.invoice_reference) {
    anotherReceiptQuery.set("invoice_reference", item.invoice_reference);
  }
  if (item.invoice_date) anotherReceiptQuery.set("invoice_date", item.invoice_date);
  if (item.grn_line_no) anotherReceiptQuery.set("grn_line_no", item.grn_line_no);
  if (effectiveLocationId) {
    anotherReceiptQuery.set("location_id", effectiveLocationId);
  }
  const anotherReceiptHref = anotherReceiptQuery.toString()
    ? `/inventory/receipts?${anotherReceiptQuery.toString()}`
    : "/inventory/receipts";
  const releaseInfo = item.ticket_id ? commercialReleaseInfo(item) : null;
  const stockContext =
    stockRow && projectedOnHand !== null
      ? {
          materialLabel: `${item.material_name ?? item.material_code ?? "Material"}${
            item.material_code ? ` (${item.material_code})` : ""
          }`,
          locationCode: stockRow.location_code,
          onHand: stockRow.on_hand,
          signedQuantity,
          projected: projectedOnHand,
          unit: stockRow.unit,
        }
      : null;
  const overrideEvent = findOverrideAuditEvent(auditHistory.items);
  const overrideApproved = isOverrideApprovedMovement({
    status: item.status,
    isDirectPost,
    overrideEvent,
    decidedOverrideParam: decided === "approve" && override === "1",
  });
  const overrideReason = overrideReasonFromAudit(overrideEvent);
  const materialLabel = `${item.material_name ?? item.material_code ?? "Material"}${
    item.material_code ? ` (${item.material_code})` : ""
  }`;
  const movementSummaryText = `${movementLabel} ${absQuantity} ${item.unit}`;
  const impactStock = stockRow
    ? {
        onHand: stockRow.on_hand,
        proposed: stockRow.proposed,
        held: stockRow.held,
        available: stockRow.available,
        unit: stockRow.unit,
        effectiveMinimum:
          stockRow.effective_minimum ?? stockRow.minimum_level ?? null,
        minimumSource: stockRow.minimum_source ?? "none",
        locationCode: stockRow.location_code,
        locationName: stockRow.location_name,
        negativeException: Boolean(stockRow.negative_exception),
        incomingPending: stockRow.incoming_pending,
        incomingInTransit: stockRow.incoming_in_transit,
        outgoingInTransit: stockRow.outgoing_in_transit,
      }
    : null;
  const isFieldMovement = ["used", "damaged", "returned", "replaced"].includes(
    item.transaction_type,
  );

  return (
    <>
      <Breadcrumbs
        route="/inventory/[id]"
        roles={session.roles}
        currentLabel={item.material_code ?? "Material movement"}
      />

      <PageHeader
        title={item.material_name ?? "Material movement"}
        subtitle={`${movementLabel} ${absQuantity} ${item.unit}${
          item.ticket_code ? ` · ${item.ticket_code}` : ""
        }${receiptSummary ? ` · ${receiptSummary}` : ""}`}
        meta={
          <div className="header-pills">
            <StatusPill status={item.status} label={statusText} />
            {correctionHref ? (
              <Link className="btn" href={correctionHref}>
                Record correction
              </Link>
            ) : null}
            <span className="mono">{item.id.slice(0, 8)}</span>
          </div>
        }
      />

      {!isDirectPost && item.status === "rejected" ? (
        <div className="banner banner-info" role="status">
          <strong>Movement rejected — stock unchanged.</strong> No stock was
          deducted. The reason is visible to the submitter so the entry can be
          corrected.
          <div className="decision-actions" style={{ marginTop: "8px" }}>
            <Link className="inline-link" href="/inventory">
              View inventory
            </Link>
            <Link
              className="inline-link"
              href={`/inventory/materials/${item.material_id}`}
            >
              View material
            </Link>
          </div>
        </div>
      ) : null}

      {!isDirectPost && item.status === "approved" && overrideApproved ? (
        <div className="banner banner-ok" role="status">
          <strong>
            Approved with negative-stock override by{" "}
            {item.approved_by_name ?? "an approver"}.
          </strong>{" "}
          {stockRow ? (
            <>
              On hand is now {stockRow.on_hand} {stockRow.unit} at{" "}
              {stockRow.location_code}.{" "}
            </>
          ) : null}
          This exception is recorded in the audit trail.
          <div className="decision-actions" style={{ marginTop: "8px" }}>
            <Link className="inline-link" href="/inventory">
              View inventory
            </Link>
            <Link
              className="inline-link"
              href={`/inventory/materials/${item.material_id}`}
            >
              View material
            </Link>
          </div>
        </div>
      ) : null}

      {!isDirectPost &&
      item.status === "approved" &&
      !overrideApproved ? (
        <div className="banner banner-ok" role="status">
          <strong>Movement approved — stock updated.</strong>{" "}
          {stockRow ? (
            <>
              {item.material_name ?? item.material_code ?? "Material"}: on hand{" "}
              {stockRow.on_hand} {stockRow.unit}, available {stockRow.available}{" "}
              {stockRow.unit} at {stockRow.location_code}.
            </>
          ) : (
            <>Current balance summary is unavailable: {stockError ?? "stock figures could not load"}.</>
          )}
          <div className="decision-actions" style={{ marginTop: "8px" }}>
            <Link className="inline-link" href="/inventory">
              View inventory
            </Link>
            <Link
              className="inline-link"
              href={`/inventory/materials/${item.material_id}`}
            >
              View material
            </Link>
          </div>
        </div>
      ) : null}

      {correctionHref ? (
        <div className="callout" role="note">
          <strong>Posted entries are not edited or deleted</strong>
          <p>
            To fix a mis-posted{" "}
            {item.transaction_type === "received"
              ? "receipt"
              : "opening stock"}{" "}
            entry, record a correction as an adjustment decrease proposal. A
            different inventory approver must approve it before stock changes;
            the original movement stays in the ledger.{" "}
            <Link className="inline-link" href={correctionHref}>
              Record correction
            </Link>
          </p>
        </div>
      ) : null}

      {isProposed && item.no_approver_available && noApproverHelp ? (
        <div className="banner banner-warn" role="status">
          <strong>No other approver available — assign another inventory approver.</strong>{" "}
          The submitter was the only active eligible approver when this
          movement was proposed. {noApproverHelp.detail}
          {noApproverHelp.actionHref && noApproverHelp.actionLabel ? (
            <>
              {" "}
              <Link
                className="inline-link"
                href={noApproverHelp.actionHref}
              >
                {noApproverHelp.actionLabel}
              </Link>
            </>
          ) : null}
        </div>
      ) : null}

      {opened === "1" && item.transaction_type === "opening" ? (
        <div className="banner banner-ok" role="status">
          <strong>
            Opening stock recorded — {absQuantity} {item.unit} at{" "}
            {item.stock_location ?? "location"}.
          </strong>
          {stockRow ? (
            <>
              {" "}
              New balance: on hand {stockRow.on_hand} {stockRow.unit}, available{" "}
              {stockRow.available} {stockRow.unit}.
            </>
          ) : null}
          {stockError ? (
            <> Balance summary unavailable: {stockError}.</>
          ) : null}
          <div className="decision-actions" style={{ marginTop: "8px" }}>
            <Link className="inline-link" href="/inventory">
              View in inventory
            </Link>
            <Link className="inline-link" href="/inventory/new">
              Record another
            </Link>
            <Link
              className="inline-link"
              href={`/inventory/materials/${item.material_id}`}
            >
              View material
            </Link>
          </div>
        </div>
      ) : null}

      {received === "1" && item.transaction_type === "received" ? (
        <div className="banner banner-ok" role="status">
          <strong>
            Supplier receipt recorded — {item.supplier_name ?? "supplier"}{" "}
            {item.grn_reference
              ? `GRN ${item.grn_reference}`
              : `invoice ${item.invoice_reference ?? ""}`.trim()}: {absQuantity}{" "}
            {item.unit} of {item.material_name ?? item.material_code} at{" "}
            {item.stock_location ?? "location"}.
          </strong>
          {stockRow ? (
            <>
              {" "}
              New balance: on hand {stockRow.on_hand} {stockRow.unit},
              available {stockRow.available} {stockRow.unit}.
            </>
          ) : null}
          {stockError ? (
            <> Balance summary unavailable: {stockError}.</>
          ) : null}
          <div className="decision-actions" style={{ marginTop: "8px" }}>
            <Link className="inline-link" href={anotherReceiptHref}>
              Record another receipt
            </Link>
            <Link className="inline-link" href="/inventory">
              View inventory
            </Link>
            <Link
              className="inline-link"
              href={`/inventory/materials/${item.material_id}`}
            >
              View material
            </Link>
          </div>
        </div>
      ) : null}

      {submitted === "1" &&
      item.transaction_type === "adjustment" &&
      isProposed ? (
        <div className="banner banner-ok" role="status">
          <strong>
            Adjustment submitted for approval —{" "}
            {item.quantity < 0 ? "decrease" : "increase"} {absQuantity}{" "}
            {item.unit} at {item.stock_location ?? "location"}.
          </strong>{" "}
          A different inventory approver must approve it; stock changes only
          after approval.
          <div className="decision-actions" style={{ marginTop: "8px" }}>
            <Link className="inline-link" href="/inventory">
              View pending movements
            </Link>
            <Link className="inline-link" href="/inventory/new">
              Record another
            </Link>
            <Link
              className="inline-link"
              href={`/inventory/materials/${item.material_id}`}
            >
              View material
            </Link>
          </div>
        </div>
      ) : null}

      {error &&
      !(errorCode === "REJECT_REASON_REQUIRED" && isProposed) ? (
        <div className="banner banner-error" role="alert">
          {error}{" "}
          {errorCode === "NEGATIVE_STOCK_BLOCKED" && isProposed ? (
            <div className="decision-actions" style={{ marginTop: "8px" }}>
              {canRecordOpening ? (
                <Link
                  className="inline-link"
                  href={stockMovementHref({
                    materialId: item.material_id,
                    locationId: effectiveLocationId,
                    kind: "opening",
                  })}
                >
                  Record opening stock
                </Link>
              ) : null}
              <Link
                className="inline-link"
                href={stockMovementHref({
                  materialId: item.material_id,
                  locationId: effectiveLocationId,
                  kind: "adjustment_increase",
                })}
              >
                Add stock by adjustment
              </Link>
              <span className="field-hint">
                Or reject the movement with a reason below.
              </span>
            </div>
          ) : null}
          {errorCode === "SELF_APPROVAL_FORBIDDEN" && isProposed ? (
            <span> Use the withdraw action below with a reason.</span>
          ) : null}
          {errorCode === "INVENTORY_TXN_ALREADY_DECIDED" ? (
            <>
              {" "}
              <Link className="inline-link" href={`/inventory/${item.id}`}>
                Refresh
              </Link>
            </>
          ) : null}
          {errorCode === "MATERIAL_INACTIVE" && isProposed ? (
            <>
              {" "}
              <Link
                className="inline-link"
                href={`/inventory/materials/${item.material_id}`}
              >
                Open material
              </Link>{" "}
              to reactivate it, or reject the movement with a reason below.
            </>
          ) : null}
          {errorCode === "STOCK_CHANGED" && isProposed ? (
            <>
              {" "}
              <Link className="inline-link" href={`/inventory/${item.id}`}>
                Refresh figures
              </Link>{" "}
              and review the updated stock before approving again.
            </>
          ) : null}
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
                <dd>{movementLabel}</dd>
              </div>
              <div>
                <dt>Condition</dt>
                <dd>{item.condition ?? "—"}</dd>
              </div>
              <div>
                <dt>Quantity</dt>
                <dd className="mono">
                  {item.transaction_type === "adjustment"
                    ? `${item.quantity < 0 ? "−" : "+"}${absQuantity} ${item.unit}`
                    : `${absQuantity} ${item.unit}`}
                </dd>
              </div>
              <div>
                <dt>Stock location</dt>
                <dd>{item.stock_location ?? "Unassigned"}</dd>
              </div>
              <div>
                <dt>{isDirectPost ? "Recorded by" : "Submitted by"}</dt>
                <dd>{item.submitted_by_name ?? "—"}</dd>
              </div>
              <div>
                <dt>{isDirectPost ? "Recorded" : "Submitted"}</dt>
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
              {item.count_session_id ? (
                <div>
                  <dt>Cycle count</dt>
                  <dd>
                    <Link
                      className="inline-link"
                      href={`/inventory/cycle-counts/${item.count_session_id}`}
                    >
                      {item.count_code ?? "View cycle count"}
                    </Link>
                  </dd>
                </div>
              ) : null}
              {!isDirectPost ? (
                <>
                  <div>
                    <dt>Approved by</dt>
                    <dd>{item.approved_by_name ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Decided</dt>
                    <dd>{formatDateTime(item.approved_at)}</dd>
                  </div>
                </>
              ) : null}
              {item.part_serial ? (
                <div>
                  <dt>Serial</dt>
                  <dd className="mono">{item.part_serial}</dd>
                </div>
              ) : null}
              {item.supplier_name ? (
                <div>
                  <dt>Supplier</dt>
                  <dd>{item.supplier_name}</dd>
                </div>
              ) : null}
              {item.grn_reference ? (
                <div>
                  <dt>GRN reference</dt>
                  <dd className="mono">{item.grn_reference}</dd>
                </div>
              ) : null}
              {item.invoice_reference ? (
                <div>
                  <dt>Invoice reference</dt>
                  <dd className="mono">{item.invoice_reference}</dd>
                </div>
              ) : null}
              {item.invoice_date ? (
                <div>
                  <dt>Invoice date</dt>
                  <dd>{item.invoice_date}</dd>
                </div>
              ) : null}
              {item.grn_line_no ? (
                <div>
                  <dt>GRN line no.</dt>
                  <dd className="mono">{item.grn_line_no}</dd>
                </div>
              ) : null}
              {item.received_cost_price_minor !== null &&
              item.received_cost_price_minor !== undefined ? (
                <div>
                  <dt>Received cost</dt>
                  <dd>{formatInrFromPaise(item.received_cost_price_minor)}</dd>
                </div>
              ) : null}
              {item.transfer_group_id ? (
                <div>
                  <dt>Transfer</dt>
                  <dd>
                    <Link
                      className="inline-link"
                      href={`/inventory/transfers/${item.transfer_group_id}`}
                    >
                      View transfer
                    </Link>
                  </dd>
                </div>
              ) : null}
            </dl>

            {item.reason ? (
              <div className="callout">
                <strong>
                  {isFieldMovement ? "Reason from field" : "Reason"}
                </strong>
                <p>{item.reason}</p>
              </div>
            ) : null}
          </Panel>

          {releaseInfo ? (
            <Panel
              title="Commercial release"
              aside={
                <span className="panel-aside">
                  {item.ticket_billing_mode
                    ? billingModeLabel(item.ticket_billing_mode)
                    : "Customer billable"}
                </span>
              }
            >
              <div
                className={releaseInfo.required ? "callout callout-warn" : "callout"}
                role="status"
              >
                <strong>{releaseInfo.title}</strong>
                <p>{releaseInfo.detail}</p>
              </div>
              <dl className="kv two-col">
                <div>
                  <dt>Ticket billing mode</dt>
                  <dd>{billingModeLabel(item.ticket_billing_mode)}</dd>
                </div>
                <div>
                  <dt>Material chargeable</dt>
                  <dd>{item.material_chargeable ? "Chargeable" : "Non-chargeable"}</dd>
                </div>
                <div>
                  <dt>Release status</dt>
                  <dd>
                    {item.parts_release_id
                      ? `Parts release linked (${item.parts_release_id.slice(0, 8)})`
                      : releaseInfo.required
                        ? "No parts release linked"
                        : "Not required"}
                  </dd>
                </div>
                {item.original_transaction_id ? (
                  <div>
                    <dt>Original issue</dt>
                    <dd className="mono">
                      {item.original_transaction_id.slice(0, 8)}
                    </dd>
                  </div>
                ) : null}
              </dl>
              {releaseInfo.required ? (
                <div className="decision-actions" style={{ marginTop: "8px" }}>
                  {canOpenTicket ? (
                    <Link
                      className="inline-link"
                      href={`/tickets/${item.ticket_id}`}
                    >
                      Open ticket
                    </Link>
                  ) : null}
                  {canOpenCommercial ? (
                    <Link className="inline-link" href="/commercial">
                      Commercial register
                    </Link>
                  ) : null}
                  {!canOpenTicket && !canOpenCommercial ? (
                    <span className="field-hint">
                      Ask a reporting manager or system admin to record the
                      quotation/PO parts release.
                    </span>
                  ) : null}
                </div>
              ) : null}
            </Panel>
          ) : null}

          {!isDirectPost ? (
            <Panel
              title="Material slip"
              aside={
                <span className="panel-aside">
                  {item.evidence_attachment_id ? "1 attachment" : "0 attachments"}
                </span>
              }
            >
              {item.evidence_attachment_id ? (
                <>
                  <MaterialSlipEvidence
                    attachmentId={item.evidence_attachment_id}
                    materialName={
                      item.material_name ?? item.material_code ?? "Material"
                    }
                    ticketCode={item.ticket_code}
                  />
                  <p className="field-hint" style={{ marginTop: "8px" }}>
                    Check the slip matches the material, quantity and condition
                    entered before you decide.
                  </p>
                </>
              ) : (
                <p className="muted">No material slip was attached.</p>
              )}
            </Panel>
          ) : null}

          <Panel
            title="History"
            aside={
              <span className="panel-aside">
                <Link
                  className="inline-link"
                  href={`/inventory/materials/${item.material_id}?tab=history`}
                >
                  Material history
                </Link>
                {" · "}
                <Link
                  className="inline-link"
                  href={`/inventory/${item.id}`}
                >
                  Refresh
                </Link>
              </span>
            }
          >
            {auditHistoryError ? (
              <div className="banner banner-error" role="alert">
                {auditHistoryError}{" "}
                <Link className="inline-link" href={`/inventory/${item.id}`}>
                  Retry
                </Link>
              </div>
            ) : null}
            {!auditHistoryError && auditHistory.items.length === 0 ? (
              <EmptyState
                title="No history yet"
                body="Proposal, decision and override events for this movement will appear here."
              />
            ) : null}
            {auditHistory.items.length > 0 ? (
              <>
                <AuditHistory
                  events={auditHistory.items}
                  canOpenTicket={canOpenTicket}
                  showEntityLink={false}
                />
                {historyCursor || auditHistory.next_cursor ? (
                  <div className="audit-history-pager">
                    <span className="muted">
                      {auditHistory.items.length} event
                      {auditHistory.items.length === 1 ? "" : "s"} shown
                      {historyCursor ? " · older page" : ""}
                    </span>
                    <div className="decision-actions">
                      {historyCursor ? (
                        <Link className="btn" href={`/inventory/${item.id}`}>
                          Newest first
                        </Link>
                      ) : null}
                      {auditHistory.next_cursor ? (
                        <Link
                          className="btn"
                          href={`/inventory/${item.id}?history_cursor=${encodeURIComponent(
                            auditHistory.next_cursor,
                          )}`}
                        >
                          Older events
                        </Link>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </>
            ) : null}
          </Panel>
        </div>

        <aside className="case-side">
          <Panel
            title="Stock impact"
            aside={
              <span className="panel-aside">as of {formatDateTime(asOf)}</span>
            }
          >
            {stockError ? (
              <div className="banner banner-warn" role="status">
                {stockError}
              </div>
            ) : null}
            {stockRow && impactStock ? (
              <>
                {!isDirectPost ? (
                  <StockImpactStrip
                    kind={
                      isProposed
                        ? "proposed"
                        : item.status === "approved"
                          ? "approved"
                          : "rejected"
                    }
                    stock={impactStock}
                    signedQuantity={signedQuantity}
                  />
                ) : null}
                <dl className="kv">
                  <div>
                    <dt>Location</dt>
                    <dd>
                      {stockRow.location_code} · {stockRow.location_name}
                    </dd>
                  </div>
                  <div>
                    <dt>Current on hand</dt>
                    <dd className="mono">
                      {stockRow.on_hand} {stockRow.unit}
                    </dd>
                  </div>
                  <div>
                    <dt>Proposed (pending outgoing)</dt>
                    <dd className="mono">
                      {stockRow.proposed} {stockRow.unit}
                    </dd>
                  </div>
                  <div>
                    <dt>Held</dt>
                    <dd className="mono">
                      {stockRow.held} {stockRow.unit}
                    </dd>
                  </div>
                  <div>
                    <dt>Available</dt>
                    <dd className="mono">
                      {stockRow.available} {stockRow.unit}
                    </dd>
                  </div>
                  <div>
                    <dt>Minimum level</dt>
                    <dd>
                      {minimumLevelLabel(
                        impactStock.effectiveMinimum,
                        stockRow.unit,
                        impactStock.minimumSource,
                      )}
                    </dd>
                  </div>
                  {(stockRow.incoming_in_transit ?? 0) > 0 ? (
                    <div>
                      <dt>Incoming in transit</dt>
                      <dd className="mono">
                        {stockRow.incoming_in_transit} {stockRow.unit}
                      </dd>
                    </div>
                  ) : null}
                  {(stockRow.outgoing_in_transit ?? 0) > 0 ? (
                    <div>
                      <dt>Outgoing in transit</dt>
                      <dd className="mono">
                        {stockRow.outgoing_in_transit} {stockRow.unit}
                      </dd>
                    </div>
                  ) : null}
                  {isProposed ? (
                    <>
                      <div>
                        <dt>This movement</dt>
                        <dd className="mono">
                          {signedQuantity > 0 ? "+" : ""}
                          {signedQuantity} {stockRow.unit}
                        </dd>
                      </div>
                      <div>
                        <dt>Projected after approval</dt>
                        <dd className="mono">
                          {projectedOnHand} {stockRow.unit}
                        </dd>
                      </div>
                    </>
                  ) : null}
                </dl>
                {stockRow.negative_exception ? (
                  <div className="banner banner-warn" role="status">
                    <strong>Negative stock — exception.</strong> On hand is
                    below zero at {stockRow.location_code}. Clear it with a
                    receipt or positive adjustment; new holds are blocked while
                    negative.
                    <div
                      className="decision-actions"
                      style={{ marginTop: "8px" }}
                    >
                      {canRecordReceipt ? (
                        <Link
                          className="inline-link"
                          href="/inventory/receipts"
                        >
                          Record supplier receipt
                        </Link>
                      ) : null}
                      <Link
                        className="inline-link"
                        href={stockMovementHref({
                          materialId: item.material_id,
                          locationId: effectiveLocationId,
                          kind: "adjustment_increase",
                        })}
                      >
                        Add stock by adjustment
                      </Link>
                    </div>
                  </div>
                ) : null}
                {projectedNegative ? (
                  <div className="banner banner-warn" role="status">
                    <strong>
                      Approving would take on hand to {projectedOnHand}{" "}
                      {stockRow.unit} at {stockRow.location_code}.
                    </strong>{" "}
                    On hand {stockRow.on_hand}, movement {signedQuantity}.{" "}
                    {canOverride && !isSubmitter
                      ? "If this is an approved exception, use the negative-stock override below; otherwise record opening stock, add stock by adjustment, or reject with a reason."
                      : "Your role cannot override negative stock. Record opening stock, add stock by adjustment, or reject with a reason."}
                    <div className="decision-actions" style={{ marginTop: "8px" }}>
                      {canRecordOpening ? (
                        <Link
                          className="inline-link"
                          href={stockMovementHref({
                            materialId: item.material_id,
                            locationId: effectiveLocationId,
                            kind: "opening",
                          })}
                        >
                          Record opening stock
                        </Link>
                      ) : null}
                      <Link
                        className="inline-link"
                        href={stockMovementHref({
                          materialId: item.material_id,
                          locationId: effectiveLocationId,
                          kind: "adjustment_increase",
                        })}
                      >
                        Add stock by adjustment
                      </Link>
                    </div>
                  </div>
                ) : null}
                {!isProposed ? (
                  <p className="field-hint">
                    This movement is {statusText}; the figures above are the
                    current stock.
                  </p>
                ) : null}
              </>
            ) : !stockError ? (
              <p className="muted">
                Current stock figures are unavailable for this location.
              </p>
            ) : null}
            {stockError ? (
              <p className="field-hint">
                Stock figures could not be refreshed. Open refresh or try again;
                no stale balance is shown.
              </p>
            ) : null}
            <div className="form-actions">
              <Link className="btn" href={`/inventory/${item.id}`}>
                Refresh figures
              </Link>
            </div>
            <p className="field-hint">
              Figures are loaded from the server and re-checked when the
              decision is submitted.
            </p>
          </Panel>

          {!isDirectPost ? (
            <Panel id="inventory-decision" title="Inventory decision">
              {isProposed ? (
                <MaterialDecisionForm
                  transactionId={item.id}
                  isSubmitter={isSubmitter}
                  serverRejectError={
                    errorCode === "REJECT_REASON_REQUIRED"
                      ? error ?? REJECT_REASON_MESSAGE
                      : null
                  }
                  projectedNegative={projectedNegative}
                  canOverride={canOverride}
                  expectedProjected={projectedOnHand}
                  stockContext={stockContext}
                  materialLabel={materialLabel}
                  movementSummary={movementSummaryText}
                  ticketCode={item.ticket_code}
                  locationSummary={
                    stockRow
                      ? `${stockRow.location_code} · ${stockRow.location_name}`
                      : item.stock_location
                  }
                />
              ) : (
                <div className="decision-summary">
                  <StatusPill status={item.status} />
                  <p className="decision-comment">
                    {item.status === "approved"
                      ? "Stock is updated from this approved movement."
                      : "This movement was rejected and does not change stock."}
                  </p>
                  {item.status === "approved" && overrideApproved ? (
                    <>
                      <div className="callout callout-warn">
                        <strong>Override reason</strong>
                        <p>
                          {overrideReason ??
                            (auditHistoryError
                              ? "Override reason is recorded in movement history, which could not load."
                              : "No override reason was returned in the audit history.")}
                        </p>
                        {auditHistoryError ? (
                          <>
                            {" "}
                            <Link
                              className="inline-link"
                              href={`/inventory/${item.id}`}
                            >
                              Retry
                            </Link>
                          </>
                        ) : null}
                      </div>
                      <div className="callout">
                        <strong>Recorded as an audited exception</strong>
                        <p>{OVERRIDE_HELPER}</p>
                      </div>
                    </>
                  ) : null}
                  {item.status === "approved" && item.decision_comment ? (
                    <div className="callout">
                      <strong>Approval note</strong>
                      <p>{item.decision_comment}</p>
                    </div>
                  ) : null}
                  {item.status === "rejected" ? (
                    <div className="callout callout-danger">
                      <strong>
                        {isWithdrawal
                          ? "Reason for withdrawal"
                          : "Reason for rejection"}
                      </strong>
                      <p>{decisionCommentForDisplay(item.decision_comment)}</p>
                    </div>
                  ) : null}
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
                  {item.status === "approved" && stockRow ? (
                    <div className="callout">
                      <strong>Next step</strong>
                      <p>
                        Nothing more to do for this movement. The stock ledger
                        now shows {stockRow.available} {stockRow.unit} available
                        at {stockRow.location_code}.
                      </p>
                    </div>
                  ) : null}
                  {item.status === "rejected" ? (
                    <div className="callout">
                      <strong>Next step</strong>
                      <p>
                        The field engineer can resubmit a corrected movement
                        with the right quantity or material.
                      </p>
                    </div>
                  ) : null}
                </div>
              )}
            </Panel>
          ) : null}
        </aside>
      </div>
    </>
  );
}

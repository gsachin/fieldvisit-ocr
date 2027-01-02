import Link from "next/link";
import { notFound } from "next/navigation";

import { AuditHistory } from "@/components/AuditHistory";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { ConfirmActionForm } from "@/components/ConfirmActionForm";
import { TransferCancelForm } from "@/components/TransferCancelForm";
import { EmptyState } from "@/components/ui/EmptyState";
import { TransferResolutionLinks } from "@/components/TransferResolutionLinks";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { ApiError, apiGet } from "@/infrastructure/api";
import {
  INVENTORY_ROLES,
  TRANSFER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import { formatDateTime } from "@/lib/format";
import { isLedgerCursor } from "@/lib/inventory-ledger";
import {
  formatUnitQuantities,
  isTransferId,
  transferLineLedgerLinks,
  transferQueryError,
  transferStatusTimeline,
} from "@/lib/transfers";
import { transferDetailLoadError } from "@/lib/transfers-list";
import type { AuditEventList, StockTransfer } from "@/domain/types";

import { receiveTransferAction } from "./actions";

export const metadata = { title: "Transfer detail" };

export const dynamic = "force-dynamic";

export default async function TransferDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    error_code?: string;
    error?: string;
    action?: string | string[];
    dispatched?: string;
    received?: string;
    cancelled?: string;
    history_cursor?: string;
  }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const canTransfer = hasRole(session, TRANSFER_ROLES);
  const { id } = await params;
  const {
    error_code,
    action,
    dispatched,
    received,
    cancelled,
    history_cursor,
  } = await searchParams;
  const queryError = transferQueryError(error_code);
  const errorActions = Array.isArray(action)
    ? action
    : action
      ? [action]
      : [];

  let transfer: StockTransfer | null = null;
  let loadError: string | null = null;
  if (!isTransferId(id)) {
    loadError =
      "This transfer link is invalid. Check the URL or return to the transfers list.";
  } else {
    try {
      transfer = await apiGet<StockTransfer>(
        `/v1/inventory/transfers/${id}`,
        session.phone,
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) notFound();
      loadError = transferDetailLoadError(err);
    }
  }
  if (!transfer) {
    return (
      <>
        <PageHeader title="Transfer unavailable" />
        <div className="banner banner-error" role="alert">
          {loadError ?? "The transfer could not load."}
        </div>
        <Link className="btn" href="/inventory/transfers">
          Back to transfers
        </Link>
      </>
    );
  }
  const historyCursor = isLedgerCursor(history_cursor) ? history_cursor : "";
  let history: AuditEventList = { items: [], next_cursor: null };
  let historyError: string | null = null;
  const historyQuery = new URLSearchParams({ limit: "50" });
  if (historyCursor) historyQuery.set("cursor", historyCursor);
  try {
    history = await apiGet<AuditEventList>(
      `/v1/audit/entities/stock_transfer/${transfer.id}?${historyQuery.toString()}`,
      session.phone,
    );
  } catch {
    historyError =
      "Transfer history could not load. Check your connection and try again.";
  }
  const timeline = transferStatusTimeline(transfer);
  const historyHref = (cursor?: string) =>
    cursor
      ? `/inventory/transfers/${transfer.id}?history_cursor=${encodeURIComponent(cursor)}`
      : `/inventory/transfers/${transfer.id}`;
  const isDispatched = transfer.status === "dispatched";
  const lineUnitTotals = formatUnitQuantities(
    transfer.lines.map((line) => ({ quantity: line.quantity, unit: line.unit })),
  );
  const transitEntries = transfer.lines
    .map((line) => ({ quantity: line.in_transit_quantity, unit: line.unit }))
    .filter((entry) => entry.quantity > 0);
  const inTransitLabel =
    transitEntries.length > 0 ? formatUnitQuantities(transitEntries) : null;

  return (
    <>
      <Breadcrumbs
        route="/inventory/transfers/[id]"
        roles={session.roles}
        currentLabel={transfer.code}
      />
      <PageHeader
        title={transfer.code}
        subtitle={`${transfer.source_location_code ?? "source"} → ${
          transfer.destination_location_code ?? "destination"
        } · ${transfer.lines.length} line${
          transfer.lines.length === 1 ? "" : "s"
        } · ${lineUnitTotals}`}
        meta={
          <div className="header-pills">
            <StatusPill status={transfer.status} />
            {inTransitLabel ? (
              <span className="pill pill-pending">
                {inTransitLabel} in transit
              </span>
            ) : null}
          </div>
        }
      />

      {dispatched === "1" && transfer.status === "dispatched" ? (
        <div className="banner banner-ok" role="status">
          <strong>Transfer dispatched.</strong> Stock left the source and is in
          transit until received at the destination or cancelled.
        </div>
      ) : null}
      {received === "1" && transfer.status === "received" ? (
        <div className="banner banner-ok" role="status">
          <strong>Transfer received.</strong> Stock was added at the
          destination and cleared from in-transit.
        </div>
      ) : null}
      {cancelled === "1" && transfer.status === "cancelled" ? (
        <div className="banner banner-ok" role="status">
          <strong>Transfer cancelled.</strong> Stock and serials were returned
          to the source location.
        </div>
      ) : null}
      {queryError ? (
        <div className="banner banner-error" role="alert">
          {queryError}
        </div>
      ) : null}
      {errorActions.length > 0 ? (
        <TransferResolutionLinks
          actions={errorActions}
          context={{
            transferId: transfer.id,
            sourceId: transfer.source_location_id,
            firstMaterialId: transfer.lines[0]?.material_id ?? null,
            firstLineIndex: transfer.lines.length > 0 ? 0 : null,
            firstSerialisedIndex: (() => {
              const index = transfer.lines.findIndex((line) =>
                Boolean(line.part_serials.length),
              );
              return index >= 0 ? index : null;
            })(),
          }}
        />
      ) : null}

      <div className="case-grid">
        <div className="case-main">
          <Panel title="Transfer">
            <dl className="kv two-col">
              <div>
                <dt>Status</dt>
                <dd>
                  <StatusPill status={transfer.status} />
                </dd>
              </div>
              <div>
                <dt>Reason</dt>
                <dd>{transfer.reason}</dd>
              </div>
              <div>
                <dt>Source</dt>
                <dd>
                  {transfer.source_location_code ?? "—"}
                  {transfer.source_location_name
                    ? ` · ${transfer.source_location_name}`
                    : ""}
                  {transfer.source_location_kind
                    ? ` (${transfer.source_location_kind})`
                    : ""}
                </dd>
              </div>
              <div>
                <dt>Destination</dt>
                <dd>
                  {transfer.destination_location_code ?? "—"}
                  {transfer.destination_location_name
                    ? ` · ${transfer.destination_location_name}`
                    : ""}
                  {transfer.destination_location_kind
                    ? ` (${transfer.destination_location_kind})`
                    : ""}
                </dd>
              </div>
              <div>
                <dt>Created by</dt>
                <dd>
                  {transfer.created_by_name ?? "—"} ·{" "}
                  {formatDateTime(transfer.created_at)}
                </dd>
              </div>
              <div>
                <dt>Dispatched by</dt>
                <dd>
                  {transfer.dispatched_by_name ?? "—"} ·{" "}
                  {formatDateTime(transfer.dispatched_at)}
                </dd>
              </div>
              <div>
                <dt>Received by</dt>
                <dd>
                  {transfer.received_by_name
                    ? `${transfer.received_by_name} · ${formatDateTime(
                        transfer.received_at,
                      )}`
                    : "—"}
                </dd>
              </div>
              <div>
                <dt>Cancelled by</dt>
                <dd>
                  {transfer.cancelled_by_name
                    ? `${transfer.cancelled_by_name} · ${formatDateTime(
                        transfer.cancelled_at,
                      )}`
                    : "—"}
                </dd>
              </div>
            </dl>
            {transfer.cancel_reason ? (
              <div className="callout callout-warn">
                <strong>Cancellation reason</strong>
                <p>{transfer.cancel_reason}</p>
              </div>
            ) : null}
          </Panel>

          <Panel
            title="Status timeline"
            aside={
              <span className="panel-aside">
                Created → dispatched → received or cancelled
              </span>
            }
          >
            <ol
              className="transfer-timeline"
              aria-label="Transfer status timeline"
            >
              {timeline.map((entry) => (
                <li className="transfer-timeline-item" key={entry.key}>
                  <strong>{entry.label}</strong>
                  <span className="transfer-timeline-meta">
                    {entry.actorName ?? "—"} ·{" "}
                    {entry.at ? formatDateTime(entry.at) : "—"}
                  </span>
                  {entry.detail ? (
                    <span className="field-hint">{entry.detail}</span>
                  ) : null}
                </li>
              ))}
            </ol>
          </Panel>

          <Panel
            title="Lines"
            aside={
              <span className="panel-aside">{lineUnitTotals} total</span>
            }
          >
            <div className="ledger transfer-lines-ledger">
              <div className="ledger-head" aria-hidden="true">
                <span>Material</span>
                <span>Qty</span>
                <span>Condition</span>
                <span>Serials</span>
                <span>In transit</span>
                <span>Ledger</span>
              </div>
              {transfer.lines.map((line) => (
                <div className="ledger-row" key={line.id}>
                  <span data-label="Material">
                    <span className="queue-title">
                      {line.material_name ?? line.material_code ?? "Material"}
                    </span>
                    <span className="queue-sub">
                      {line.material_code ?? "—"} · line {line.line_no}
                    </span>
                  </span>
                  <span data-label="Qty" className="mono">
                    {line.quantity} {line.unit}
                  </span>
                  <span data-label="Condition">{line.condition}</span>
                  <span data-label="Serials" className="mono">
                    {line.part_serials.length > 0
                      ? line.part_serials.join(", ")
                      : "—"}
                  </span>
                  <span data-label="In transit" className="mono">
                    {line.in_transit_quantity > 0
                      ? `${line.in_transit_quantity} ${line.unit}`
                      : "—"}
                  </span>
                  <span data-label="Ledger">
                    {transferLineLedgerLinks(line).map((entry, entryIndex) => {
                      if (
                        !entry.outTransactionId &&
                        !entry.inTransactionId &&
                        !entry.serial
                      ) {
                        return "—";
                      }
                      return (
                        <span
                          className="transfer-serial-ledger"
                          key={`${entry.serial || "line"}-${entryIndex}`}
                        >
                          {entry.serial ? (
                            <span className="mono">{entry.serial} </span>
                          ) : null}
                          {entry.outTransactionId ? (
                            <Link
                              className="inline-link"
                              href={`/inventory/${entry.outTransactionId}`}
                            >
                              Out
                            </Link>
                          ) : null}
                          {entry.outTransactionId && entry.inTransactionId
                            ? " · "
                            : null}
                          {entry.inTransactionId ? (
                            <Link
                              className="inline-link"
                              href={`/inventory/${entry.inTransactionId}`}
                            >
                              {transfer.status === "cancelled"
                                ? "Return to source"
                                : "In"}
                            </Link>
                          ) : null}
                        </span>
                      );
                    })}
                  </span>
                </div>
              ))}
            </div>
          </Panel>

          <Panel
            id="transfer-history"
            title="History"
            aside={
              <span className="panel-aside">
                {historyError
                  ? "History unavailable"
                  : `${history.items.length} event${
                      history.items.length === 1 ? "" : "s"
                    } · role-masked · newest first`}
              </span>
            }
          >
            {historyError ? (
              <div className="banner banner-error" role="alert">
                {historyError}{" "}
                <Link className="inline-link" href={historyHref()}>
                  Retry
                </Link>
              </div>
            ) : null}
            {!historyError && history.items.length === 0 ? (
              <EmptyState
                title="No history yet"
                body="Dispatch, receipt and cancellation events will appear here as they happen."
              />
            ) : null}
            {history.items.length > 0 ? (
              <>
                <AuditHistory events={history.items} />
                {historyCursor || history.next_cursor ? (
                  <div className="audit-history-pager">
                    <span className="muted">
                      {history.items.length} event
                      {history.items.length === 1 ? "" : "s"} shown
                      {historyCursor ? " · older page" : ""}
                    </span>
                    <div className="decision-actions">
                      {historyCursor ? (
                        <Link className="btn" href={historyHref()}>
                          Newest first
                        </Link>
                      ) : null}
                      {history.next_cursor ? (
                        <Link
                          className="btn"
                          href={historyHref(history.next_cursor)}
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
          {canTransfer && isDispatched ? (
            <>
              <Panel
                title="Receive transfer"
                aside={<span className="panel-aside">Receive all lines</span>}
              >
                <p className="decision-comment">
                  Confirm the lines, quantities and serials arrived at{" "}
                  <strong>{transfer.destination_location_code ?? "destination"}</strong>.
                  Receiving adds the stock at the destination atomically; partial
                  receipt is not supported.
                </p>
                <ConfirmActionForm
                  action={receiveTransferAction}
                  hidden={{ transferId: transfer.id }}
                  triggerLabel="Receive transfer"
                  triggerClassName="btn btn-primary btn-block"
                  title="Confirm transfer receipt"
                  confirmLabel="Confirm receive"
                  pendingLabel="Receiving…"
                >
                  <p>
                    Receive {transfer.lines.length} line
                    {transfer.lines.length === 1 ? "" : "s"} at{" "}
                    {transfer.destination_location_code ?? "destination"}:
                  </p>
                  <ul>
                    {transfer.lines.map((line) => (
                      <li key={line.id}>
                        {line.material_code ?? line.material_name} ·{" "}
                        {line.quantity} {line.unit} ({line.condition})
                        {line.part_serials.length > 0
                          ? ` · serials ${line.part_serials.join(", ")}`
                          : ""}
                      </li>
                    ))}
                  </ul>
                  <p className="field-hint">
                    Mismatch or damage? Cancel the transfer before receipt, or
                    use an adjustment after receipt.
                  </p>
                </ConfirmActionForm>
              </Panel>

              <Panel
                id="transfer-cancel"
                title="Cancel transfer"
                aside={<span className="panel-aside">Before receipt</span>}
              >
                <TransferCancelForm transferId={transfer.id} />
              </Panel>
            </>
          ) : (
            <Panel title="Transfer actions">
              {isDispatched ? (
                <p className="muted">
                  Only inventory users or system admins can receive or cancel
                  this transfer.
                </p>
              ) : transfer.status === "cancelled" ? (
                <p className="muted">
                  This transfer is cancelled. Stock and serials were returned to
                  the source location.
                  {canTransfer
                    ? " Create a new transfer if you still need to move stock."
                    : ""}
                </p>
              ) : transfer.status === "received" ? (
                <p className="muted">
                  This transfer has been received. Stock was added at the
                  destination.
                  {canTransfer
                    ? " Corrections after receipt use an adjustment or a transfer back."
                    : ""}
                </p>
              ) : (
                <p className="muted">
                  This transfer is {transfer.status}. No actions are available
                  for your role or this state.
                </p>
              )}
            </Panel>
          )}
        </aside>
      </div>
    </>
  );
}

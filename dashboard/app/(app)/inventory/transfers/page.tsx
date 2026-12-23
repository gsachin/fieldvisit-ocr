import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import {
  INVENTORY_ROLES,
  TRANSFER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import { formatDateTime } from "@/lib/format";
import { formatUnitQuantities } from "@/lib/transfers";
import type { StockTransfer, StockTransferList } from "@/domain/types";

export const dynamic = "force-dynamic";

const STATUS_OPTIONS = [
  { value: "dispatched", label: "Dispatched / in transit" },
  { value: "received", label: "Received" },
  { value: "cancelled", label: "Cancelled" },
];

export default async function TransfersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; cursor?: string; error?: string }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const canTransfer = hasRole(session, TRANSFER_ROLES);
  const params = await searchParams;
  const status = STATUS_OPTIONS.some((option) => option.value === params.status)
    ? (params.status as string)
    : "";
  const query = new URLSearchParams({ limit: "50" });
  if (status) query.set("status", status);
  if (params.cursor) query.set("cursor", params.cursor);

  let transfers: StockTransfer[] = [];
  let nextCursor: string | null = null;
  let loadError: string | null = null;
  try {
    const response = await apiGet<StockTransferList>(
      `/v1/inventory/transfers?${query.toString()}`,
      session.phone,
    );
    transfers = response.items;
    nextCursor = response.next_cursor;
  } catch (err) {
    loadError =
      err instanceof Error ? err.message : "Stock transfers could not load.";
  }
  const nextQuery = new URLSearchParams();
  if (status) nextQuery.set("status", status);
  if (nextCursor) nextQuery.set("cursor", nextCursor);

  return (
    <>
      <PageHeader
        title="Stock transfers"
        subtitle="Move stock between active stores, vans and engineer kits. Dispatched stock is in transit until received at the destination or cancelled back to source."
        meta={
          <>
            {canTransfer ? (
              <Link className="btn btn-primary" href="/inventory/transfers/new">
                New transfer
              </Link>
            ) : null}
            <Link className="inline-link" href="/inventory">
              Inventory
            </Link>
            <Link className="inline-link" href="/inventory/locations">
              Locations
            </Link>
          </>
        }
      />
      {params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
        </div>
      ) : null}
      {!canTransfer ? (
        <div className="callout callout-warn" role="status">
          <strong>Read-only transfers list</strong>
          <p>
            Only inventory users or system admins can dispatch, receive or
            cancel stock transfers.
          </p>
        </div>
      ) : null}

      <Panel
        title="Transfers"
        aside={
          <span className="panel-aside">
            {transfers.length} shown · newest first
          </span>
        }
      >
        <form className="search" method="get" action="/inventory/transfers">
          <label htmlFor="transfer-status-filter" className="field-hint">
            Status
          </label>
          <select id="transfer-status-filter" name="status" defaultValue={status}>
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button className="btn btn-primary" type="submit">
            Filter
          </button>
          {status ? (
            <Link className="btn" href="/inventory/transfers">
              Clear
            </Link>
          ) : null}
        </form>

        {loadError ? (
          <div className="banner banner-error" role="alert">
            {loadError}
          </div>
        ) : null}
        {transfers.length === 0 && !loadError ? (
          <EmptyState
            title={status ? "No transfers match this status" : "No stock transfers yet"}
            body={
              status
                ? "Try another status or clear the filter."
                : "Dispatch a transfer to move stock from a store to a van or engineer kit."
            }
          />
        ) : (
          <div className="ledger transfers-ledger">
            <div className="ledger-head" aria-hidden="true">
              <span>Transfer</span>
              <span>Status</span>
              <span>Route</span>
              <span>Lines</span>
              <span>In transit</span>
              <span>Dispatched</span>
              <span>Received / cancelled</span>
            </div>
            {transfers.map((transfer) => {
              const lineTotals = formatUnitQuantities(
                transfer.lines.map((line) => ({
                  quantity: line.quantity,
                  unit: line.unit,
                })),
              );
              const transitEntries = transfer.lines
                .map((line) => ({
                  quantity: line.in_transit_quantity,
                  unit: line.unit,
                }))
                .filter((entry) => entry.quantity > 0);
              const transitTotals =
                transitEntries.length > 0
                  ? formatUnitQuantities(transitEntries)
                  : "—";
              return (
                <div className="ledger-row" key={transfer.id}>
                  <span data-label="Transfer">
                    <Link
                      className="queue-title inline-link"
                      href={`/inventory/transfers/${transfer.id}`}
                    >
                      {transfer.code}
                    </Link>
                    <span className="queue-sub">View transfer</span>
                  </span>
                  <span data-label="Status">
                    <StatusPill status={transfer.status} />
                  </span>
                  <span data-label="Route">
                    {transfer.source_location_code ?? "—"} →{" "}
                    {transfer.destination_location_code ?? "—"}
                    <span className="queue-sub">
                      {transfer.source_location_kind ?? ""} →{" "}
                      {transfer.destination_location_kind ?? ""}
                    </span>
                  </span>
                  <span data-label="Lines">
                    {transfer.lines.length} line
                    {transfer.lines.length === 1 ? "" : "s"}
                    <span className="queue-sub">{lineTotals}</span>
                  </span>
                  <span data-label="In transit" className="mono">
                    {transitTotals}
                  </span>
                  <span data-label="Dispatched">
                    {formatDateTime(transfer.dispatched_at)}
                    <span className="queue-sub">
                      {transfer.dispatched_by_name ?? "—"}
                    </span>
                  </span>
                  <span data-label="Received / cancelled">
                    {transfer.received_at
                      ? `${formatDateTime(transfer.received_at)} · ${
                          transfer.received_by_name ?? "—"
                        }`
                      : transfer.cancelled_at
                        ? `${formatDateTime(transfer.cancelled_at)} · ${
                            transfer.cancelled_by_name ?? "—"
                          }`
                        : "—"}
                  </span>
                </div>
              );
            })}
          </div>
        )}
        {nextCursor ? (
          <div className="ledger-pager">
            <span className="muted">{transfers.length} transfers shown</span>
            <Link
              className="btn"
              href={`/inventory/transfers?${nextQuery.toString()}`}
            >
              Next page
            </Link>
          </div>
        ) : null}
      </Panel>
    </>
  );
}

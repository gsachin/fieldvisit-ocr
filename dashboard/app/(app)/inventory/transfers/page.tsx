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
import { formatUnitQuantities, transferQueryError } from "@/lib/transfers";
import {
  TRANSFER_STATUS_OPTIONS,
  buildTransferListHref,
  buildTransferListQuery,
  hasTransferListFilters,
  locationFilterOptions,
  materialFilterOptions,
  parseTransferListParams,
  transferListLoadError,
} from "@/lib/transfers-list";
import type {
  MaterialMaster,
  MaterialMasterList,
  StockLocation,
  StockLocationList,
  StockTransfer,
  StockTransferList,
} from "@/domain/types";

export const metadata = { title: "Stock transfers" };

export const dynamic = "force-dynamic";

export default async function TransfersPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string | string[];
    source_location_id?: string | string[];
    destination_location_id?: string | string[];
    material_id?: string | string[];
    cursor?: string | string[];
    error_code?: string;
    error?: string;
  }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const canTransfer = hasRole(session, TRANSFER_ROLES);
  const params = await searchParams;
  const queryError = transferQueryError(params.error_code);
  const { filters, issues } = parseTransferListParams({
    status: params.status,
    source_location_id: params.source_location_id,
    destination_location_id: params.destination_location_id,
    material_id: params.material_id,
    cursor: params.cursor,
  });
  const hasFilters = hasTransferListFilters(filters);
  const query = buildTransferListQuery(filters);

  let transfers: StockTransfer[] = [];
  let nextCursor: string | null = null;
  let loadError: string | null = null;
  let locations: StockLocation[] = [];
  let materials: MaterialMaster[] = [];
  let materialTotalCount: number | null = null;
  let optionsError: string | null = null;

  const listPromise = apiGet<StockTransferList>(
    `/v1/inventory/transfers?${query}`,
    session.phone,
  );
  const locationPromise = apiGet<StockLocationList>(
    "/v1/stock-locations?include_inactive=true",
    session.phone,
  ).catch(() => null);
  const materialPromise = apiGet<MaterialMasterList>(
    "/v1/materials?limit=200&include_inactive=true",
    session.phone,
  ).catch(() => null);

  try {
    const response = await listPromise;
    transfers = response.items;
    nextCursor = response.next_cursor;
  } catch (err) {
    loadError = transferListLoadError(err);
  }

  const [locationResponse, materialResponse] = await Promise.all([
    locationPromise,
    materialPromise,
  ]);
  if (locationResponse) {
    locations = locationResponse.items;
  }
  if (materialResponse) {
    materials = materialResponse.items;
    materialTotalCount = materialResponse.total_count ?? null;
  }
  if (!locationResponse || !materialResponse) {
    optionsError =
      "Some location or material filter options could not load. You can still filter by status or use the filters already in the URL.";
  }
  const locationOptions = locationFilterOptions(
    locations,
    filters.sourceLocationId,
  );
  const materialOptions = materialFilterOptions(materials, filters.materialId);
  const materialOptionsTruncated =
    materialTotalCount !== null && materialTotalCount > materials.length;
  const recoveryHref = buildTransferListHref({ ...filters, cursor: "" });
  const recoveryLabel = issues.some((issue) => issue.field === "cursor")
    ? "Start from the first page"
    : hasFilters
      ? "Show transfers with valid filters"
      : "Show all transfers";
  const nextHref = nextCursor
    ? buildTransferListHref({ ...filters, cursor: nextCursor })
    : null;
  const heading =
    filters.status === "cancelled"
      ? "Cancelled stock transfers"
      : filters.status === "dispatched"
        ? "Dispatched stock transfers"
        : filters.status === "received"
          ? "Received stock transfers"
          : "Stock transfers";
  const subtitle =
    filters.status === "cancelled"
      ? "Cancelled transfers returned stock and serials to the source location. Cancellation requires a reason and is only possible before receipt."
      : filters.status === "dispatched"
        ? "Dispatched stock is in transit until the destination receives it or it is cancelled back to source."
        : filters.status === "received"
          ? "Received transfers added stock at the destination. Post-receipt corrections use an adjustment or a transfer back."
          : canTransfer
            ? "Move stock between active stores, vans and engineer kits. Dispatched stock is in transit until received at the destination or cancelled back to source."
            : "View stock transfers between active stores, vans and engineer kits. Dispatched stock is in transit until received at the destination or cancelled back to source.";
  const lifecycleSteps = TRANSFER_STATUS_OPTIONS.map((option) => ({
    ...option,
    href: buildTransferListHref({
      ...filters,
      status: option.value,
      cursor: "",
    }),
    active: filters.status === option.value,
  }));

  return (
    <>
      <PageHeader
        title={heading}
        subtitle={subtitle}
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
      {queryError ? (
        <div className="banner banner-error" role="alert">
          {queryError}
        </div>
      ) : null}
      {issues.length > 0 ? (
        <div className="banner banner-error" role="alert">
          <strong>Check the transfer list filters.</strong>
          <ul>
            {issues.map((issue) => (
              <li key={issue.field}>{issue.message}</li>
            ))}
          </ul>
          <Link className="btn" href={recoveryHref}>
            {recoveryLabel}
          </Link>
        </div>
      ) : null}
      {optionsError ? (
        <div className="banner banner-warn" role="status">
          {optionsError}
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
      <nav className="transfer-lifecycle-nav" aria-label="Transfer lifecycle">
        <ol className="transfer-lifecycle">
          {lifecycleSteps.map((step) => (
            <li key={step.value}>
              <Link
                className={`chip ${step.active ? "chip-active" : ""}`}
                href={step.href}
                aria-current={step.active ? "step" : undefined}
              >
                {step.label}
              </Link>
            </li>
          ))}
        </ol>
      </nav>

      <Panel
        title="Transfers"
        aside={
          <span className="panel-aside" aria-live="polite">
            {transfers.length} shown
            {filters.status ? ` · ${filters.status}` : ""} ·{" "}
            {filters.status === "cancelled"
              ? "most recently cancelled first"
              : "newest first"}
          </span>
        }
      >
        <form
          className="ledger-filters transfers-filters"
          method="get"
          action="/inventory/transfers"
        >
          <div className="field">
            <label htmlFor="transfer-status-filter">Status</label>
            <select
              key={filters.status}
              id="transfer-status-filter"
              name="status"
              defaultValue={filters.status}
            >
              <option value="">All statuses</option>
              {TRANSFER_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="transfer-source-filter">Source location</label>
            <select
              id="transfer-source-filter"
              name="source_location_id"
              defaultValue={filters.sourceLocationId}
            >
              <option value="">All source locations</option>
              {locationOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="transfer-destination-filter">
              Destination location
            </label>
            <select
              id="transfer-destination-filter"
              name="destination_location_id"
              defaultValue={filters.destinationLocationId}
            >
              <option value="">All destination locations</option>
              {locationOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="transfer-material-filter">Material</label>
            <select
              id="transfer-material-filter"
              name="material_id"
              defaultValue={filters.materialId}
              aria-describedby={
                materialOptionsTruncated
                  ? "transfer-material-filter-hint"
                  : undefined
              }
            >
              <option value="">All materials</option>
              {materialOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="ledger-actions">
            <button className="btn btn-primary" type="submit">
              Filter
            </button>
            {hasFilters ? (
              <Link className="btn" href="/inventory/transfers">
                Clear all
              </Link>
            ) : null}
          </div>
        </form>
        {materialOptionsTruncated ? (
          <p className="field-hint" id="transfer-material-filter-hint">
            Material options show the first {materials.length} of{" "}
            {materialTotalCount}. A material filter already in the URL still
            applies.
          </p>
        ) : null}

        {loadError ? (
          <div className="banner banner-error" role="alert">
            {loadError}
          </div>
        ) : null}
        {transfers.length === 0 && !loadError ? (
          <EmptyState
            role="status"
            title={
              hasFilters
                ? "No transfers match these filters"
                : "No stock transfers yet"
            }
            body={
              hasFilters
                ? "Try changing or clearing the filters. The current filters may exclude every transfer."
                : canTransfer
                  ? "Dispatch a transfer to move stock from a store to a van or engineer kit."
                  : "No stock transfers have been recorded yet. Transfers appear here after an inventory user or system admin dispatches one."
            }
            action={
              <div className="decision-actions">
                {hasFilters ? (
                  <Link className="btn btn-primary" href="/inventory/transfers">
                    Clear filters
                  </Link>
                ) : null}
                {canTransfer ? (
                  <Link
                    className="btn"
                    href="/inventory/transfers/new"
                  >
                    New transfer
                  </Link>
                ) : null}
              </div>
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
                      <span className="queue-sub">View transfer</span>
                    </Link>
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
                    {transfer.status === "cancelled" &&
                    transfer.cancel_reason ? (
                      <span className="queue-sub">
                        Reason: {transfer.cancel_reason}
                      </span>
                    ) : null}
                  </span>
                </div>
              );
            })}
          </div>
        )}
        {nextHref ? (
          <div className="ledger-pager">
            <span className="muted">
              {transfers.length} transfers shown
              {hasFilters ? " with these filters" : ""}
            </span>
            <Link className="btn" href={nextHref}>
              Next page
            </Link>
          </div>
        ) : null}
      </Panel>
    </>
  );
}

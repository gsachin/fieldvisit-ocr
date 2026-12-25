import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { ProjectionHealthPanel } from "@/components/ProjectionHealthPanel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import {
  INVENTORY_ROLES,
  OPENING_STOCK_ROLES,
  SYSTEM_ADMIN_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import {
  formatDateTime,
  relativeAge,
  statusLabel,
  stockStatusLabel,
  utcTimestampTitle,
} from "@/lib/format";
import { parseCountSessionFilter } from "@/lib/cycle-counts";
import {
  LEDGER_TRANSACTION_TYPES,
  isLedgerCursor,
  parseLedgerFilters,
} from "@/lib/inventory-ledger";
import {
  STOCK_STATUS_OPTIONS,
  STOCK_VIEW_OPTIONS,
  effectiveStockStatus,
  isPendingAged,
  minimumSourceLabel,
  noApproverGuidance,
  parseStockFilters,
  pendingNoApproverNotice,
  pendingSummaryAgeLabel,
  stockReorderLabel,
} from "@/lib/inventory-stock";
import { movementQuantitySummary } from "@/lib/stock-movement";
import type {
  Availability,
  AvailabilityList,
  Centre,
  CentreList,
  InventoryBalance,
  InventoryBalanceList,
  MaterialTransaction,
  MaterialTransactionList,
  PendingSummary,
  StockLocation,
  StockLocationList,
  StockSummary,
} from "@/domain/types";

const DECIDED: Record<string, string> = {
  approve: "approved",
  reject: "rejected",
};

const PENDING_PAGE_LIMIT = "50";

function rejectionMessage(
  result: PromiseSettledResult<unknown>,
  fallback: string,
): string | null {
  if (result.status === "fulfilled") return null;
  return result.reason instanceof Error ? result.reason.message : fallback;
}

export const metadata = { title: "Inventory" };

export const dynamic = "force-dynamic";

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    decided?: string;
    override?: string;
    override_by?: string;
    error?: string;
    type?: string;
    location?: string;
    centre?: string;
    from?: string;
    to?: string;
    cursor?: string;
    pending_cursor?: string;
    count?: string;
    stock_location?: string;
    stock_view?: string;
    stock_status?: string;
    stock_part?: string;
    stock_cursor?: string;
  }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const canRecordOpening = hasRole(session, OPENING_STOCK_ROLES);
  const canManageProjection = hasRole(session, SYSTEM_ADMIN_ROLES);
  const canManageApprovers = hasRole(session, SYSTEM_ADMIN_ROLES);
  const approverGuidance = noApproverGuidance({
    canManageUsers: canManageApprovers,
    isSubmitter: false,
  });
  const params = await searchParams;
  const ledger = parseLedgerFilters({
    type: params.type,
    location: params.location,
    centre: params.centre,
    from: params.from,
    to: params.to,
    cursor: params.cursor,
  });
  const stockFilters = parseStockFilters({
    stock_location: params.stock_location,
    stock_view: params.stock_view,
    stock_status: params.stock_status,
    stock_part: params.stock_part,
    stock_cursor: params.stock_cursor,
  });
  const pendingCursor = isLedgerCursor(params.pending_cursor)
    ? params.pending_cursor
    : "";
  const countSessionFilter = parseCountSessionFilter(params.count);
  const showUnassigned =
    !stockFilters.filters.location &&
    !stockFilters.filters.view &&
    !stockFilters.filters.status &&
    !stockFilters.filters.part &&
    !stockFilters.filters.cursor;

  function inventoryHref(
    overrides: Record<string, string | undefined>,
  ): string {
    const current = params as Record<string, string | undefined>;
    const next = new URLSearchParams();
    const keys = [
      "type",
      "location",
      "centre",
      "from",
      "to",
      "cursor",
      "pending_cursor",
      "count",
      "stock_location",
      "stock_view",
      "stock_status",
      "stock_part",
      "stock_cursor",
    ];
    for (const key of keys) {
      const value = key in overrides ? overrides[key] : current[key];
      if (value) next.set(key, value);
    }
    const query = next.toString();
    return query ? `/inventory?${query}` : "/inventory";
  }

  const pendingQuery = new URLSearchParams({
    status: "proposed",
    limit: PENDING_PAGE_LIMIT,
  });
  if (pendingCursor) pendingQuery.set("cursor", pendingCursor);
  if (countSessionFilter) {
    pendingQuery.set("count_session_id", countSessionFilter);
  }

  const ledgerRequest: Promise<MaterialTransactionList> = ledger.error
    ? Promise.resolve({ items: [], next_cursor: null })
    : apiGet<MaterialTransactionList>(
        `/v1/inventory/transactions?${ledger.query}`,
        session.phone,
      );
  const unassignedRequest: Promise<InventoryBalanceList> = showUnassigned
    ? apiGet<InventoryBalanceList>(
        "/v1/inventory/balances?stock_location=Unassigned&include_zero=true",
        session.phone,
      )
    : Promise.resolve({ items: [] });
  const stockSummaryParams = new URLSearchParams();
  if (stockFilters.filters.location) {
    stockSummaryParams.set("location_id", stockFilters.filters.location);
  }
  if (stockFilters.filters.part) {
    stockSummaryParams.set("part", stockFilters.filters.part);
  }
  const stockSummaryQuery = stockSummaryParams.toString();

  const [
    pendingRes,
    summaryRes,
    stockRes,
    stockCountsRes,
    unassignedRes,
    ledgerRes,
  ] = await Promise.allSettled([
    apiGet<MaterialTransactionList>(
      `/v1/inventory/transactions?${pendingQuery.toString()}`,
      session.phone,
    ),
    apiGet<PendingSummary>("/v1/inventory/pending-summary", session.phone),
    apiGet<AvailabilityList>(
      `/v1/inventory/availability?${stockFilters.query}`,
      session.phone,
    ),
    apiGet<StockSummary>(
      `/v1/inventory/stock-summary${stockSummaryQuery ? `?${stockSummaryQuery}` : ""}`,
      session.phone,
    ),
    unassignedRequest,
    ledgerRequest,
  ]);

  const pendingError = rejectionMessage(
    pendingRes,
    "Pending material movements could not load.",
  );
  const summaryError = rejectionMessage(
    summaryRes,
    "The pending summary count could not load.",
  );
  const stockError = rejectionMessage(
    stockRes,
    "Stock on hand could not load.",
  );
  const stockCountsError = rejectionMessage(
    stockCountsRes,
    "The low-stock summary could not load.",
  );
  const unassignedError = rejectionMessage(
    unassignedRes,
    "No-default-location stock rows could not load.",
  );
  const ledgerRequestError = rejectionMessage(
    ledgerRes,
    "The inventory ledger could not load.",
  );

  const pendingPage: MaterialTransactionList =
    pendingRes.status === "fulfilled"
      ? pendingRes.value
      : { items: [], next_cursor: null };
  const pending = pendingPage.items;
  const pendingNext = pendingPage.next_cursor;
  const pendingCountCode =
    pending.find((item) => item.count_code)?.count_code ?? null;
  const summary: PendingSummary | null =
    summaryRes.status === "fulfilled" ? summaryRes.value : null;
  const pendingCount = summary ? summary.pending_count : pending.length;
  const oldestAge = summary
    ? pendingSummaryAgeLabel(summary.oldest_age_minutes)
    : "—";
  const overridePendingCount =
    summary?.override_pending_count ??
    pending.filter((item) => item.override_required).length;
  const noApproverPendingCount =
    summary?.no_approver_pending_count ??
    pending.filter((item) => item.no_approver_available).length;
  const noApproverNotice = pendingNoApproverNotice({
    no_approver_pending_count: noApproverPendingCount,
  });
  const stockPage: AvailabilityList =
    stockRes.status === "fulfilled"
      ? stockRes.value
      : { items: [], view: null, next_cursor: null };
  const stockItems: Availability[] = stockPage.items;
  const stockNext = stockPage.next_cursor;
  const stockSummary: StockSummary | null =
    stockCountsRes.status === "fulfilled" ? stockCountsRes.value : null;
  const unassignedItems: InventoryBalance[] =
    unassignedRes.status === "fulfilled" ? unassignedRes.value.items : [];
  const ledgerItems: MaterialTransaction[] =
    ledgerRes.status === "fulfilled"
      ? ledgerRes.value.items
      : [];
  const ledgerNext =
    ledgerRes.status === "fulfilled" ? ledgerRes.value.next_cursor : null;

  // Filter options are tracked independently so a lookup failure is shown as a
  // warning rather than silently rendering empty select lists (IU-003).
  const [locationsRes, centresRes] = await Promise.allSettled([
    apiGet<StockLocationList>(
      "/v1/stock-locations?include_inactive=true",
      session.phone,
    ),
    apiGet<CentreList>("/v1/centres?limit=200&status=active", session.phone),
  ]);
  const locations: StockLocation[] =
    locationsRes.status === "fulfilled" ? locationsRes.value.items : [];
  const centres: Centre[] =
    centresRes.status === "fulfilled" ? centresRes.value.items : [];
  const locationsError = rejectionMessage(
    locationsRes,
    "Stock location filter options could not load.",
  );
  const centresError = rejectionMessage(
    centresRes,
    "Centre filter options could not load.",
  );

  const hasStockRows = stockItems.length > 0 || unassignedItems.length > 0;
  const pendingLoaded = pendingRes.status === "fulfilled";
  const stockLoadFailed = Boolean(stockError || unassignedError);
  const ledgerUnavailable = Boolean(ledgerRequestError || ledger.error);
  const pendingHeaderLabel = summary
    ? `${summary.pending_count} pending${
        summary.pending_count > 0 && oldestAge !== "—"
          ? ` · oldest ${oldestAge}`
          : ""
      }`
    : pendingLoaded
      ? `${pending.length} pending shown`
      : "Pending unavailable";

  // IU-001 / S4: compact first-screen priority summary. Uses the existing
  // server pending count/oldest age and the existing "Below minimum" metric
  // (low_stock = out_of_stock + below_minimum, matching the stock-summary card
  // and the Needs replenishment filter). No-minimum-set priority is not added
  // pending PO approval; the detailed stock-summary cards remain below.
  const pendingSummaryValue: number | string = summary
    ? summary.pending_count
    : pendingLoaded && !pendingError
      ? pending.length
      : "—";
  let pendingSummaryHint: string;
  if (summary) {
    if (summary.pending_count > 0 && oldestAge !== "—") {
      pendingSummaryHint = `Oldest ${oldestAge}`;
    } else if (summary.pending_count > 0) {
      pendingSummaryHint = "Awaiting approval";
    } else {
      pendingSummaryHint = "Nothing waiting for approval";
    }
    if (pendingError) pendingSummaryHint += " · rows unavailable";
  } else if (pendingLoaded && !pendingError) {
    pendingSummaryHint = "Loaded rows only — server count unavailable";
  } else {
    pendingSummaryHint = "Pending unavailable";
  }
  const lowStockSummaryValue: number | string =
    stockSummary && !stockCountsError ? stockSummary.low_stock : "—";
  const lowStockSummaryHint =
    stockSummary && !stockCountsError
      ? "Out of stock or below threshold"
      : "Low-stock summary unavailable";

  return (
    <>
      <PageHeader
        title="Inventory"
        subtitle="Material movements waiting for approval, stock on hand and the current stock ledger."
        meta={
          <>
            {!stockLoadFailed ? (
              <Link className="btn btn-primary" href="/inventory/new">
                Record stock movement
              </Link>
            ) : null}
            <Link className="inline-link" href="/inventory/materials">
              Materials
            </Link>
            <Link className="inline-link" href="/inventory/receipts">
              Receipts
            </Link>
            <Link className="inline-link" href="/inventory/transfers">
              Transfers
            </Link>
            <Link className="inline-link" href="/inventory/cycle-counts">
              Cycle counts
            </Link>
            <Link className="inline-link" href="/inventory/locations">
              Locations
            </Link>
            <Link className="inline-link" href="/inventory/holds">
              Holds
            </Link>
            {canManageProjection ? (
              <a className="inline-link" href="#projection-health">
                Projection health
              </a>
            ) : null}
            <a className="inline-link" href="#pending-approvals">
              {pendingHeaderLabel}
            </a>
          </>
        }
      />

      {params.decided && DECIDED[params.decided] ? (
        <div className="banner banner-ok" role="status">
          {params.decided === "approve" && params.override === "1"
            ? `Approved with negative-stock override by ${
                params.override_by || "an approver"
              }.`
            : `Material movement ${DECIDED[params.decided]}.`}
        </div>
      ) : null}
      {params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
        </div>
      ) : null}
      {ledger.error ? (
        <div className="banner banner-error" role="alert">
          {ledger.error}
        </div>
      ) : null}
      {locationsError ? (
        <div className="banner banner-warn" role="status">
          {locationsError} Stock location filters show no options.{" "}
          <Link className="inline-link" href={inventoryHref({})}>
            Retry
          </Link>
        </div>
      ) : null}
      {centresError ? (
        <div className="banner banner-warn" role="status">
          {centresError} Centre filters show no options.{" "}
          <Link className="inline-link" href={inventoryHref({})}>
            Retry
          </Link>
        </div>
      ) : null}

      {noApproverNotice ? (
        <div className="banner banner-warn" role="status">
          <strong>Approver attention needed.</strong> {noApproverNotice}{" "}
          {approverGuidance.detail}
          {canManageApprovers &&
          approverGuidance.actionHref &&
          approverGuidance.actionLabel ? (
            <>
              {" "}
              <Link
                className="inline-link"
                href={approverGuidance.actionHref}
              >
                {approverGuidance.actionLabel}
              </Link>
            </>
          ) : null}
        </div>
      ) : null}

      <section
        className="inventory-priority-summary"
        aria-label="Inventory priority summary"
      >
        <Link
          className="priority-summary-card"
          href="#pending-approvals"
          aria-label={`Pending approvals: ${pendingSummaryValue}${
            pendingSummaryHint ? `, ${pendingSummaryHint}` : ""
          }`}
        >
          <span className="priority-summary-label">Pending approvals</span>
          <span className="priority-summary-value">{pendingSummaryValue}</span>
          <span className="field-hint">{pendingSummaryHint}</span>
        </Link>
        <Link
          className={`priority-summary-card ${
            stockFilters.filters.status === "low"
              ? "priority-summary-card-active"
              : ""
          }`}
          href={inventoryHref({
            stock_status: "low",
            stock_cursor: undefined,
          })}
          aria-current={
            stockFilters.filters.status === "low" ? "true" : undefined
          }
          aria-label={`Below minimum: ${lowStockSummaryValue} material-location pairs (out of stock or below minimum)`}
        >
          <span className="priority-summary-label">Below minimum</span>
          <span className="priority-summary-value">{lowStockSummaryValue}</span>
          <span className="field-hint">{lowStockSummaryHint}</span>
        </Link>
      </section>

      {canManageProjection ? (
        <ProjectionHealthPanel
          initial={{
            projection_status: stockPage.projection_status,
            projection_checked_at: stockPage.projection_checked_at,
          }}
        />
      ) : null}

      <Panel
        id="pending-approvals"
        title="Pending material movements"
        aside={
          <span className="panel-aside">
            {pendingError
              ? "Pending rows unavailable"
              : summary
                ? `${pendingCount} pending${
                    pendingCount > 0 && oldestAge !== "—"
                      ? ` · oldest ${oldestAge}`
                      : ""
                  }${
                    overridePendingCount > 0
                      ? ` · ${overridePendingCount} override needed`
                      : ""
                  }${
                    noApproverPendingCount > 0
                      ? ` · ${noApproverPendingCount} no approver`
                      : ""
                  }${countSessionFilter ? " · filtered to cycle count" : ""} · stock changes only after approval`
                : pendingLoaded
                  ? `${pending.length} pending shown${countSessionFilter ? " · filtered to cycle count" : ""} · stock changes only after approval`
                  : "Stock changes only after approval"}
          </span>
        }
      >
        {pendingError ? (
          <div className="banner banner-error" role="alert">
            {pendingError}{" "}
            <Link className="inline-link" href={inventoryHref({})}>
              Retry
            </Link>
          </div>
        ) : null}
        {summaryError ? (
          <div className="banner banner-error" role="alert">
            {summaryError}{" "}
            {pendingLoaded
              ? "Showing the loaded pending rows instead."
              : "Pending counts are unavailable."}{" "}
            <Link className="inline-link" href={inventoryHref({})}>
              Retry
            </Link>
          </div>
        ) : null}
        {countSessionFilter && !pendingError ? (
          <div className="banner banner-info" role="status">
            Showing proposed adjustments from cycle count{" "}
            <strong>{pendingCountCode ?? countSessionFilter}</strong>.{" "}
            <Link
              className="inline-link"
              href={inventoryHref({
                count: undefined,
                pending_cursor: undefined,
              })}
            >
              Clear cycle-count filter
            </Link>
          </div>
        ) : null}
        {pendingError ? null : pending.length === 0 ? (
          <EmptyState
            title={
              countSessionFilter
                ? pendingCursor
                  ? "No more pending movements for this cycle count"
                  : "No pending movements for this cycle count"
                : pendingCursor
                  ? "No more pending movements"
                  : "No material movements waiting"
            }
            body={
              countSessionFilter
                ? "Only proposed variance adjustments created by this cycle count are filtered in."
                : pendingCursor
                  ? "This is the end of the pending queue."
                  : "Materials proposed from a field visit or stock adjustment appear here for the inventory team."
            }
          />
        ) : (
          <>
            <div className="queue inventory-queue">
              <div className="queue-head" aria-hidden="true">
                <span>Material</span>
                <span>Ticket</span>
                <span>Movement</span>
                <span>Submitted by</span>
                <span>Age</span>
                <span>Status</span>
              </div>
              {pending.map((item) => (
                <Link
                  key={item.id}
                  href={`/inventory/${item.id}`}
                  className="queue-row"
                >
                  <span className="queue-centre">
                    <span className="queue-title">
                      {item.material_name ?? item.material_code ?? "Material"}
                    </span>
                    <span className="queue-sub">
                      {item.material_code ?? "—"}
                      {item.stock_location ? ` · ${item.stock_location}` : ""}
                      {item.count_code
                        ? ` · Cycle count ${item.count_code}`
                        : ""}
                    </span>
                  </span>
                  <span className="queue-person">
                    {item.ticket_code ?? "No ticket"}
                  </span>
                  <span className="queue-person">
                    {movementQuantitySummary(
                      item.transaction_type,
                      item.quantity,
                      item.unit,
                    )}
                  </span>
                  <span className="queue-person">
                    {item.submitted_by_name ?? "Unknown"}
                  </span>
                  <span
                    className={`queue-age ${
                      isPendingAged(item.created_at) ? "queue-age-old" : ""
                    }`}
                    title={
                      isPendingAged(item.created_at)
                        ? "Pending for more than 24 hours"
                        : undefined
                    }
                  >
                    {relativeAge(item.created_at)}
                  </span>
                  <span
                    className="queue-status"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "4px",
                      alignItems: "flex-start",
                    }}
                  >
                    <StatusPill status={item.status} />
                    {item.override_required ? (
                      <span className="queue-sub">
                        Override required to approve
                      </span>
                    ) : null}
                    {item.no_approver_available ? (
                      <span className="queue-sub">
                        No other approver available — assign another inventory
                        approver
                      </span>
                    ) : null}
                  </span>
                </Link>
              ))}
            </div>
            {pendingCursor || pendingNext ? (
              <div className="ledger-pager">
                <span className="muted">
                  {summary
                    ? `Newest first · ${summary.pending_count} pending in total`
                    : `Newest first · ${pending.length} shown on this page`}
                </span>
                <div className="decision-actions">
                  {pendingCursor ? (
                    <Link
                      className="btn"
                      href={inventoryHref({ pending_cursor: undefined })}
                    >
                      Newest pending
                    </Link>
                  ) : null}
                  {pendingNext ? (
                    <Link
                      className="btn"
                      href={inventoryHref({ pending_cursor: pendingNext })}
                    >
                      Older pending
                    </Link>
                  ) : null}
                </div>
              </div>
            ) : null}
          </>
        )}
      </Panel>

      <Panel
        id="stock-on-hand"
        title="Stock on hand"
        aside={
          <span className="panel-aside">
            {stockError
              ? "Stock availability unavailable"
              : stockLoadFailed
                ? "Stock data incomplete"
                : "Availability read model · includes zero-stock materials"}
          </span>
        }
      >
        <form className="ledger-filters" action="/inventory" method="get">
          {params.type ? <input type="hidden" name="type" value={params.type} /> : null}
          {params.location ? (
            <input type="hidden" name="location" value={params.location} />
          ) : null}
          {params.centre ? (
            <input type="hidden" name="centre" value={params.centre} />
          ) : null}
          {params.from ? <input type="hidden" name="from" value={params.from} /> : null}
          {params.to ? <input type="hidden" name="to" value={params.to} /> : null}
          <div className="field">
            <label htmlFor="stock-part-filter">Material search</label>
            <input
              id="stock-part-filter"
              name="stock_part"
              type="search"
              defaultValue={stockFilters.filters.part}
              placeholder="Code, name, barcode"
              maxLength={120}
            />
          </div>
          <div className="field">
            <label htmlFor="stock-location-filter">Location</label>
            <select
              id="stock-location-filter"
              name="stock_location"
              defaultValue={stockFilters.filters.location}
            >
              <option value="">All locations</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.code} · {location.name}
                  {location.active ? "" : " (inactive)"}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="stock-status-filter">Status</label>
            <select
              id="stock-status-filter"
              name="stock_status"
              defaultValue={stockFilters.filters.status}
            >
              {STOCK_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="stock-view-filter">Stock view</label>
            <select
              id="stock-view-filter"
              name="stock_view"
              defaultValue={stockFilters.filters.view}
            >
              {STOCK_VIEW_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="ledger-actions">
            <button className="btn btn-primary" type="submit">
              Apply stock filters
            </button>
            {stockFilters.active || stockFilters.filters.cursor ? (
              <Link
                className="btn"
                href={inventoryHref({
                  stock_location: undefined,
                  stock_view: undefined,
                  stock_status: undefined,
                  stock_part: undefined,
                  stock_cursor: undefined,
                })}
              >
                Clear
              </Link>
            ) : null}
          </div>
        </form>

        {stockError ? (
          <div className="banner banner-error" role="alert">
            {stockError} Stock rows and stock-entry actions are hidden until
            this recovers.{" "}
            <Link className="inline-link" href={inventoryHref({})}>
              Retry
            </Link>
          </div>
        ) : null}
        {stockCountsError ? (
          <div className="banner banner-error" role="alert">
            {stockCountsError}{" "}
            {stockRes.status === "fulfilled"
              ? "The stock table still renders below."
              : "Stock summary cards are hidden."}{" "}
            <Link className="inline-link" href={inventoryHref({})}>
              Retry
            </Link>
          </div>
        ) : null}
        {stockSummary ? (
          <div className="stock-summary" aria-label="Stock threshold summary">
            <Link
              className={`stock-summary-card ${
                stockFilters.filters.status === "low"
                  ? "stock-summary-card-active"
                  : ""
              }`}
              href={inventoryHref({
                stock_status: "low",
                stock_cursor: undefined,
              })}
              aria-label={`Below minimum: ${stockSummary.low_stock} material-location pairs (out of stock or below minimum)`}
            >
              <span className="stock-summary-label">Below minimum</span>
              <span className="stock-summary-value">
                {stockSummary.low_stock}
              </span>
              <span className="field-hint">
                Out of stock or below threshold · show rows
              </span>
            </Link>
            <Link
              className={`stock-summary-card ${
                stockFilters.filters.status === "out_of_stock"
                  ? "stock-summary-card-active"
                  : ""
              }`}
              href={inventoryHref({
                stock_status: "out_of_stock",
                stock_cursor: undefined,
              })}
            >
              <span className="stock-summary-label">Out of stock</span>
              <span className="stock-summary-value">
                {stockSummary.out_of_stock}
              </span>
              <span className="field-hint">Available at or below zero</span>
            </Link>
            <Link
              className={`stock-summary-card ${
                stockFilters.filters.status === "below_minimum"
                  ? "stock-summary-card-active"
                  : ""
              }`}
              href={inventoryHref({
                stock_status: "below_minimum",
                stock_cursor: undefined,
              })}
            >
              <span className="stock-summary-label">Below threshold only</span>
              <span className="stock-summary-value">
                {stockSummary.below_minimum}
              </span>
              <span className="field-hint">Between zero and threshold</span>
            </Link>
            <Link
              className={`stock-summary-card ${
                stockFilters.filters.status === "in_stock"
                  ? "stock-summary-card-active"
                  : ""
              }`}
              href={inventoryHref({
                stock_status: "in_stock",
                stock_cursor: undefined,
              })}
            >
              <span className="stock-summary-label">In stock</span>
              <span className="stock-summary-value">
                {stockSummary.in_stock}
              </span>
              <span className="field-hint">At or above threshold</span>
            </Link>
            <Link
              className={`stock-summary-card ${
                stockFilters.filters.status === "no_minimum_set"
                  ? "stock-summary-card-active"
                  : ""
              }`}
              href={inventoryHref({
                stock_status: "no_minimum_set",
                stock_cursor: undefined,
              })}
            >
              <span className="stock-summary-label">No minimum set</span>
              <span className="stock-summary-value">
                {stockSummary.no_minimum_set}
              </span>
              <span className="field-hint">
                No threshold configured — not a stockout indicator
              </span>
            </Link>
            <div className="stock-summary-card">
              <span className="stock-summary-label">Reorder total</span>
              <span className="stock-summary-value">
                {stockSummary.reorder_total}
              </span>
              <span className="field-hint">Sum of per-location shortfall</span>
            </div>
          </div>
        ) : null}
        {!stockError ? (
          <div
            className="stock-metric-help"
            id="stock-metric-help"
            role="note"
            aria-labelledby="stock-metric-help-title"
          >
            <h3 className="stock-metric-help-title" id="stock-metric-help-title">
              How to read stock metrics
            </h3>
            <dl className="stock-metric-definitions">
              <div>
                <dt>On hand</dt>
                <dd>
                  Quantity recorded at this location; active holds do not
                  reduce it.
                </dd>
              </div>
              <div>
                <dt>Available</dt>
                <dd>
                  On hand minus pending outgoing movements (Proposed) and
                  active holds (Held), never below zero. Pending incoming is
                  not counted until it is approved.
                </dd>
              </div>
              <div>
                <dt>Proposed</dt>
                <dd>
                  Pending outgoing quantity awaiting approval — already
                  deducted from Available. Incoming pending is shown beside
                  Available / Min and does not increase Available.
                </dd>
              </div>
              <div>
                <dt>Held</dt>
                <dd>
                  Quantity reserved by active holds — reduces Available but not
                  On hand.
                </dd>
              </div>
              <div>
                <dt>Reorder / Reorder total</dt>
                <dd>
                  Per-location shortfall to the effective minimum: minimum
                  minus Available, never below zero. Reorder total sums those
                  shortfalls across rows; rows with no minimum set contribute
                  zero.
                </dd>
              </div>
              <div>
                <dt>Below minimum count</dt>
                <dd>
                  Low-stock total that includes both Out of stock and Below
                  threshold only rows, so it overlaps the Out of stock count.
                </dd>
              </div>
              <div>
                <dt>Out of stock</dt>
                <dd>
                  Available at or below zero when an effective minimum is
                  configured.
                </dd>
              </div>
              <div>
                <dt>Below threshold only</dt>
                <dd>
                  Available is above zero but strictly below the effective
                  minimum.
                </dd>
              </div>
              <div>
                <dt>In stock</dt>
                <dd>
                  Available is at or above the effective minimum.
                </dd>
              </div>
              <div>
                <dt>No minimum set</dt>
                <dd>
                  No effective threshold is configured here (no location
                  override and no material fallback). The row is excluded from
                  low-stock counts, and this status is not a stockout
                  indicator — check On hand and Available for actual stock.
                </dd>
              </div>
            </dl>
          </div>
        ) : null}
        {unassignedError ? (
          <div className="banner banner-error" role="alert">
            {unassignedError}{" "}
            <Link className="inline-link" href={inventoryHref({})}>
              Retry
            </Link>
          </div>
        ) : null}

        {!stockLoadFailed && !hasStockRows ? (
          <div className="empty">
            <strong>No stock recorded yet.</strong>
            <span>
              New active materials appear here at zero stock before the first
              movement. Record opening stock or propose an adjustment to make
              stock available.
            </span>
            <div className="decision-actions">
              <Link className="btn btn-primary" href="/inventory/new">
                Record stock movement
              </Link>
              <Link className="btn" href="/inventory/materials/new">
                Add material
              </Link>
            </div>
          </div>
        ) : null}
        {!stockError && hasStockRows ? (
          <>
            <div className="ledger stock-ledger">
              <div className="ledger-head" aria-hidden="true">
                <span>Material</span>
                <span>Location</span>
                <span>On hand</span>
                <span>Available / Min</span>
                <span>Proposed</span>
                <span>Held</span>
                <span>Reorder</span>
                <span>Status</span>
                <span>Last movement</span>
              </div>
              {stockItems.map((item) => {
                const zeroRow =
                  item.on_hand === 0 &&
                  item.proposed === 0 &&
                  !item.last_activity_at;
                const actionKind =
                  zeroRow && canRecordOpening
                    ? "opening"
                    : "adjustment_increase";
                const actionHref = `/inventory/new?material_id=${item.material_id}${
                  item.location_id ? `&location_id=${item.location_id}` : ""
                }&kind=${actionKind}`;
                const effectiveMinimum =
                  item.minimum_level ?? item.effective_minimum;
                const effectiveStatus = effectiveStockStatus(item);
                const needsReplenishment =
                  item.stock_status === "out_of_stock" ||
                  item.stock_status === "below_minimum" ||
                  item.negative_exception === true;
                return (
                  <div
                    className="ledger-row"
                    key={`${item.material_id}-${item.location_id ?? item.location_code}`}
                  >
                    <span>
                      <Link
                        className="queue-title inline-link"
                        href={`/inventory/materials/${item.material_id}`}
                      >
                        {item.material_name}
                      </Link>
                      <span className="queue-sub">
                        {item.material_code}
                        {effectiveMinimum !== null &&
                        effectiveMinimum !== undefined
                          ? ` · Min ${effectiveMinimum}`
                          : ""}
                      </span>
                    </span>
                    <span>
                      {item.location_code}
                      {(item.incoming_in_transit ?? 0) > 0 ||
                      (item.outgoing_in_transit ?? 0) > 0 ? (
                        <span className="queue-sub">
                          In transit in {item.incoming_in_transit ?? 0} / out{" "}
                          {item.outgoing_in_transit ?? 0}
                        </span>
                      ) : null}
                    </span>
                    <span className="mono">
                      {item.on_hand} {item.unit}
                    </span>
                    <span className="mono">
                      {item.available} /{" "}
                      {effectiveMinimum !== null &&
                      effectiveMinimum !== undefined
                        ? effectiveMinimum
                        : "—"}{" "}
                      {item.unit}
                      <span className="queue-sub">
                        {minimumSourceLabel(item.minimum_source)} · Incoming
                        pending {item.incoming_pending ?? 0}
                      </span>
                    </span>
                    <span className="mono">{item.proposed}</span>
                    <span className="mono">{item.held}</span>
                    <span className="mono">
                      {stockReorderLabel(item.reorder_quantity)}
                    </span>
                    <span>
                      <StatusPill
                        status={effectiveStatus}
                        label={stockStatusLabel(effectiveStatus)}
                      />
                      {zeroRow ? (
                        <Link className="queue-sub inline-link" href={actionHref}>
                          {canRecordOpening
                            ? "Record opening stock"
                            : "Adjust stock"}
                        </Link>
                      ) : needsReplenishment ? (
                        <Link className="queue-sub inline-link" href={actionHref}>
                          Record stock
                        </Link>
                      ) : null}
                    </span>
                    <span>{formatDateTime(item.last_activity_at)}</span>
                  </div>
                );
              })}
              {unassignedItems.map((item) => {
                const pendingOut =
                  item.proposed < 0 ? Math.abs(item.proposed) : 0;
                const available = Math.max(0, item.on_hand - pendingOut);
                const zeroRow =
                  item.on_hand === 0 &&
                  item.proposed === 0 &&
                  !item.last_activity_at;
                return (
                  <div
                    className="ledger-row"
                    key={`unassigned-${item.material_id}-${item.stock_location}`}
                  >
                    <span>
                      <Link
                        className="queue-title inline-link"
                        href={`/inventory/materials/${item.material_id}`}
                      >
                        {item.material_name}
                      </Link>
                      <span className="queue-sub">{item.material_code}</span>
                    </span>
                    <span>
                      No default location{" "}
                      <Link
                        className="queue-sub inline-link"
                        href={`/inventory/materials/${item.material_id}/edit`}
                      >
                        Set default location
                      </Link>
                    </span>
                    <span className="mono">
                      {item.on_hand} {item.unit}
                    </span>
                    <span className="mono">{pendingOut}</span>
                    <span className="mono">0</span>
                    <span className="mono">{available}</span>
                    <span>
                      <StatusPill
                        status={
                          item.negative_exception
                            ? "negative_exception"
                            : "no_minimum_set"
                        }
                        label={
                          item.negative_exception
                            ? stockStatusLabel("negative_exception")
                            : zeroRow
                              ? "No stock recorded"
                              : "No default location"
                        }
                      />
                    </span>
                    <span>{formatDateTime(item.last_activity_at)}</span>
                  </div>
                );
              })}
            </div>
            {stockFilters.filters.cursor || stockNext ? (
              <div className="ledger-pager">
                <span className="muted">
                  {stockItems.length} stock row
                  {stockItems.length === 1 ? "" : "s"} shown
                  {stockFilters.active ? " · filtered" : ""}
                </span>
                <div className="decision-actions">
                  {stockFilters.filters.cursor ? (
                    <Link
                      className="btn"
                      href={inventoryHref({ stock_cursor: undefined })}
                    >
                      First page
                    </Link>
                  ) : null}
                  {stockNext ? (
                    <Link
                      className="btn"
                      href={inventoryHref({ stock_cursor: stockNext })}
                    >
                      More stock rows
                    </Link>
                  ) : null}
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </Panel>

      <Panel
        title="Movement ledger"
        aside={
          <span className="panel-aside">
            {ledgerUnavailable
              ? "Ledger unavailable"
              : `${ledgerItems.length} shown · ${
                  ledger.active ? "filtered" : "newest first"
                }`}
          </span>
        }
      >
        <form className="ledger-filters" action="/inventory" method="get">
          {params.stock_location ? (
            <input
              type="hidden"
              name="stock_location"
              value={params.stock_location}
            />
          ) : null}
          {params.stock_view ? (
            <input type="hidden" name="stock_view" value={params.stock_view} />
          ) : null}
          {params.stock_status ? (
            <input
              type="hidden"
              name="stock_status"
              value={params.stock_status}
            />
          ) : null}
          {params.stock_part ? (
            <input
              type="hidden"
              name="stock_part"
              value={params.stock_part}
            />
          ) : null}
          <div className="field">
            <label htmlFor="ledger-type">Movement</label>
            <select id="ledger-type" name="type" defaultValue={ledger.filters.type}>
              <option value="">All movements</option>
              {LEDGER_TRANSACTION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type === "opening"
                    ? "Opening stock"
                    : type === "received"
                      ? "Supplier receipt"
                      : type === "returned"
                        ? "Field return"
                        : type === "transfer_out"
                          ? "Transfer out"
                          : type === "transfer_in"
                            ? "Transfer in"
                            : statusLabel(type)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ledger-location">Location</label>
            <select
              id="ledger-location"
              name="location"
              defaultValue={ledger.filters.location}
            >
              <option value="">All locations</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.code} · {location.name}
                  {location.active ? "" : " (inactive)"}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ledger-centre">Centre</label>
            <select
              id="ledger-centre"
              name="centre"
              defaultValue={ledger.filters.centre}
            >
              <option value="">All centres</option>
              {centres.map((centre) => (
                <option key={centre.id} value={centre.id}>
                  {centre.centre_name}
                  {centre.centre_code ? ` (${centre.centre_code})` : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ledger-from">From (UTC)</label>
            <input
              id="ledger-from"
              name="from"
              type="date"
              defaultValue={ledger.filters.from}
              aria-describedby="ledger-date-hint"
            />
          </div>
          <div className="field">
            <label htmlFor="ledger-to">To (UTC)</label>
            <input
              id="ledger-to"
              name="to"
              type="date"
              defaultValue={ledger.filters.to}
              aria-describedby="ledger-date-hint"
            />
          </div>
          <div className="ledger-actions">
            <button className="btn btn-primary" type="submit">
              Apply filters
            </button>
            {ledger.active ? (
              <Link
                className="btn"
                href={inventoryHref({
                  type: undefined,
                  location: undefined,
                  centre: undefined,
                  from: undefined,
                  to: undefined,
                  cursor: undefined,
                })}
              >
                Clear
              </Link>
            ) : null}
          </div>
        </form>
        <p className="field-hint" id="ledger-date-hint">
          Date bounds are inclusive in UTC. Ledger timestamps display in IST;
          hover or focus a timestamp to reveal the exact UTC instant.
        </p>

        {ledgerRequestError ? (
          <div className="banner banner-error" role="alert">
            {ledgerRequestError}{" "}
            <Link className="inline-link" href={inventoryHref({})}>
              Retry
            </Link>
          </div>
        ) : null}
        {!ledgerUnavailable ? (
          ledgerItems.length === 0 ? (
          <EmptyState
            title={
              ledger.active
                ? "No movements match these filters"
                : "No ledger movements yet"
            }
            body={
              ledger.active
                ? "Widen the date range or clear a filter to see more of the ledger."
                : "Approved and proposed material movements appear here."
            }
          />
        ) : (
          <>
            <div className="table movement-table">
              <div className="table-head" aria-hidden="true">
                <span>When (IST)</span>
                <span>Material</span>
                <span>Movement</span>
                <span>Ticket</span>
                <span>Status</span>
                <span>Submitted by</span>
              </div>
              {ledgerItems.map((item) => (
                <Link
                  key={item.id}
                  href={`/inventory/${item.id}`}
                  className="table-row"
                >
                  <span>
                    <time dateTime={item.created_at} title={utcTimestampTitle(item.created_at)}>
                      {formatDateTime(item.created_at)}
                    </time>
                  </span>
                  <span>
                    <span className="table-title">
                      {item.material_name ?? item.material_code ?? "Material"}
                    </span>
                    <span className="queue-sub">
                      {item.material_code ?? "—"}
                      {item.stock_location ? ` · ${item.stock_location}` : ""}
                    </span>
                  </span>
                  <span>
                    {movementQuantitySummary(
                      item.transaction_type,
                      item.quantity,
                      item.unit,
                    )}
                    {item.condition ? (
                      <span className="queue-sub">
                        {statusLabel(item.condition)} condition
                      </span>
                    ) : null}
                  </span>
                  <span>{item.ticket_code ?? "No ticket"}</span>
                  <span>
                    <StatusPill status={item.status} />
                  </span>
                  <span>{item.submitted_by_name ?? "Unknown"}</span>
                </Link>
              ))}
            </div>
            {ledgerNext ? (
              <div className="ledger-pager">
                <span className="muted">Newest first</span>
                <Link
                  className="btn"
                  href={inventoryHref({
                    type: ledger.filters.type || undefined,
                    location: ledger.filters.location || undefined,
                    centre: ledger.filters.centre || undefined,
                    from: ledger.filters.from || undefined,
                    to: ledger.filters.to || undefined,
                    cursor: ledgerNext,
                  })}
                >
                  Older movements
                </Link>
              </div>
            ) : null}
          </>
          )
        ) : null}
      </Panel>
    </>
  );
}

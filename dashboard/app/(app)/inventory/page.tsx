import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import { formatDateTime, relativeAge, statusLabel } from "@/lib/format";
import {
  LEDGER_TRANSACTION_TYPES,
  buildLedgerHref,
  parseLedgerFilters,
} from "@/lib/inventory-ledger";
import type {
  Centre,
  CentreList,
  InventoryBalance,
  InventoryBalanceList,
  MaterialTransaction,
  MaterialTransactionList,
  StockLocation,
  StockLocationList,
} from "@/domain/types";

const DECIDED: Record<string, string> = {
  approve: "approved",
  reject: "rejected",
};

export const dynamic = "force-dynamic";

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{
    decided?: string;
    error?: string;
    type?: string;
    location?: string;
    centre?: string;
    from?: string;
    to?: string;
    cursor?: string;
  }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const params = await searchParams;
  const ledger = parseLedgerFilters({
    type: params.type,
    location: params.location,
    centre: params.centre,
    from: params.from,
    to: params.to,
    cursor: params.cursor,
  });

  let pending: MaterialTransaction[] = [];
  let balances: InventoryBalance[] = [];
  let ledgerItems: MaterialTransaction[] = [];
  let ledgerNext: string | null = null;
  let locations: StockLocation[] = [];
  let centres: Centre[] = [];
  let error: string | null = null;
  try {
    const ledgerRequest: Promise<MaterialTransactionList> = ledger.error
      ? Promise.resolve({ items: [], next_cursor: null })
      : apiGet<MaterialTransactionList>(
          `/v1/inventory/transactions?${ledger.query}`,
          session.phone,
        );
    const [transactions, stock, ledgerPage] = await Promise.all([
      apiGet<MaterialTransactionList>(
        "/v1/inventory/transactions?status=proposed&limit=100",
        session.phone,
      ),
      apiGet<InventoryBalanceList>("/v1/inventory/balances", session.phone),
      ledgerRequest,
    ]);
    pending = transactions.items;
    balances = stock.items;
    ledgerItems = ledgerPage.items;
    ledgerNext = ledgerPage.next_cursor;
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The inventory ledger could not load.";
  }

  // Filter options are best-effort: the ledger still renders without them.
  try {
    const [locationResponse, centreResponse] = await Promise.all([
      apiGet<StockLocationList>(
        "/v1/stock-locations?include_inactive=true",
        session.phone,
      ),
      apiGet<CentreList>("/v1/centres?limit=200&status=active", session.phone),
    ]);
    locations = locationResponse.items;
    centres = centreResponse.items;
  } catch {
    locations = [];
    centres = [];
  }

  return (
    <>
      <PageHeader
        title="Inventory"
        subtitle="Material movements waiting for approval and the current stock ledger."
        meta={
          <>
            <Link className="inline-link" href="/inventory/locations">
              Locations
            </Link>
            <Link className="inline-link" href="/inventory/holds">
              Holds
            </Link>
            <span>{pending.length}</span>
            <span className="meta-label">pending</span>
          </>
        }
      />

      {params.decided && DECIDED[params.decided] ? (
        <div className="banner banner-ok" role="status">
          Material movement {DECIDED[params.decided]}.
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
          <Link className="inline-link" href="/inventory">
            Retry
          </Link>
        </div>
      ) : null}
      {ledger.error ? (
        <div className="banner banner-error" role="alert">
          {ledger.error}
        </div>
      ) : null}

      <Panel
        title="Pending material movements"
        aside={<span className="panel-aside">Stock changes only after approval</span>}
      >
        {pending.length === 0 ? (
          <EmptyState
            title="No material movements waiting"
            body="Materials proposed from a field visit appear here for the inventory team."
          />
        ) : (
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
                  </span>
                </span>
                <span className="queue-person">
                  {item.ticket_code ?? "No ticket"}
                </span>
                <span className="queue-person">
                  {statusLabel(item.transaction_type)} {item.quantity} {item.unit}
                </span>
                <span className="queue-person">
                  {item.submitted_by_name ?? "Unknown"}
                </span>
                <span className="queue-age">
                  {relativeAge(item.created_at)}
                </span>
                <span className="queue-status">
                  <StatusPill status={item.status} />
                </span>
              </Link>
            ))}
          </div>
        )}
      </Panel>

      <Panel
        title="Movement ledger"
        aside={
          <span className="panel-aside">
            {ledgerItems.length} shown ·{" "}
            {ledger.active ? "filtered" : "newest first"}
          </span>
        }
      >
        <form className="ledger-filters" action="/inventory" method="get">
          <div className="field">
            <label htmlFor="ledger-type">Movement</label>
            <select id="ledger-type" name="type" defaultValue={ledger.filters.type}>
              <option value="">All movements</option>
              {LEDGER_TRANSACTION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {statusLabel(type)}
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
            />
          </div>
          <div className="field">
            <label htmlFor="ledger-to">To (UTC)</label>
            <input
              id="ledger-to"
              name="to"
              type="date"
              defaultValue={ledger.filters.to}
            />
          </div>
          <div className="ledger-actions">
            <button className="btn btn-primary" type="submit">
              Apply filters
            </button>
            {ledger.active ? (
              <Link className="btn" href="/inventory">
                Clear
              </Link>
            ) : null}
          </div>
        </form>

        {ledgerItems.length === 0 ? (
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
                <span>When</span>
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
                  <span>{formatDateTime(item.created_at)}</span>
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
                    {statusLabel(item.transaction_type)} {item.quantity}{" "}
                    {item.unit}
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
                  href={buildLedgerHref(ledger.filters, ledgerNext)}
                >
                  Older movements
                </Link>
              </div>
            ) : null}
          </>
        )}
      </Panel>

      <Panel
        title="Stock on hand"
        aside={
          <span className="panel-aside">
            Approved ledger totals · includes zero-stock materials
          </span>
        }
      >
        {balances.length === 0 ? (
          <div className="empty">
            <strong>No materials yet.</strong>
            <span>
              No stock recorded yet. Add a material, then record opening stock
              to make stock available.
            </span>
            <Link className="btn btn-primary" href="/inventory/materials/new">
              Add material
            </Link>
          </div>
        ) : (
          <div className="ledger">
            <div className="ledger-head" aria-hidden="true">
              <span>Material</span>
              <span>Location</span>
              <span>On hand</span>
              <span>Proposed</span>
              <span>Last movement</span>
            </div>
            {balances.map((item) => {
              const isZero =
                item.on_hand === 0 &&
                item.proposed === 0 &&
                !item.last_activity_at;
              const unassigned = item.stock_location === "Unassigned";
              return (
                <div
                  className="ledger-row"
                  key={`${item.material_id}-${item.stock_location}`}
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
                    {unassigned && isZero
                      ? "No default location"
                      : item.stock_location}
                    {unassigned && isZero ? (
                      <Link
                        className="queue-sub inline-link"
                        href={`/inventory/materials/${item.material_id}/edit`}
                      >
                        Set default location
                      </Link>
                    ) : null}
                  </span>
                  <span className="mono">
                    {item.on_hand} {item.unit}
                    {isZero ? (
                      <span className="queue-sub">No stock recorded</span>
                    ) : null}
                  </span>
                  <span className="mono">
                    {item.proposed > 0 ? "+" : ""}
                    {item.proposed}
                  </span>
                  <span>{formatDateTime(item.last_activity_at)}</span>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </>
  );
}

import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import { formatDateTime } from "@/lib/format";
import type {
  InventoryHold,
  InventoryHoldList,
  MaterialSummary,
  MaterialSummaryList,
  StockLocation,
  StockLocationList,
} from "@/domain/types";

import { createHoldAction, releaseHoldAction } from "./actions";

export const metadata = { title: "Stock holds" };

export const dynamic = "force-dynamic";

export default async function InventoryHoldsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    created?: string;
    released?: string;
    error?: string;
  }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const params = await searchParams;
  const query = (params.q ?? "").trim();

  let holds: InventoryHold[] = [];
  let locations: StockLocation[] = [];
  let error: string | null = null;
  try {
    const [holdResponse, locationResponse] = await Promise.all([
      apiGet<InventoryHoldList>("/v1/inventory/holds", session.phone),
      apiGet<StockLocationList>(
        "/v1/stock-locations?include_inactive=true",
        session.phone,
      ),
    ]);
    holds = holdResponse.items;
    locations = locationResponse.items;
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The holds could not load.";
  }

  // The hold payload carries ids and codes only. Keep a best-effort name map
  // so the list can show the material name without a per-row lookup.
  let catalog: MaterialSummary[] = [];
  let searchResults: MaterialSummary[] = [];
  let catalogError: string | null = null;
  try {
    const all = await apiGet<MaterialSummaryList>(
      "/v1/materials?limit=200&include_inactive=true",
      session.phone,
    );
    catalog = all.items;
    if (query) {
      const matches = await apiGet<MaterialSummaryList>(
        `/v1/materials?q=${encodeURIComponent(query)}&limit=50`,
        session.phone,
      );
      searchResults = matches.items;
    } else {
      searchResults = all.items;
    }
  } catch (err) {
    catalogError =
      err instanceof Error ? err.message : "The material master could not load.";
  }

  const materialNames = new Map(
    catalog.map((material) => [material.id, material.name]),
  );
  const materialOptions = searchResults
    .filter((material) => material.active)
    .slice(0, 50);
  const activeLocations = locations.filter((location) => location.active);
  const activeCount = holds.filter((hold) => hold.status === "active").length;

  return (
    <>
      <PageHeader
        title="Stock holds"
        subtitle="Reserve stock for a job without consuming it. Holds reduce available stock, never on-hand."
        meta={
          <>
            <Link className="inline-link" href="/inventory">
              Inventory
            </Link>
            <Link className="inline-link" href="/inventory/locations">
              Locations
            </Link>
            <span>{activeCount}</span>
            <span className="meta-label">active holds</span>
          </>
        }
      />

      {params.created ? (
        <div className="banner banner-ok" role="status">
          Hold created. Available stock is reduced until it is released or expires.
        </div>
      ) : null}
      {params.released ? (
        <div className="banner banner-ok" role="status">
          Hold released. The reserved quantity is available again.
        </div>
      ) : null}
      {params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
        </div>
      ) : null}
      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}

      <Panel
        title="Create a hold"
        aside={<span className="panel-aside">On-hand does not change</span>}
      >
        <form className="search" method="get" action="/inventory/holds">
          <input
            name="q"
            defaultValue={query}
            placeholder="Find a material by code or name"
            aria-label="Find a material"
          />
          <button className="btn" type="submit">
            Search
          </button>
          {query ? (
            <Link className="btn" href="/inventory/holds">
              Clear
            </Link>
          ) : null}
        </form>
        {catalogError ? (
          <p className="muted">{catalogError}</p>
        ) : null}
        <form action={createHoldAction}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: "12px",
              marginBottom: "12px",
            }}
          >
            <div className="field">
              <label htmlFor="hold-material">Material</label>
              <select
                id="hold-material"
                name="materialId"
                required
                defaultValue=""
              >
                <option value="" disabled>
                  {materialOptions.length === 0
                    ? "No active materials match"
                    : "Choose a material"}
                </option>
                {materialOptions.map((material) => (
                  <option key={material.id} value={material.id}>
                    {material.code} · {material.name}
                  </option>
                ))}
              </select>
              {query ? (
                <span className="field-hint">
                  Showing active materials matching “{query}”.
                </span>
              ) : null}
            </div>
            <div className="field">
              <label htmlFor="hold-location">Location</label>
              <select
                id="hold-location"
                name="locationId"
                required
                defaultValue=""
              >
                <option value="" disabled>
                  {activeLocations.length === 0
                    ? "No active locations"
                    : "Choose a location"}
                </option>
                {activeLocations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.code} · {location.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="hold-quantity">Quantity</label>
              <input
                id="hold-quantity"
                name="quantity"
                type="number"
                min="0.001"
                step="0.001"
                max="1000000"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="hold-expiry">Expires at (optional)</label>
              <input id="hold-expiry" name="expiresAt" type="datetime-local" />
              <span className="field-hint">
                Left blank, the hold expires after 30 days.
              </span>
            </div>
            <div className="field">
              <label htmlFor="hold-source-type">Source type</label>
              <input
                id="hold-source-type"
                name="sourceType"
                maxLength={30}
                defaultValue="manual"
              />
            </div>
            <div className="field">
              <label htmlFor="hold-source-note">Source note (optional)</label>
              <input
                id="hold-source-note"
                name="sourceNote"
                maxLength={80}
                placeholder="e.g. Quotation Q-1042"
              />
            </div>
          </div>
          <button className="btn btn-primary" type="submit">
            Create hold
          </button>
        </form>
      </Panel>

      <Panel
        title="Holds"
        aside={<span className="panel-aside">Active, released and expired</span>}
      >
        {holds.length === 0 ? (
          <EmptyState
            title="No stock holds yet"
            body="Create a hold to reserve stock for a job without consuming it."
          />
        ) : (
          <div className="table holds-table">
            <div className="table-head" aria-hidden="true">
              <span>Material</span>
              <span>Location</span>
              <span>Quantity</span>
              <span>Status</span>
              <span>Lifecycle</span>
              <span>Action</span>
            </div>
            {holds.map((hold) => (
              <div className="table-row" key={hold.id}>
                <span>
                  <span className="table-title">
                    {materialNames.get(hold.material_id) ??
                      hold.material_code ??
                      "Material"}
                  </span>
                  <span className="queue-sub">
                    {hold.material_code ?? hold.material_id}
                    {hold.source_id ? ` · ${hold.source_id}` : ""}
                  </span>
                </span>
                <span>{hold.location_code ?? hold.location_id}</span>
                <span className="mono">{hold.quantity}</span>
                <span>
                  <StatusPill status={hold.status} />
                </span>
                <span>
                  <span>
                    Expires {formatDateTime(hold.expires_at)}
                  </span>
                  <span className="queue-sub">
                    Created {formatDateTime(hold.created_at)} ·{" "}
                    {hold.created_by.slice(0, 8)}
                  </span>
                  {hold.released_at ? (
                    <span className="queue-sub">
                      Released {formatDateTime(hold.released_at)}
                      {hold.release_reason ? ` · ${hold.release_reason}` : ""}
                    </span>
                  ) : null}
                </span>
                <span>
                  {hold.status === "active" ? (
                    <form action={releaseHoldAction} className="decision-form">
                      <input type="hidden" name="holdId" value={hold.id} />
                      <div className="field">
                        <label htmlFor={`reason-${hold.id}`}>
                          Release reason (optional)
                        </label>
                        <input
                          id={`reason-${hold.id}`}
                          name="reason"
                          maxLength={500}
                        />
                      </div>
                      <button className="btn" type="submit">
                        Release
                      </button>
                    </form>
                  ) : (
                    <span className="muted">No action</span>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}

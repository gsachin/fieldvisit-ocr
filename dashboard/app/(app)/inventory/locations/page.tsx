import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import { stockStatusLabel } from "@/lib/format";
import {
  effectiveStockStatus,
  minimumSourceLabel,
  stockReorderLabel,
} from "@/lib/inventory-stock";
import type {
  Availability,
  AvailabilityList,
  StockLocation,
  StockLocationList,
} from "@/domain/types";
import { LocationCreateForm } from "@/components/LocationCreateForm";
import { toggleLocationAction, updateLocationAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function InventoryLocationsPage({
  searchParams,
}: {
  searchParams: Promise<{
    created?: string;
    updated?: string;
    error?: string;
    view?: string;
  }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const params = await searchParams;
  const views = ["new_for_replacement", "used_collected"] as const;
  const view = views.includes((params.view ?? "") as (typeof views)[number])
    ? params.view
    : undefined;

  let locations: StockLocation[] = [];
  let availability: Availability[] = [];
  let error: string | null = null;
  try {
    const viewQuery = view ? `&view=${encodeURIComponent(view)}` : "";
    const [locationResponse, availabilityResponse] = await Promise.all([
      apiGet<StockLocationList>("/v1/stock-locations?include_inactive=true", session.phone),
      apiGet<AvailabilityList>(
        `/v1/inventory/availability?limit=200${viewQuery}`,
        session.phone,
      ),
    ]);
    locations = locationResponse.items;
    availability = availabilityResponse.items;
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The location master could not load.";
  }

  return (
    <>
      <PageHeader
        title="Stock locations"
        subtitle="Location master, engineer kits and the live availability projection."
        meta={
          <>
            <Link className="inline-link" href="/inventory">
              Inventory
            </Link>
            <Link className="inline-link" href="/inventory/cycle-counts">
              Cycle counts
            </Link>
            <span>{locations.length}</span>
            <span className="meta-label">locations</span>
          </>
        }
      />

      {params.created ? (
        <div className="banner banner-ok" role="status">
          Location created.
        </div>
      ) : null}
      {params.updated ? (
        <div className="banner banner-ok" role="status">
          Location updated.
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
        title="Add a location"
        aside={<span className="panel-aside">Engineer needs a user; van needs a store</span>}
      >
        <LocationCreateForm locations={locations} />
      </Panel>

      <Panel
        title="Location master"
        aside={<span className="panel-aside">Deactivate instead of deleting</span>}
      >
        {locations.length === 0 ? (
          <EmptyState
            title="No stock locations yet"
            body="Create the first store, van or engineer kit."
          />
        ) : (
          <div className="table">
            <div className="table-head" aria-hidden="true">
              <span>Location</span>
              <span>Kind</span>
              <span>Links</span>
              <span>Status</span>
              <span>Warehouse</span>
              <span />
            </div>
            {locations.map((location) => (
              <div className="table-row" key={location.id}>
                <span>
                  <span className="table-title">{location.name}</span>
                  <span className="queue-sub">{location.code}</span>
                </span>
                <span>{location.kind}</span>
                <span>{location.user_id ? `User ${location.user_id}` : "—"}</span>
                <span>{location.active ? "Active" : "Inactive"}</span>
                <span>
                  {location.warehouse_location_id
                    ? (() => {
                        const warehouse = locations.find(
                          (candidate) => candidate.id === location.warehouse_location_id,
                        );
                        return warehouse
                          ? `${warehouse.code} · ${warehouse.name}`
                          : location.warehouse_location_id;
                      })()
                    : "—"}
                </span>
                <span>
                  <details>
                    <summary className="btn">Edit</summary>
                    <form action={updateLocationAction} className="location-edit-form">
                      <input type="hidden" name="locationId" value={location.id} />
                      <div className="field">
                        <label htmlFor={`location-name-${location.id}`}>Name</label>
                        <input
                          id={`location-name-${location.id}`}
                          name="name"
                          defaultValue={location.name}
                          required
                          maxLength={120}
                        />
                      </div>
                      <div className="field">
                        <label htmlFor={`location-kind-${location.id}`}>Kind</label>
                        <select
                          id={`location-kind-${location.id}`}
                          name="kind"
                          defaultValue={location.kind}
                        >
                          <option value="stores">Stores</option>
                          <option value="van">Van</option>
                          <option value="engineer">Engineer</option>
                        </select>
                      </div>
                      {location.kind === "engineer" ? (
                        <div className="field">
                          <label htmlFor={`location-user-${location.id}`}>Engineer user ID</label>
                          <input
                            id={`location-user-${location.id}`}
                            name="userId"
                            defaultValue={location.user_id ?? ""}
                            placeholder="Active user UUID"
                          />
                        </div>
                      ) : null}
                      {location.kind === "van" ? (
                        <div className="field">
                          <label htmlFor={`location-warehouse-${location.id}`}>Warehouse</label>
                          <select
                            id={`location-warehouse-${location.id}`}
                            name="warehouseId"
                            defaultValue={location.warehouse_location_id ?? ""}
                          >
                            <option value="">Choose an active stores location</option>
                            {locations
                              .filter((candidate) => candidate.active && candidate.kind === "stores")
                              .map((store) => (
                                <option key={store.id} value={store.id}>
                                  {store.code} · {store.name}
                                </option>
                              ))}
                          </select>
                        </div>
                      ) : null}
                      <button className="btn btn-primary" type="submit">Save changes</button>
                    </form>
                  </details>
                  <form action={toggleLocationAction}>
                    <input type="hidden" name="locationId" value={location.id} />
                    <input
                      type="hidden"
                      name="active"
                      value={location.active ? "true" : "false"}
                    />
                    <button className="btn" type="submit">
                      {location.active ? "Deactivate" : "Activate"}
                    </button>
                  </form>
                </span>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel
        title="Availability"
        aside={
          <span className="panel-aside">
            <Link className="inline-link" href="/inventory/locations">
              All
            </Link>
            {" · "}
            <Link
              className="inline-link"
              href="/inventory/locations?view=new_for_replacement"
            >
              New
            </Link>
            {" · "}
            <Link
              className="inline-link"
              href="/inventory/locations?view=used_collected"
            >
              Used/collected
            </Link>
          </span>
        }
      >
        {availability.length === 0 ? (
          <p className="muted">
            No stock recorded yet for these materials. Record opening stock to
            make stock available.
          </p>
        ) : (
          <div className="ledger availability-ledger">
            <div className="ledger-head" aria-hidden="true">
              <span>Material</span>
              <span>Location</span>
              <span>On hand</span>
              <span>New</span>
              <span>Used/collected</span>
              <span>Held</span>
              <span>Available</span>
            </div>
            {availability.map((item) => (
              <div
                className="ledger-row"
                key={`${item.material_id}-${item.location_id ?? item.location_code}`}
              >
                <span>
                  <span className="queue-title">{item.material_name}</span>
                  <span className="queue-sub">
                    {item.material_code} ·{" "}
                    {stockStatusLabel(effectiveStockStatus(item))}
                    {item.effective_minimum !== null
                      ? ` · Min ${item.effective_minimum} (${minimumSourceLabel(
                          item.minimum_source ?? "material",
                        )})`
                      : ""}
                    {` · ${stockReorderLabel(item.reorder_quantity)}`}
                    {` · Incoming pending ${item.incoming_pending ?? 0}`}
                    {(item.incoming_in_transit ?? 0) > 0 ||
                    (item.outgoing_in_transit ?? 0) > 0
                      ? ` · In transit in ${
                          item.incoming_in_transit ?? 0
                        } / out ${item.outgoing_in_transit ?? 0}`
                      : ""}
                  </span>
                </span>
                <span>{item.location_code}</span>
                <span className="mono">
                  {item.on_hand} {item.unit}
                </span>
                <span className="mono">{item.new_quantity}</span>
                <span className="mono">{item.used_collected_quantity}</span>
                <span className="mono">{item.held}</span>
                <span className="mono">{item.available}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}

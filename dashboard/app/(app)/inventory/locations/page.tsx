import Link from "next/link";

import { ConfirmActionForm } from "@/components/ConfirmActionForm";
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
import { locationLinkDisplay } from "@/lib/location-form";
import {
  EMPTY_LOCATION_LIST_FILTERS,
  LOCATION_STATUS_FILTERS,
  blockedLocationActionHref,
  blockedLocationActionLabel,
  blockedLocationMessage,
  blockedLocationTitle,
  buildLocationsListHref,
  filterLocations,
  hasLocationListFilters,
  parseBlockedLocation,
  parseLocationListFilters,
} from "@/lib/locations-list";
import type {
  Availability,
  AvailabilityList,
  ReportEngineerOption,
  ReportFilterOptions,
  StockLocation,
  StockLocationList,
} from "@/domain/types";
import { LocationCreateForm } from "@/components/LocationCreateForm";
import { LocationEditForm } from "@/components/LocationEditForm";
import {
  createLocationAction,
  toggleLocationAction,
  updateLocationAction,
} from "./actions";

export const metadata = { title: "Stock locations" };

export const dynamic = "force-dynamic";

export default async function InventoryLocationsPage({
  searchParams,
}: {
  searchParams: Promise<{
    created?: string;
    updated?: string;
    error?: string;
    view?: string;
    q?: string;
    status?: string;
    blocked?: string;
    blocked_location?: string;
    action?: string | string[];
  }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const params = await searchParams;
  const views = ["new_for_replacement", "used_collected"] as const;
  const view = views.includes((params.view ?? "") as (typeof views)[number])
    ? params.view
    : undefined;
  const listFilters = parseLocationListFilters({
    q: typeof params.q === "string" ? params.q : "",
    status: typeof params.status === "string" ? params.status : "",
  });
  const blockedState = parseBlockedLocation({
    blocked: typeof params.blocked === "string" ? params.blocked : undefined,
    blocked_location:
      typeof params.blocked_location === "string"
        ? params.blocked_location
        : undefined,
    action: params.action,
  });

  let locations: StockLocation[] = [];
  let availability: Availability[] = [];
  let engineers: ReportEngineerOption[] = [];
  let engineersError: string | null = null;
  let error: string | null = null;
  try {
    const viewQuery = view ? `&view=${encodeURIComponent(view)}` : "";
    // MDA-001: /v1/reports/options is the approved role-safe active-user source
    // for REPORT_VIEW_ROLES (which covers every INVENTORY_ROLES member) and
    // returns only id/name/employee_code, never phone or email.
    const [locationResponse, availabilityResponse, optionsResponse] =
      await Promise.all([
        apiGet<StockLocationList>(
          "/v1/stock-locations?include_inactive=true",
          session.phone,
        ),
        apiGet<AvailabilityList>(
          `/v1/inventory/availability?limit=200${viewQuery}`,
          session.phone,
        ),
        apiGet<ReportFilterOptions>("/v1/reports/options", session.phone).catch(
          () => null,
        ),
      ]);
    locations = locationResponse.items;
    availability = availabilityResponse.items;
    if (optionsResponse) {
      engineers = optionsResponse.engineers;
    } else {
      engineersError =
        "Active engineers could not be loaded. Stores and van locations can still be managed.";
    }
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The location master could not load.";
  }
  const filteredLocations = filterLocations(locations, listFilters);
  const hasFilters = hasLocationListFilters(listFilters);
  const blockedLocation = blockedState?.locationId
    ? locations.find((location) => location.id === blockedState.locationId) ?? null
    : null;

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
            <span>
              {hasFilters
                ? `${filteredLocations.length} of ${locations.length}`
                : locations.length}
            </span>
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
      {blockedState ? (
        <div className="callout callout-warn" role="alert">
          <strong>{blockedLocationTitle(blockedState.code)}</strong>
          <p>{blockedLocationMessage(blockedState.code, blockedLocation)}</p>
          {blockedState.actions.length > 0 ? (
            <ul>
              {blockedState.actions.map((action) => {
                const href = blockedLocationActionHref(
                  action,
                  blockedState.locationId,
                );
                if (!href) return null;
                return (
                  <li key={action}>
                    <Link className="inline-link" href={href}>
                      {blockedLocationActionLabel(action)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <span className="field-hint">
            Resolve these items, then try deactivating the location again.
          </span>
        </div>
      ) : params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
        </div>
      ) : null}
      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}
      {engineersError ? (
        <div className="banner banner-error" role="alert">
          {engineersError}
        </div>
      ) : null}

      <Panel
        title="Add a location"
        aside={<span className="panel-aside">Engineer needs a user; van needs a store</span>}
      >
        <LocationCreateForm
          locations={locations}
          engineers={engineers}
          action={createLocationAction}
        />
      </Panel>

      <Panel
        title="Location master"
        aside={<span className="panel-aside">Deactivate instead of deleting</span>}
      >
        <form className="search" method="get" action="/inventory/locations">
          {view ? <input type="hidden" name="view" value={view} /> : null}
          {listFilters.status !== "all" ? (
            <input type="hidden" name="status" value={listFilters.status} />
          ) : null}
          <input
            name="q"
            defaultValue={listFilters.q}
            placeholder="Search code, name, kind or link"
            aria-label="Search stock locations"
            maxLength={100}
          />
          <button className="btn" type="submit">
            Search
          </button>
          {hasFilters ? (
            <Link
              className="btn"
              href={buildLocationsListHref(
                EMPTY_LOCATION_LIST_FILTERS,
                {},
                { view },
              )}
            >
              Clear
            </Link>
          ) : null}
        </form>

        <div
          className="chip-row"
          role="group"
          aria-label="Location status filter"
          style={{ marginTop: "10px" }}
        >
          {LOCATION_STATUS_FILTERS.map((option) => (
            <Link
              key={option.value}
              className={`chip ${
                listFilters.status === option.value ? "chip-active" : ""
              }`}
              href={buildLocationsListHref(
                listFilters,
                { status: option.value },
                { view },
              )}
              aria-current={
                listFilters.status === option.value ? "true" : undefined
              }
            >
              {option.label}
            </Link>
          ))}
        </div>

        {locations.length === 0 ? (
          <EmptyState
            title="No stock locations yet"
            body="Create the first store, van or engineer kit."
          />
        ) : filteredLocations.length === 0 ? (
          <EmptyState
            title="No locations match these filters"
            body="Change the search text or status filter to see stock locations."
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
            {filteredLocations.map((location) => (
              <div className="table-row" key={location.id}>
                <span>
                  <span className="table-title">{location.name}</span>
                  <span className="queue-sub">{location.code}</span>
                </span>
                <span>{location.kind}</span>
                <span>{locationLinkDisplay(location).user}</span>
                <span>{location.active ? "Active" : "Inactive"}</span>
                <span>{locationLinkDisplay(location).warehouse}</span>
                <span>
                  <details>
                    <summary className="btn">Edit</summary>
                    <LocationEditForm
                      location={location}
                      locations={locations}
                      engineers={engineers}
                      action={updateLocationAction}
                    />
                  </details>
                  <ConfirmActionForm
                    action={toggleLocationAction}
                    hidden={{
                      locationId: location.id,
                      active: location.active ? "true" : "false",
                    }}
                    triggerLabel={location.active ? "Deactivate" : "Activate"}
                    title={
                      location.active
                        ? `Deactivate ${location.code}?`
                        : `Activate ${location.code}?`
                    }
                    confirmLabel={
                      location.active ? "Deactivate location" : "Activate location"
                    }
                    confirmClassName={
                      location.active ? "btn btn-danger" : "btn btn-primary"
                    }
                    pendingLabel={
                      location.active ? "Deactivating…" : "Activating…"
                    }
                  >
                    <p>
                      {location.active
                        ? `Deactivating ${location.code} · ${location.name} hides it from pickers and new stock movements. History is preserved and it can be reactivated later. Deactivation is blocked while stock, pending movements or in-transit transfers exist.`
                        : `Reactivating ${location.code} · ${location.name} makes it selectable for stock movements and pickers again. History is preserved.`}
                    </p>
                  </ConfirmActionForm>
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
            <Link
              className="inline-link"
              href={buildLocationsListHref(listFilters, {}, {})}
            >
              All
            </Link>
            {" · "}
            <Link
              className="inline-link"
              href={buildLocationsListHref(
                listFilters,
                {},
                { view: "new_for_replacement" },
              )}
            >
              New
            </Link>
            {" · "}
            <Link
              className="inline-link"
              href={buildLocationsListHref(
                listFilters,
                {},
                { view: "used_collected" },
              )}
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

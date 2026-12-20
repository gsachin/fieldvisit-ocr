import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import { stockStatusLabel } from "@/lib/format";
import type {
  Availability,
  AvailabilityList,
  MaterialMaster,
  MaterialMasterList,
} from "@/domain/types";

import {
  removeMaterialImageAction,
  toggleMaterialActiveAction,
} from "./actions";

export const dynamic = "force-dynamic";

export default async function MaterialsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    created?: string;
    updated?: string;
    error?: string;
  }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const params = await searchParams;
  const query = (params.q ?? "").trim();

  let materials: MaterialMaster[] = [];
  let error: string | null = null;
  try {
    const search = query ? `&q=${encodeURIComponent(query)}` : "";
    const materialResponse = await apiGet<MaterialMasterList>(
      `/v1/materials?limit=200&include_inactive=true${search}`,
      session.phone,
    );
    materials = materialResponse.items;
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The material master could not load.";
  }

  // MW-03: read-side availability (includes zero rows for default locations).
  let availabilityItems: Availability[] = [];
  let stockWarning: string | null = null;
  try {
    const availability = await apiGet<AvailabilityList>(
      "/v1/inventory/availability?limit=500&include_inactive=true",
      session.phone,
    );
    availabilityItems = availability.items;
  } catch (err) {
    stockWarning =
      err instanceof Error
        ? err.message
        : "Stock status could not load for these materials.";
  }
  const stockByMaterial = new Map<string, Availability[]>();
  for (const row of availabilityItems) {
    const bucket = stockByMaterial.get(row.material_id) ?? [];
    bucket.push(row);
    stockByMaterial.set(row.material_id, bucket);
  }

  const activeCount = materials.filter((material) => material.active).length;

  return (
    <>
      <PageHeader
        title="Materials"
        subtitle="The part master used by field visits: identity, thresholds, location and image."
        meta={
          <>
            <Link className="inline-link" href="/inventory">
              Inventory
            </Link>
            <Link className="btn btn-primary" href="/inventory/materials/new">
              Add material
            </Link>
            <span>{activeCount}</span>
            <span className="meta-label">active of {materials.length}</span>
          </>
        }
      />

      {params.created ? (
        <div className="banner banner-ok" role="status">
          Material created.
        </div>
      ) : null}
      {params.updated ? (
        <div className="banner banner-ok" role="status">
          Material updated.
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
      {stockWarning ? (
        <div className="banner banner-warn" role="status">
          {stockWarning}
        </div>
      ) : null}

      <Panel
        title="Material master"
        aside={<span className="panel-aside">Deactivate instead of deleting</span>}
      >
        <form className="search" method="get" action="/inventory/materials">
          <input
            name="q"
            defaultValue={query}
            placeholder="Search by code or name"
            aria-label="Search materials"
          />
          <button className="btn" type="submit">
            Search
          </button>
          {query ? (
            <Link className="btn" href="/inventory/materials">
              Clear
            </Link>
          ) : null}
        </form>

        {materials.length === 0 ? (
          <EmptyState
            title="No materials match"
            body="Clear the search or add a new material to the master."
          />
        ) : (
          materials.map((material) => {
            const rows = stockByMaterial.get(material.id) ?? [];
            const hasDefault = Boolean(material.default_location_id);
            const totalOnHand = rows.reduce((sum, row) => sum + row.on_hand, 0);
            const totalAvailable = rows.reduce(
              (sum, row) => sum + row.available,
              0,
            );
            const hasActivity = rows.some((row) => row.last_activity_at);
            const zeroStock =
              rows.length === 0 || (totalOnHand === 0 && !hasActivity);
            const statuses = Array.from(
              new Set(rows.map((row) => row.stock_status)),
            );
            const stockLine = !hasDefault && rows.length === 0
              ? "No default location · stock not shown in availability"
              : zeroStock
                ? "No stock recorded"
                : statuses.length === 1
                  ? `${stockStatusLabel(statuses[0])} · Available ${totalAvailable} ${material.unit} of ${totalOnHand}`
                  : `Available ${totalAvailable} ${material.unit} of ${totalOnHand} on hand`;
            return (
            <div className="material-card" key={material.id}>
              <div className="material-card-head">
                {material.has_image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    className="material-thumb"
                    src={`/api/materials/${material.id}/image`}
                    alt=""
                    width={44}
                    height={44}
                    loading="lazy"
                  />
                ) : (
                  <span className="material-thumb material-thumb-empty">
                    No image
                  </span>
                )}
                <span>
                  <Link
                    className="table-title inline-link"
                    href={`/inventory/materials/${material.id}`}
                  >
                    {material.name}
                  </Link>
                  <span className="queue-sub">
                    {material.code}
                    {material.part_number
                      ? ` · ${material.part_number}`
                      : ""}
                  </span>
                  <span className="queue-sub">{stockLine}</span>
                  {!hasDefault && rows.length === 0 ? (
                    <Link
                      className="inline-link"
                      href={`/inventory/materials/${material.id}/edit`}
                    >
                      Set default location
                    </Link>
                  ) : null}
                </span>
                <span>{material.category ?? "—"}</span>
                <span className="mono">
                  Min {material.minimum_level ?? "—"}
                </span>
                <StatusPill status={material.active ? "active" : "inactive"} />
              </div>

              <div className="material-card-actions">
                <Link
                  className="btn"
                  href={`/inventory/materials/${material.id}/edit`}
                >
                  Edit
                </Link>
                <form action={toggleMaterialActiveAction}>
                  <input type="hidden" name="materialId" value={material.id} />
                  <input
                    type="hidden"
                    name="active"
                    value={material.active ? "true" : "false"}
                  />
                  <button className="btn" type="submit">
                    {material.active ? "Deactivate" : "Reactivate"}
                  </button>
                </form>
                {material.has_image ? (
                  <form action={removeMaterialImageAction}>
                    <input
                      type="hidden"
                      name="materialId"
                      value={material.id}
                    />
                    <button className="btn btn-danger" type="submit">
                      Remove image
                    </button>
                  </form>
                ) : null}
              </div>
            </div>
            );
          })
        )}
      </Panel>
    </>
  );
}

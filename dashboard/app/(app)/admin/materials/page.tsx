import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import type {
  MaterialMaster,
  MaterialMasterList,
  StockLocation,
  StockLocationList,
} from "@/domain/types";

import {
  createMaterialAction,
  removeMaterialImageAction,
  toggleMaterialActiveAction,
  updateMaterialAction,
} from "./actions";

export const dynamic = "force-dynamic";

const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
  gap: "12px",
  marginBottom: "12px",
};

function MaterialFields({
  material,
  locations,
  idPrefix,
}: {
  material?: MaterialMaster;
  locations: StockLocation[];
  idPrefix: string;
}) {
  const selectable = locations.filter(
    (location) =>
      location.active || location.id === material?.default_location_id,
  );
  return (
    <>
      <div style={gridStyle}>
        {material ? (
          <div className="field">
            <label htmlFor={`${idPrefix}-code`}>Code</label>
            <input id={`${idPrefix}-code`} value={material.code} disabled />
            <span className="field-hint">The code cannot change.</span>
          </div>
        ) : (
          <div className="field">
            <label htmlFor={`${idPrefix}-code`}>Code</label>
            <input
              id={`${idPrefix}-code`}
              name="code"
              required
              maxLength={80}
            />
          </div>
        )}
        <div className="field">
          <label htmlFor={`${idPrefix}-name`}>Name</label>
          <input
            id={`${idPrefix}-name`}
            name="name"
            required
            maxLength={200}
            defaultValue={material?.name ?? ""}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-unit`}>Unit</label>
          <input
            id={`${idPrefix}-unit`}
            name="unit"
            required
            maxLength={20}
            defaultValue={material?.unit ?? ""}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-category`}>Category</label>
          <input
            id={`${idPrefix}-category`}
            name="category"
            maxLength={80}
            defaultValue={material?.category ?? ""}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-part`}>Part number</label>
          <input
            id={`${idPrefix}-part`}
            name="part_number"
            maxLength={80}
            defaultValue={material?.part_number ?? ""}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-barcode`}>Barcode</label>
          <input
            id={`${idPrefix}-barcode`}
            name="barcode"
            maxLength={80}
            defaultValue={material?.barcode ?? ""}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-hsn`}>HSN/SAC</label>
          <input
            id={`${idPrefix}-hsn`}
            name="hsn_sac"
            maxLength={20}
            defaultValue={material?.hsn_sac ?? ""}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-gst`}>GST rate (basis points)</label>
          <input
            id={`${idPrefix}-gst`}
            name="gst_rate_bp"
            type="number"
            min="0"
            max="10000"
            step="1"
            defaultValue={material?.gst_rate_bp ?? ""}
          />
          <span className="field-hint">1800 = 18%.</span>
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-minimum`}>Minimum level</label>
          <input
            id={`${idPrefix}-minimum`}
            name="minimum_level"
            type="number"
            min="0"
            step="0.001"
            defaultValue={material?.minimum_level ?? ""}
          />
        </div>
        <div className="field">
          <label htmlFor={`${idPrefix}-location`}>Default location</label>
          <select
            id={`${idPrefix}-location`}
            name="default_location_id"
            defaultValue={material?.default_location_id ?? ""}
          >
            <option value="">No default location</option>
            {selectable.map((location) => (
              <option key={location.id} value={location.id}>
                {location.code} · {location.name}
                {location.active ? "" : " (inactive)"}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${idPrefix}-description`}>Description</label>
        <textarea
          id={`${idPrefix}-description`}
          name="description"
          rows={3}
          maxLength={2000}
          defaultValue={material?.description ?? ""}
        />
      </div>
      <label className="field-check">
        <input
          type="checkbox"
          name="serialised"
          defaultChecked={material?.serialised ?? false}
        />
        Serialised part (every movement needs a serial)
      </label>
      <div className="field">
        <label htmlFor={`${idPrefix}-image`}>Image</label>
        <input
          id={`${idPrefix}-image`}
          name="image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
        />
        <span className="field-hint">
          JPEG, PNG or WebP up to 5 MB.
          {material?.has_image ? " Uploading replaces the current image." : ""}
        </span>
      </div>
    </>
  );
}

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
  const session = await requireRole(MASTER_DATA_ROLES);
  const params = await searchParams;
  const query = (params.q ?? "").trim();

  let materials: MaterialMaster[] = [];
  let locations: StockLocation[] = [];
  let error: string | null = null;
  try {
    const search = query ? `&q=${encodeURIComponent(query)}` : "";
    const [materialResponse, locationResponse] = await Promise.all([
      apiGet<MaterialMasterList>(
        `/v1/materials?limit=200&include_inactive=true${search}`,
        session.phone,
      ),
      apiGet<StockLocationList>(
        "/v1/stock-locations?include_inactive=true",
        session.phone,
      ),
    ]);
    materials = materialResponse.items;
    locations = locationResponse.items;
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The material master could not load.";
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

      <Panel
        title="Add a material"
        aside={<span className="panel-aside">Code is immutable after creation</span>}
      >
        <form action={createMaterialAction}>
          <MaterialFields locations={locations} idPrefix="new-material" />
          <button className="btn btn-primary" type="submit">
            Create material
          </button>
        </form>
      </Panel>

      <Panel
        title="Material master"
        aside={<span className="panel-aside">Deactivate instead of deleting</span>}
      >
        <form className="search" method="get" action="/admin/materials">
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
            <Link className="btn" href="/admin/materials">
              Clear
            </Link>
          ) : null}
        </form>

        {materials.length === 0 ? (
          <EmptyState
            title="No materials match"
            body="Create a material above, or clear the search."
          />
        ) : (
          materials.map((material) => (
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
                  <span className="table-title">{material.name}</span>
                  <span className="queue-sub">
                    {material.code}
                    {material.part_number
                      ? ` · ${material.part_number}`
                      : ""}
                  </span>
                </span>
                <span>{material.category ?? "—"}</span>
                <span className="mono">
                  Min {material.minimum_level ?? "—"}
                </span>
                <StatusPill status={material.active ? "active" : "inactive"} />
              </div>

              <div className="material-card-actions">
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

              <details className="material-edit">
                <summary>Edit material</summary>
                <form action={updateMaterialAction} style={{ marginTop: 12 }}>
                  <input
                    type="hidden"
                    name="materialId"
                    value={material.id}
                  />
                  <input
                    type="hidden"
                    name="original_default_location_id"
                    value={material.default_location_id ?? ""}
                  />
                  <MaterialFields
                    material={material}
                    locations={locations}
                    idPrefix={material.id}
                  />
                  <button className="btn btn-primary" type="submit">
                    Save changes
                  </button>
                </form>
              </details>
            </div>
          ))
        )}
      </Panel>
    </>
  );
}

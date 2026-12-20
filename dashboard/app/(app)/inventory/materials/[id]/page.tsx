import Link from "next/link";

import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import {
  formatDateTime,
  formatGstPercent,
  formatInrFromPaise,
  stockStatusLabel,
} from "@/lib/format";
import type {
  Availability,
  AvailabilityList,
  MaterialMaster,
  MaterialMasterList,
} from "@/domain/types";

import {
  removeMaterialImageAction,
  toggleMaterialActiveAction,
} from "../actions";

export const dynamic = "force-dynamic";

export default async function MaterialDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const { id } = await params;

  let material: MaterialMaster | null = null;
  let loadError: string | null = null;
  let stockRows: Availability[] = [];
  let stockError: string | null = null;
  try {
    const response = await apiGet<MaterialMasterList>(
      "/v1/materials?limit=200&include_inactive=true",
      session.phone,
    );
    material = response.items.find((item) => item.id === id) ?? null;
    if (!material) loadError = "Material not found.";
  } catch (err) {
    loadError =
      err instanceof Error ? err.message : "The material could not load.";
  }
  if (material) {
    try {
      const projection = await apiGet<AvailabilityList>(
        `/v1/inventory/availability?material_id=${material.id}&limit=200&include_inactive=true`,
        session.phone,
      );
      stockRows = projection.items;
    } catch (err) {
      stockError =
        err instanceof Error ? err.message : "Stock availability could not load.";
    }
  }

  if (!material) {
    return (
      <>
        <PageHeader title="Material unavailable" />
        <div className="banner banner-error" role="alert">
          {loadError ?? "The material could not load."}
        </div>
        <Link className="btn" href="/inventory/materials">
          Back to materials
        </Link>
      </>
    );
  }

  return (
    <>
      <div className="crumb">
        <Link href="/inventory/materials">Materials</Link>
        <span aria-hidden="true">/</span>
        <span>{material.code}</span>
      </div>

      {stockError ? (
        <div className="banner banner-warn" role="status">
          {stockError}
        </div>
      ) : null}

      <PageHeader
        title={material.name}
        subtitle={`${material.code}${material.part_number ? ` · ${material.part_number}` : ""}`}
        meta={
          <div className="header-pills">
            <StatusPill status={material.active ? "active" : "inactive"} />
            <Link
              className="btn btn-primary"
              href={`/inventory/materials/${material.id}/edit`}
            >
              Edit
            </Link>
          </div>
        }
      />

      <div className="case-grid">
        <div className="case-main">
          <Panel title="Identity">
            <dl className="kv two-col">
              <div>
                <dt>Code</dt>
                <dd className="mono">{material.code}</dd>
              </div>
              <div>
                <dt>Name</dt>
                <dd>{material.name}</dd>
              </div>
              <div>
                <dt>Unit</dt>
                <dd>{material.unit}</dd>
              </div>
              <div>
                <dt>Category</dt>
                <dd>{material.category ?? "—"}</dd>
              </div>
              <div>
                <dt>Part number</dt>
                <dd>{material.part_number ?? "—"}</dd>
              </div>
              <div>
                <dt>Barcode</dt>
                <dd className="mono">{material.barcode ?? "—"}</dd>
              </div>
              <div>
                <dt>HSN/SAC</dt>
                <dd>{material.hsn_sac ?? "—"}</dd>
              </div>
              <div>
                <dt>Serialised</dt>
                <dd>{material.serialised ? "Yes" : "No"}</dd>
              </div>
            </dl>
          </Panel>

          <Panel
            title="Stock by location"
            aside={
              <span className="panel-aside">
                {stockRows.length === 0
                  ? "No stock recorded"
                  : `${stockRows.length} location${stockRows.length === 1 ? "" : "s"}`}
              </span>
            }
          >
            {stockRows.length === 0 ? (
              <div className="empty">
                <strong>No stock recorded.</strong>
                <span>
                  {material.default_location_id
                    ? "This material has no stock movements yet. Record opening stock to make stock available."
                    : "Set a default location so this material appears in stock views, then record opening stock."}
                </span>
                {!material.default_location_id ? (
                  <Link
                    className="btn"
                    href={`/inventory/materials/${material.id}/edit`}
                  >
                    Set default location
                  </Link>
                ) : (
                  <span className="btn btn-primary" aria-disabled="true">
                    Record opening stock
                  </span>
                )}
              </div>
            ) : (
              <div className="ledger">
                <div className="ledger-head" aria-hidden="true">
                  <span>Location</span>
                  <span>On hand</span>
                  <span>Proposed</span>
                  <span>Held</span>
                  <span>Available</span>
                  <span>Min</span>
                  <span>Status</span>
                  <span>Last movement</span>
                </div>
                {stockRows.map((row) => (
                  <div
                    className="ledger-row"
                    key={`${row.material_id}-${row.location_id ?? row.location_code}`}
                  >
                    <span>{row.location_code}</span>
                    <span className="mono">
                      {row.on_hand} {row.unit}
                    </span>
                    <span className="mono">{row.proposed}</span>
                    <span className="mono">{row.held}</span>
                    <span className="mono">{row.available}</span>
                    <span className="mono">{row.effective_minimum ?? "—"}</span>
                    <span>
                      {row.on_hand === 0 &&
                      row.proposed === 0 &&
                      !row.last_activity_at
                        ? "No stock recorded"
                        : stockStatusLabel(row.stock_status)}
                    </span>
                    <span>{formatDateTime(row.last_activity_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="Pricing & tax">
            {material.price_visible ? (
              <dl className="kv two-col">
                <div>
                  <dt>Sale price</dt>
                  <dd>{formatInrFromPaise(material.unit_price_minor)}</dd>
                </div>
                <div>
                  <dt>GST rate</dt>
                  <dd>{formatGstPercent(material.gst_rate_bp)}</dd>
                </div>
              </dl>
            ) : (
              <p className="muted">
                Commercial pricing is hidden for your role.
              </p>
            )}
          </Panel>

          <Panel title="Description">
            <p className="body-text">{material.description ?? "—"}</p>
          </Panel>
        </div>

        <aside className="case-side">
          <Panel title="Stock rules">
            <dl className="kv">
              <div>
                <dt>Minimum level</dt>
                <dd>{material.minimum_level ?? "—"}</dd>
              </div>
              <div>
                <dt>Default location</dt>
                <dd>{material.default_stock_location ?? "Not set"}</dd>
              </div>
            </dl>
          </Panel>

          {material.has_image ? (
            <Panel title="Image">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="material-thumb"
                src={`/api/materials/${material.id}/image`}
                alt={`${material.name} image`}
                width={180}
                height={180}
              />
            </Panel>
          ) : null}

          <Panel title="Actions">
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
                  <input type="hidden" name="materialId" value={material.id} />
                  <button className="btn btn-danger" type="submit">
                    Remove image
                  </button>
                </form>
              ) : null}
            </div>
          </Panel>
        </aside>
      </div>
    </>
  );
}

import Link from "next/link";

import { ConfirmActionForm } from "@/components/ConfirmActionForm";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import {
  formatGstPercent,
  formatInrFromPaise,
  stockStatusLabel,
} from "@/lib/format";
import {
  MATERIAL_STOCK_FILTER_OPTIONS,
  materialMatchesStockFilter,
  materialStockHeadline,
  parseMaterialStockFilter,
  replenishmentLocationId,
  summarizeMaterialStock,
} from "@/lib/inventory-stock";
import { computeDeactivationBlockers } from "@/lib/material-lifecycle";
import type {
  Availability,
  AvailabilityList,
  InventoryHold,
  InventoryHoldList,
  MaterialMaster,
  MaterialMasterList,
  MaterialTransaction,
  MaterialTransactionList,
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
    stock?: string;
    created?: string;
    chargeable?: string;
    updated?: string;
    error?: string;
  }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const params = await searchParams;
  const query = (params.q ?? "").trim();
  const stockFilter = parseMaterialStockFilter(params.stock);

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
  const visibleMaterials = materials.filter((material) =>
    materialMatchesStockFilter(
      stockByMaterial.get(material.id) ?? [],
      stockFilter,
    ),
  );

  function materialsHref(
    overrides: Record<string, string | undefined>,
  ): string {
    const next = new URLSearchParams();
    const q = "q" in overrides ? overrides.q : query;
    const stock = "stock" in overrides ? overrides.stock : stockFilter;
    if (q) next.set("q", q);
    if (stock) next.set("stock", stock);
    const value = next.toString();
    return value ? `/inventory/materials?${value}` : "/inventory/materials";
  }

  // MW-09: blockers for the deactivate/reactivate confirmation dialogs.
  let activeHolds: InventoryHold[] = [];
  let pendingTransactions: MaterialTransaction[] = [];
  let lifecycleWarning: string | null = null;
  try {
    const [holdResponse, pendingResponse] = await Promise.all([
      apiGet<InventoryHoldList>(
        "/v1/inventory/holds?status=active",
        session.phone,
      ),
      apiGet<MaterialTransactionList>(
        "/v1/inventory/transactions?status=proposed&limit=200",
        session.phone,
      ),
    ]);
    activeHolds = holdResponse.items;
    pendingTransactions = pendingResponse.items;
  } catch (err) {
    lifecycleWarning =
      err instanceof Error
        ? err.message
        : "Lifecycle blockers could not load.";
  }
  const holdsByMaterial = new Map<string, InventoryHold[]>();
  for (const hold of activeHolds) {
    const bucket = holdsByMaterial.get(hold.material_id) ?? [];
    bucket.push(hold);
    holdsByMaterial.set(hold.material_id, bucket);
  }
  const pendingByMaterial = new Map<string, MaterialTransaction[]>();
  for (const txn of pendingTransactions) {
    if (txn.status !== "proposed") continue;
    const bucket = pendingByMaterial.get(txn.material_id) ?? [];
    bucket.push(txn);
    pendingByMaterial.set(txn.material_id, bucket);
  }

  const activeCount = materials.filter((material) => material.active).length;

  return (
    <>
      <PageHeader
        title="Materials"
        subtitle="The part master used by field visits: identity, pricing, thresholds, location and image."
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
          <strong>Material created.</strong>
          {params.chargeable === "1" ? (
            <>
              {" "}
              Chargeable part — customer-billable consumption will require an
              approved release.{" "}
              <details className="inline-help">
                <summary>Release policy help</summary>
                <span>
                  When a chargeable part is consumed billably on a ticket, an
                  approved parts release or commercial release must cover that
                  ticket and part before the movement can proceed. Returns,
                  damaged stock, adjustments and transfers are not customer
                  billable.
                </span>
              </details>
            </>
          ) : null}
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
      {lifecycleWarning ? (
        <div className="banner banner-warn" role="status">
          {lifecycleWarning} Status changes will still be checked by the server.
        </div>
      ) : null}

      <Panel
        title="Material master"
        aside={<span className="panel-aside">Deactivate instead of deleting</span>}
      >
        <form className="search" method="get" action="/inventory/materials">
          {stockFilter ? (
            <input type="hidden" name="stock" value={stockFilter} />
          ) : null}
          <input
            name="q"
            defaultValue={query}
            placeholder="Search by code or name"
            aria-label="Search materials"
          />
          <button className="btn" type="submit">
            Search
          </button>
          {query || stockFilter ? (
            <Link className="btn" href="/inventory/materials">
              Clear
            </Link>
          ) : null}
        </form>

        <div
          className="chip-row"
          role="group"
          aria-label="Stock status filter"
          style={{ marginTop: "10px" }}
        >
          {MATERIAL_STOCK_FILTER_OPTIONS.map((option) => (
            <Link
              key={option.value || "all"}
              className={`chip ${
                stockFilter === option.value ? "chip-active" : ""
              }`}
              href={materialsHref({
                stock: option.value || undefined,
              })}
              aria-current={stockFilter === option.value ? "true" : undefined}
            >
              {option.label}
            </Link>
          ))}
        </div>

        {visibleMaterials.length === 0 ? (
          <EmptyState
            title="No materials match"
            body={
              stockFilter
                ? "No materials match this stock filter. Clear the filter or search."
                : "Clear the search or add a new material to the master."
            }
          />
        ) : (
          visibleMaterials.map((material) => {
            const rows = stockByMaterial.get(material.id) ?? [];
            const hasDefault = Boolean(material.default_location_id);
            const stockSummary = summarizeMaterialStock(rows);
            const stockLine =
              !hasDefault && rows.length === 0
                ? "No default location · stock not shown in availability"
                : materialStockHeadline(stockSummary, material.unit);
            const recordLocationId = replenishmentLocationId(
              rows,
              material.default_location_id,
            );
            const chargeableLabel = material.chargeable
              ? "Chargeable"
              : "Non-chargeable";
            const costLine = material.cost_visible
              ? material.cost_price_minor === null
                ? "Cost not set · Valuation unavailable — set cost price"
                : `Cost ${formatInrFromPaise(material.cost_price_minor)} · Valuation ${
                    material.stock_value_minor === null
                      ? "unavailable"
                      : formatInrFromPaise(material.stock_value_minor)
                  }`
              : null;
            const blockers = computeDeactivationBlockers({
              balances: rows.map((row) => ({
                stock_location: row.location_code,
                on_hand: row.on_hand,
                proposed: row.proposed,
              })),
              holds: holdsByMaterial.get(material.id) ?? [],
              pendingTransactions: pendingByMaterial.get(material.id) ?? [],
            });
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
                  <span className="queue-sub">
                    {stockSummary.hasRows ? (
                      <StatusPill
                        status={stockSummary.status}
                        label={stockStatusLabel(stockSummary.status)}
                      />
                    ) : null}{" "}
                    {stockLine}
                  </span>
                  <span className="queue-sub">
                    <span
                      className={`pill ${
                        material.chargeable ? "pill-approved" : "pill-neutral"
                      }`}
                    >
                      {chargeableLabel}
                    </span>
                    {material.price_visible ? (
                      <>
                        {" · "}
                        {formatInrFromPaise(material.unit_price_minor)} · GST{" "}
                        {formatGstPercent(material.gst_rate_bp)}
                      </>
                    ) : null}
                  </span>
                  {costLine ? (
                    <span className="queue-sub">{costLine}</span>
                  ) : null}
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
                {material.active ? (
                  <Link
                    className="btn"
                    href={`/inventory/new?material_id=${material.id}${
                      recordLocationId ? `&location_id=${recordLocationId}` : ""
                    }`}
                  >
                    Record stock
                  </Link>
                ) : null}
                <Link
                  className="btn"
                  href={`/inventory/materials/${material.id}/edit`}
                >
                  Edit
                </Link>
                <ConfirmActionForm
                  action={toggleMaterialActiveAction}
                  hidden={{
                    materialId: material.id,
                    active: material.active ? "true" : "false",
                  }}
                  triggerLabel={material.active ? "Deactivate" : "Reactivate"}
                  title={
                    material.active
                      ? "Deactivate material?"
                      : "Reactivate material?"
                  }
                  confirmLabel={
                    material.active
                      ? "Deactivate material"
                      : "Reactivate material"
                  }
                  confirmClassName={
                    material.active ? "btn btn-danger" : "btn btn-primary"
                  }
                  submitDisabled={!blockers.canChangeActive}
                >
                  <p>
                    {material.active
                      ? "Deactivating hides this material from active pickers and barcode scans. History is preserved and it can be reactivated later."
                      : "Reactivating makes this material selectable for stock movements and pickers again. History is preserved."}
                  </p>
                  {!blockers.canChangeActive ? (
                    <div className="callout callout-warn">
                      <strong>Resolve these items before changing status</strong>
                      <ul>
                        {blockers.stockBlockers.map((blocker) => (
                          <li key={`stock-${blocker.location}`}>
                            <Link
                              className="inline-link"
                              href={`/inventory/materials/${material.id}`}
                            >
                              {blocker.quantity} {material.unit} on hand at{" "}
                              {blocker.location}
                            </Link>
                          </li>
                        ))}
                        {blockers.holdBlockers.map((blocker) => (
                          <li key={`hold-${blocker.id}`}>
                            <Link
                              className="inline-link"
                              href="/inventory/holds"
                            >
                              {blocker.quantity} {material.unit} active hold at{" "}
                              {blocker.location}
                            </Link>
                          </li>
                        ))}
                        {blockers.pendingBlockers.map((blocker) => (
                          <li key={`pending-${blocker.id}`}>
                            <Link
                              className="inline-link"
                              href={`/inventory/${blocker.id}`}
                            >
                              {blocker.label}
                            </Link>
                          </li>
                        ))}
                      </ul>
                      <span className="field-hint">
                        The status can change only after these items are
                        resolved.
                      </span>
                    </div>
                  ) : null}
                </ConfirmActionForm>
                {material.has_image ? (
                  <ConfirmActionForm
                    action={removeMaterialImageAction}
                    hidden={{ materialId: material.id }}
                    triggerLabel="Remove image"
                    triggerClassName="btn btn-danger"
                    title="Remove material image?"
                    confirmLabel="Remove image"
                    confirmClassName="btn btn-danger"
                  >
                    <p>
                      Remove the current image for {material.name}? The material
                      record is kept and the image can be uploaded again later.
                    </p>
                  </ConfirmActionForm>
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

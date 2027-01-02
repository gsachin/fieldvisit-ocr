import Link from "next/link";

import { AuditHistory } from "@/components/AuditHistory";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { ConfirmActionForm } from "@/components/ConfirmActionForm";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { ApiError, apiGet } from "@/infrastructure/api";
import {
  INVENTORY_ROLES,
  OPENING_STOCK_ROLES,
  TICKET_APPROVER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import {
  formatDateTime,
  formatGstPercent,
  formatInrFromPaise,
  stockStatusLabel,
} from "@/lib/format";
import {
  effectiveStockStatus,
  minimumSourceLabel,
  replenishmentLocationId,
  stockReorderLabel,
  summarizeMaterialStock,
} from "@/lib/inventory-stock";
import { isLedgerCursor } from "@/lib/inventory-ledger";
import {
  computeDeactivationBlockers,
  computeLifecycleSummary,
} from "@/lib/material-lifecycle";
import { isMaterialId } from "@/lib/materials-list";
import type {
  AuditEventList,
  Availability,
  AvailabilityList,
  InventoryHold,
  InventoryHoldList,
  MaterialMaster,
  MaterialTransaction,
  MaterialTransactionList,
} from "@/domain/types";

import {
  removeMaterialImageAction,
  toggleMaterialActiveAction,
} from "../actions";

export const metadata = { title: "Material detail" };

export const dynamic = "force-dynamic";

export default async function MaterialDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; history_cursor?: string }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const canRecordOpening = hasRole(session, OPENING_STOCK_ROLES);
  const canOpenTicket = hasRole(session, TICKET_APPROVER_ROLES);
  const { id } = await params;
  const { tab: tabParam, history_cursor } = await searchParams;
  const tab = tabParam === "history" ? "history" : "overview";

  let material: MaterialMaster | null = null;
  let loadError: string | null = null;
  let stockRows: Availability[] = [];
  let stockError: string | null = null;
  if (!isMaterialId(id)) {
    loadError = "Material not found.";
  } else {
    try {
      material = await apiGet<MaterialMaster>(
        `/v1/materials/${encodeURIComponent(id)}`,
        session.phone,
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        loadError = "Material not found.";
      } else {
        loadError =
          err instanceof Error ? err.message : "The material could not load.";
      }
    }
  }
  let transactions: MaterialTransaction[] = [];
  let activeHolds: InventoryHold[] = [];
  let lifecycleWarning: string | null = null;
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
    try {
      const [txnResponse, holdResponse] = await Promise.all([
        apiGet<MaterialTransactionList>(
          `/v1/inventory/transactions?material_id=${material.id}&limit=200`,
          session.phone,
        ),
        apiGet<InventoryHoldList>(
          `/v1/inventory/holds?status=active&material_id=${material.id}`,
          session.phone,
        ),
      ]);
      transactions = txnResponse.items;
      activeHolds = holdResponse.items;
    } catch (err) {
      lifecycleWarning =
        err instanceof Error
          ? err.message
          : "Lifecycle information could not load.";
    }
  }

  let history: AuditEventList = { items: [], next_cursor: null };
  let historyError: string | null = null;
  const historyCursor = isLedgerCursor(history_cursor) ? history_cursor : "";
  if (material && tab === "history") {
    const query = new URLSearchParams({ limit: "50" });
    if (historyCursor) query.set("cursor", historyCursor);
    try {
      history = await apiGet<AuditEventList>(
        `/v1/audit/entities/material/${material.id}?${query.toString()}`,
        session.phone,
      );
    } catch (err) {
      historyError =
        err instanceof Error ? err.message : "Material history could not load.";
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

  const lifecycleBalances = stockRows.map((row) => ({
    stock_location: row.location_code,
    on_hand: row.on_hand,
    proposed: row.proposed,
  }));
  const blockers = computeDeactivationBlockers({
    balances: lifecycleBalances,
    holds: activeHolds,
    pendingTransactions: transactions,
  });
  const summary = computeLifecycleSummary({
    transactions,
    balances: lifecycleBalances,
    holds: activeHolds,
  });
  const stockSummary = summarizeMaterialStock(stockRows);
  const targetLocationId = replenishmentLocationId(
    stockRows,
    material.default_location_id,
  );
  const targetLocationQuery = targetLocationId
    ? `&location_id=${targetLocationId}`
    : "";

  return (
    <>
      <Breadcrumbs
        route="/inventory/materials/[id]"
        roles={session.roles}
        currentLabel={material.code}
      />

      {!material.active ? (
        <div className="banner banner-warn" role="status">
          <strong>Inactive — not selectable for new stock movements.</strong>{" "}
          History is preserved; reactivate once stock, holds and pending
          movements are resolved.
        </div>
      ) : null}
      {stockError ? (
        <div className="banner banner-warn" role="status">
          {stockError}
        </div>
      ) : null}
      {lifecycleWarning ? (
        <div className="banner banner-warn" role="status">
          {lifecycleWarning}
        </div>
      ) : null}

      <PageHeader
        title={material.name}
        subtitle={`${material.code}${material.part_number ? ` · ${material.part_number}` : ""}`}
        meta={
          <div className="header-pills">
            <StatusPill status={material.active ? "active" : "inactive"} />
            <span
              className={`pill ${
                material.chargeable ? "pill-approved" : "pill-neutral"
              }`}
            >
              {material.chargeable ? "Chargeable" : "Non-chargeable"}
            </span>
            {canRecordOpening && material.active ? (
              <Link
                className="btn btn-primary"
                href={`/inventory/new?material_id=${material.id}${targetLocationQuery}&kind=opening`}
              >
                Record opening stock
              </Link>
            ) : null}
            {material.active ? (
              <Link
                className="btn"
                href={`/inventory/new?material_id=${material.id}${targetLocationQuery}&kind=adjustment_increase`}
              >
                Adjust stock
              </Link>
            ) : null}
            <Link
              className="btn"
              href={`/inventory/materials/${material.id}/edit`}
            >
              Edit
            </Link>
          </div>
        }
      />

      <div className="callout">
        <strong>Stock summary</strong>
        <p>
          On hand {summary.onHandTotal} {material.unit} · Pending proposals{" "}
          {summary.pendingCount} · Active holds {summary.activeHoldCount} · Below
          minimum {stockSummary.lowCount} location
          {stockSummary.lowCount === 1 ? "" : "s"} · Last movement{" "}
          {formatDateTime(summary.lastMovementAt)}
        </p>
      </div>

      <nav className="panel-tabs" aria-label="Material sections">
        <Link
          className={`panel-tab ${tab === "overview" ? "panel-tab-active" : ""}`}
          href={`/inventory/materials/${material.id}`}
          aria-current={tab === "overview" ? "page" : undefined}
        >
          Overview
        </Link>
        <Link
          className={`panel-tab ${tab === "history" ? "panel-tab-active" : ""}`}
          href={`/inventory/materials/${material.id}?tab=history`}
          aria-current={tab === "history" ? "page" : undefined}
        >
          History
        </Link>
      </nav>

      {tab === "history" ? (
        <Panel
          title="Material history"
          aside={
            <span className="panel-aside">
              Read-only audit trail · role-masked · newest first
            </span>
          }
        >
          {historyError ? (
            <div className="banner banner-error" role="alert">
              {historyError}{" "}
              <Link
                className="inline-link"
                href={`/inventory/materials/${material.id}?tab=history`}
              >
                Retry
              </Link>
            </div>
          ) : null}
          {!historyError && history.items.length === 0 ? (
            <EmptyState
              title="No history yet"
              body="Material edits, stock movements, holds and decisions will appear here as they happen."
            />
          ) : null}
          {history.items.length > 0 ? (
            <>
              <AuditHistory
                events={history.items}
                canOpenTicket={canOpenTicket}
              />
              {historyCursor || history.next_cursor ? (
                <div className="audit-history-pager">
                  <span className="muted">
                    {history.items.length} event
                    {history.items.length === 1 ? "" : "s"} shown
                    {historyCursor ? " · older page" : ""}
                  </span>
                  <div className="decision-actions">
                    {historyCursor ? (
                      <Link
                        className="btn"
                        href={`/inventory/materials/${material.id}?tab=history`}
                      >
                        Newest first
                      </Link>
                    ) : null}
                    {history.next_cursor ? (
                      <Link
                        className="btn"
                        href={`/inventory/materials/${material.id}?tab=history&history_cursor=${encodeURIComponent(
                          history.next_cursor,
                        )}`}
                      >
                        Older events
                      </Link>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
        </Panel>
      ) : (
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
                    ? canRecordOpening
                      ? "This material has no stock movements yet. Record opening stock to make stock available."
                      : "This material has no stock movements yet. Record an adjustment to add stock (a second approver must approve it)."
                    : "Set a default location so this material appears in stock views, then record opening stock."}
                </span>
                {!material.default_location_id ? (
                  <Link
                    className="btn"
                    href={`/inventory/materials/${material.id}/edit`}
                  >
                    Set default location
                  </Link>
                ) : null}
                {canRecordOpening && material.active ? (
                  <Link
                    className="btn btn-primary"
                    href={`/inventory/new?material_id=${material.id}${
                      material.default_location_id
                        ? `&location_id=${material.default_location_id}`
                        : ""
                    }&kind=opening`}
                  >
                    Record opening stock
                  </Link>
                ) : null}
                {!canRecordOpening && material.active ? (
                  <Link
                    className="btn btn-primary"
                    href={`/inventory/new?material_id=${material.id}${
                      material.default_location_id
                        ? `&location_id=${material.default_location_id}`
                        : ""
                    }&kind=adjustment_increase`}
                  >
                    Adjust stock
                  </Link>
                ) : null}
              </div>
            ) : (
              <div className="ledger material-stock-ledger">
                <div className="ledger-head" aria-hidden="true">
                  <span>Location</span>
                  <span>On hand</span>
                  <span>Proposed</span>
                  <span>Incoming pending</span>
                  <span>Held</span>
                  <span>Available</span>
                  <span>Min</span>
                  <span>Reorder</span>
                  <span>Status</span>
                  <span>Last movement</span>
                </div>
                {stockRows.map((row) => {
                  const effectiveMinimum =
                    row.minimum_level ?? row.effective_minimum;
                  const stem = `${row.material_id}-${row.location_id ?? row.location_code}`;
                  return (
                    <div className="ledger-row" key={stem}>
                      <span>
                        {row.location_code}
                        {row.location_active === false ? " (inactive)" : ""}
                        {material.active &&
                        row.location_id &&
                        row.location_active !== false ? (
                          <Link
                            className="queue-sub inline-link"
                            href={`/inventory/new?material_id=${material.id}&location_id=${row.location_id}`}
                          >
                            Record stock
                          </Link>
                        ) : null}
                      </span>
                      <span className="mono">
                        {row.on_hand} {row.unit}
                      </span>
                      <span className="mono">{row.proposed}</span>
                      <span className="mono">{row.incoming_pending ?? 0}</span>
                      <span className="mono">{row.held}</span>
                      <span className="mono">{row.available}</span>
                      <span className="mono">
                        {effectiveMinimum !== null &&
                        effectiveMinimum !== undefined
                          ? effectiveMinimum
                          : "—"}
                        <span className="queue-sub">
                          {minimumSourceLabel(row.minimum_source)}
                        </span>
                      </span>
                      <span className="mono">
                        {stockReorderLabel(row.reorder_quantity)}
                      </span>
                      <span>
                        <StatusPill
                          status={effectiveStockStatus(row)}
                          label={stockStatusLabel(
                            effectiveStockStatus(row),
                          )}
                        />
                        {(row.incoming_in_transit ?? 0) > 0 ||
                        (row.outgoing_in_transit ?? 0) > 0 ? (
                          <span className="queue-sub">
                            In transit
                            {(row.incoming_in_transit ?? 0) > 0
                              ? ` in ${row.incoming_in_transit}`
                              : ""}
                            {(row.outgoing_in_transit ?? 0) > 0
                              ? ` out ${row.outgoing_in_transit}`
                              : ""}
                          </span>
                        ) : null}
                      </span>
                      <span>{formatDateTime(row.last_activity_at)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </Panel>

          <Panel title="Pricing & tax">
            {material.price_visible ? (
              <dl className="kv two-col">
                <div>
                  <dt>Chargeable</dt>
                  <dd>
                    {material.chargeable ? "Chargeable" : "Non-chargeable"}
                  </dd>
                </div>
                <div>
                  <dt>Sale price</dt>
                  <dd>{formatInrFromPaise(material.unit_price_minor)}</dd>
                </div>
                <div>
                  <dt>GST rate</dt>
                  <dd>{formatGstPercent(material.gst_rate_bp)}</dd>
                </div>
                <div>
                  <dt>HSN/SAC</dt>
                  <dd>{material.hsn_sac ?? "—"}</dd>
                </div>
                {material.cost_visible ? (
                  <>
                    <div>
                      <dt>Cost price</dt>
                      <dd>
                        {material.cost_price_minor === null
                          ? "Not set"
                          : formatInrFromPaise(material.cost_price_minor)}
                      </dd>
                    </div>
                    <div>
                      <dt>Stock valuation</dt>
                      <dd>
                        {material.stock_value_minor === null
                          ? "Valuation unavailable — set cost price"
                          : formatInrFromPaise(material.stock_value_minor)}
                      </dd>
                    </div>
                  </>
                ) : null}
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
                  material.active ? "Deactivate material" : "Reactivate material"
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
                          <Link className="inline-link" href="/inventory/holds">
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
                      The status can change only after these items are resolved.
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
          </Panel>
        </aside>
      </div>
      )}
    </>
  );
}

import Link from "next/link";

import { MaterialForm } from "@/components/MaterialForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { ApiError, apiGet } from "@/infrastructure/api";
import {
  COST_ROLES,
  INVENTORY_ROLES,
  MASTER_DATA_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import type {
  InventoryBalance,
  InventoryBalanceList,
  InventoryHold,
  InventoryHoldList,
  MaterialLocationMinimumList,
  MaterialMaster,
  MaterialTransaction,
  MaterialTransactionList,
  StockLocation,
  StockLocationList,
} from "@/domain/types";
import { formatDateTime } from "@/lib/format";
import {
  computeLifecycleSummary,
  computeMaterialLocks,
} from "@/lib/material-lifecycle";
import { isMaterialId } from "@/lib/materials-list";

import { updateMaterialAction } from "../../actions";

export const metadata = { title: "Edit material" };

export const dynamic = "force-dynamic";

export default async function EditMaterialPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const canEditCommercial = hasRole(session, MASTER_DATA_ROLES);
  const canViewCost = hasRole(session, COST_ROLES);
  const { id } = await params;
  const { error } = await searchParams;

  let material: MaterialMaster | null = null;
  let locations: StockLocation[] = [];
  let locationMinimums: MaterialLocationMinimumList["items"] = [];
  let loadError: string | null = null;
  if (!isMaterialId(id)) {
    loadError = "Material not found.";
  } else {
    try {
      const [materialRow, locationResponse, minimumResponse] =
        await Promise.all([
          apiGet<MaterialMaster>(
            `/v1/materials/${encodeURIComponent(id)}`,
            session.phone,
          ),
          apiGet<StockLocationList>(
            "/v1/stock-locations?include_inactive=true",
            session.phone,
          ),
          apiGet<MaterialLocationMinimumList>(
            `/v1/materials/${encodeURIComponent(id)}/location-minimums`,
            session.phone,
          ),
        ]);
      material = materialRow;
      locations = locationResponse.items;
      locationMinimums = minimumResponse.items;
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        loadError = "Material not found.";
      } else {
        loadError =
          err instanceof Error ? err.message : "The material could not load.";
      }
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

  let transactions: MaterialTransaction[] = [];
  let materialisedBalances: InventoryBalance[] = [];
  let holds: InventoryHold[] = [];
  let lifecycleWarning: string | null = null;
  try {
    const [txnResponse, balanceResponse, holdResponse] = await Promise.all([
      apiGet<MaterialTransactionList>(
        `/v1/inventory/transactions?material_id=${material.id}&limit=200`,
        session.phone,
      ),
      apiGet<InventoryBalanceList>(
        `/v1/inventory/balances?material_id=${material.id}&include_zero=false`,
        session.phone,
      ),
      apiGet<InventoryHoldList>(
        `/v1/inventory/holds?status=active&material_id=${material.id}`,
        session.phone,
      ),
    ]);
    transactions = txnResponse.items;
    materialisedBalances = balanceResponse.items;
    holds = holdResponse.items;
  } catch (err) {
    lifecycleWarning =
      err instanceof Error
        ? err.message
        : "Stock lifecycle information could not load.";
  }
  const locks = computeMaterialLocks({
    transactions,
    materialisedBalances,
    activeHolds: holds,
  });
  const summary = computeLifecycleSummary({
    transactions,
    balances: materialisedBalances,
    holds,
  });

  return (
    <>
      <PageHeader
        title={`Edit ${material.name}`}
        subtitle={`${material.code} · Code cannot change after creation.`}
        meta={
          <>
            <Link
              className="inline-link"
              href={`/inventory/materials/${material.id}`}
            >
              View material
            </Link>
            <Link className="inline-link" href="/inventory/materials">
              Back to materials
            </Link>
          </>
        }
      />

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}
      {lifecycleWarning ? (
        <div className="banner banner-warn" role="status">
          {lifecycleWarning} Save may still be rejected by the server guards.
        </div>
      ) : null}

      <Panel
        title="Stock summary"
        aside={<span className="panel-aside">Lifecycle guardrails</span>}
      >
        <dl className="kv two-col">
          <div>
            <dt>On-hand total</dt>
            <dd className="mono">
              {summary.onHandTotal} {material.unit}
            </dd>
          </div>
          <div>
            <dt>Pending proposals</dt>
            <dd>{summary.pendingCount}</dd>
          </div>
          <div>
            <dt>Active holds</dt>
            <dd>{summary.activeHoldCount}</dd>
          </div>
          <div>
            <dt>Last movement</dt>
            <dd>{formatDateTime(summary.lastMovementAt)}</dd>
          </div>
        </dl>
      </Panel>

      <Panel title="Material details">
        <MaterialForm
          action={updateMaterialAction}
          material={material}
          locations={locations}
          locationMinimums={locationMinimums}
          idPrefix={material.id}
          canEditCommercial={canEditCommercial}
          canViewCost={canViewCost}
          mode="edit"
          submitLabel="Save changes"
          unitLocked={locks.unitLocked}
          serialisedLocked={locks.serialisedLocked}
        />
      </Panel>
    </>
  );
}

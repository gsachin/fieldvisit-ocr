import Link from "next/link";

import { CycleCountCreateForm } from "@/components/CycleCountCreateForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import type {
  MaterialMaster,
  MaterialMasterList,
  StockCountSession,
  StockLocation,
  StockLocationList,
} from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function NewCycleCountPage({
  searchParams,
}: {
  searchParams: Promise<{ previous?: string }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const params = await searchParams;
  const previousId = (params.previous ?? "").trim();

  let locations: StockLocation[] = [];
  let locationsError: string | null = null;
  try {
    const response = await apiGet<StockLocationList>(
      "/v1/stock-locations",
      session.phone,
    );
    locations = response.items.filter((location) => location.active);
  } catch (err) {
    locationsError =
      err instanceof Error ? err.message : "Stock locations could not load.";
  }

  let materials: MaterialMaster[] = [];
  let materialsError: string | null = null;
  try {
    const response = await apiGet<MaterialMasterList>(
      "/v1/materials?limit=200",
      session.phone,
    );
    materials = response.items.filter((material) => material.active);
  } catch (err) {
    materialsError =
      err instanceof Error ? err.message : "Materials could not load.";
  }

  let previous: StockCountSession | null = null;
  let previousError: string | null = null;
  if (previousId) {
    try {
      previous = await apiGet<StockCountSession>(
        `/v1/inventory/counts/${encodeURIComponent(previousId)}`,
        session.phone,
      );
    } catch (err) {
      previousError =
        err instanceof Error
          ? err.message
          : "The previous count could not load.";
    }
  }

  return (
    <>
      <PageHeader
        title="New cycle count"
        subtitle="Choose one location and scope, then start counting. Expected stock is snapshotted at start and variances become proposed adjustments."
        meta={
          <>
            <Link className="inline-link" href="/inventory/cycle-counts">
              Cycle counts
            </Link>
            <Link className="inline-link" href="/inventory">
              Inventory
            </Link>
          </>
        }
      />

      {locationsError ? (
        <div className="banner banner-error" role="alert">
          {locationsError}
        </div>
      ) : null}
      {materialsError ? (
        <div className="banner banner-warn" role="status">
          {materialsError}
        </div>
      ) : null}
      {previousError ? (
        <div className="banner banner-error" role="alert">
          {previousError}
        </div>
      ) : null}

      <Panel
        title="Count setup"
        aside={
          <span className="panel-aside">
            Inventory roles only · active location and materials
          </span>
        }
      >
        <CycleCountCreateForm
          locations={locations}
          materials={materials}
          previous={previous}
        />
      </Panel>
    </>
  );
}

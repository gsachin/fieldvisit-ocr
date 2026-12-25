import Link from "next/link";

import { MaterialForm } from "@/components/MaterialForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import {
  COST_ROLES,
  INVENTORY_ROLES,
  MASTER_DATA_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import type { StockLocation, StockLocationList } from "@/domain/types";

import { createMaterialAction } from "../actions";

export const metadata = { title: "New material" };

export const dynamic = "force-dynamic";

export default async function NewMaterialPage() {
  const session = await requireRole(INVENTORY_ROLES);
  const canEditCommercial = hasRole(session, MASTER_DATA_ROLES);
  const canViewCost = hasRole(session, COST_ROLES);

  let locations: StockLocation[] = [];
  let loadError: string | null = null;
  try {
    const response = await apiGet<StockLocationList>(
      "/v1/stock-locations?include_inactive=true",
      session.phone,
    );
    locations = response.items;
  } catch (err) {
    loadError =
      err instanceof Error
        ? err.message
        : "Stock locations could not load. You can still create a material without a default location.";
  }

  return (
    <>
      <PageHeader
        title="Add material"
        subtitle="Create a new part master record. Code is immutable after creation."
        meta={
          <Link className="inline-link" href="/inventory/materials">
            Back to materials
          </Link>
        }
      />

      {loadError ? (
        <div className="banner banner-warn" role="status">
          {loadError}
        </div>
      ) : null}

      <Panel title="Material details">
        <MaterialForm
          action={createMaterialAction}
          locations={locations}
          idPrefix="new-material"
          canEditCommercial={canEditCommercial}
          canViewCost={canViewCost}
          mode="create"
          submitLabel="Create material"
        />
      </Panel>
    </>
  );
}

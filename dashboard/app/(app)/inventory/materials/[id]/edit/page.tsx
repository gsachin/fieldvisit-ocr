import Link from "next/link";

import { MaterialFormFields } from "@/components/MaterialFormFields";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import {
  INVENTORY_ROLES,
  MASTER_DATA_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import type {
  MaterialMaster,
  MaterialMasterList,
  StockLocation,
  StockLocationList,
} from "@/domain/types";

import { updateMaterialAction } from "../../actions";

export const dynamic = "force-dynamic";

export default async function EditMaterialPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const canEditCommercial = hasRole(session, MASTER_DATA_ROLES);
  const { id } = await params;

  let material: MaterialMaster | null = null;
  let locations: StockLocation[] = [];
  let loadError: string | null = null;
  try {
    const [materialResponse, locationResponse] = await Promise.all([
      apiGet<MaterialMasterList>(
        "/v1/materials?limit=200&include_inactive=true",
        session.phone,
      ),
      apiGet<StockLocationList>(
        "/v1/stock-locations?include_inactive=true",
        session.phone,
      ),
    ]);
    material =
      materialResponse.items.find((item) => item.id === id) ?? null;
    locations = locationResponse.items;
    if (!material) {
      loadError = "Material not found.";
    }
  } catch (err) {
    loadError =
      err instanceof Error ? err.message : "The material could not load.";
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

      <Panel title="Material details">
        <form action={updateMaterialAction}>
          <input type="hidden" name="materialId" value={material.id} />
          <input
            type="hidden"
            name="original_default_location_id"
            value={material.default_location_id ?? ""}
          />
          <MaterialFormFields
            material={material}
            locations={locations}
            idPrefix={material.id}
            canEditCommercial={canEditCommercial}
          />
          <button className="btn btn-primary" type="submit">
            Save changes
          </button>
        </form>
      </Panel>
    </>
  );
}

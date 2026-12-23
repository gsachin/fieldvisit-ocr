import Link from "next/link";

import { TransferWizard } from "@/components/TransferWizard";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import {
  INVENTORY_ROLES,
  TRANSFER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import { formatDateTime } from "@/lib/format";
import type {
  AvailabilityList,
  MaterialMasterList,
  StockLocationList,
} from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function NewTransferPage() {
  const session = await requireRole(INVENTORY_ROLES);
  const canTransfer = hasRole(session, TRANSFER_ROLES);

  let locationsError: string | null = null;
  let materialsError: string | null = null;
  let locations: StockLocationList["items"] = [];
  let materials: MaterialMasterList["items"] = [];
  let availability: AvailabilityList["items"] = [];
  try {
    const [locationRes, materialRes, availabilityRes] = await Promise.all([
      apiGet<StockLocationList>("/v1/stock-locations", session.phone),
      apiGet<MaterialMasterList>("/v1/materials?limit=200", session.phone),
      apiGet<AvailabilityList>(
        "/v1/inventory/availability?limit=500&include_inactive=false",
        session.phone,
      ),
    ]);
    locations = locationRes.items.filter((location) => location.active);
    materials = materialRes.items;
    availability = availabilityRes.items;
  } catch (err) {
    locationsError =
      err instanceof Error ? err.message : "Transfer reference data could not load.";
  }
  if (locations.length === 0 && !locationsError) {
    locationsError = "No active stock locations are available.";
  }
  if (materials.length === 0 && !materialsError) {
    materialsError = "No active materials are available.";
  }
  return (
    <>
      <div className="crumb">
        <Link href="/inventory/transfers">Transfers</Link>
        <span aria-hidden="true">/</span>
        <span>New transfer</span>
      </div>
      <PageHeader
        title="New stock transfer"
        subtitle="Move stock between active stores, vans and engineer kits. Dispatch reduces the source immediately and records the quantity in transit until it is received or cancelled."
        meta={
          <Link className="inline-link" href="/inventory/transfers">
            All transfers
          </Link>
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

      {!canTransfer ? (
        <div className="callout callout-warn" role="status">
          <strong>Transfer dispatch is restricted</strong>
          <p>
            Only inventory users or system admins can dispatch, receive or
            cancel stock transfers.
          </p>
        </div>
      ) : (
        <Panel
          title="Transfer lines"
          aside={<span className="panel-aside">Source → destination → lines</span>}
        >
          <TransferWizard
            locations={locations}
            materials={materials}
            availability={availability}
            previewAsOf={formatDateTime(new Date().toISOString())}
          />
        </Panel>
      )}
    </>
  );
}

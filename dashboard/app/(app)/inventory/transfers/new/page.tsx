import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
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
import type { StockLocationList } from "@/domain/types";

export const metadata = { title: "New transfer" };

export const dynamic = "force-dynamic";

export default async function NewTransferPage() {
  const session = await requireRole(INVENTORY_ROLES);
  const canTransfer = hasRole(session, TRANSFER_ROLES);

  let locationsError: string | null = null;
  let noActiveLocations = false;
  let locations: StockLocationList["items"] = [];
  // IU-043: roles that cannot dispatch never trigger reference-data loads.
  if (canTransfer) {
    try {
      const locationRes = await apiGet<StockLocationList>(
        "/v1/stock-locations",
        session.phone,
      );
      locations = locationRes.items.filter((location) => location.active);
    } catch {
      locationsError =
        "Stock locations could not load. Check your connection and try again.";
    }
    if (locations.length === 0 && !locationsError) {
      noActiveLocations = true;
      locationsError = "No active stock locations are available.";
    }
  }
  return (
    <>
      <Breadcrumbs
        route="/inventory/transfers/new"
        roles={session.roles}
        currentLabel="New transfer"
      />
      <PageHeader
        title={canTransfer ? "New stock transfer" : "Transfer dispatch restricted"}
        subtitle={
          canTransfer
            ? "Move stock between active stores, vans and engineer kits. Dispatch reduces the source immediately and records the quantity in transit until it is received or cancelled."
            : "Only inventory users or system admins can dispatch, receive or cancel stock transfers. Use the transfers list to review existing records."
        }
      />

      {locationsError ? (
        <div className="banner banner-error" role="alert">
          <p>{locationsError}</p>
          {noActiveLocations ? (
            <Link className="btn" href="/inventory/locations">
              Add or activate a stock location
            </Link>
          ) : null}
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
      ) : locationsError ? null : (
        <Panel
          title="Transfer details"
          aside={<span className="panel-aside">Source → destination → lines</span>}
        >
          <TransferWizard
            locations={locations}
            previewAsOf={formatDateTime(new Date().toISOString())}
          />
        </Panel>
      )}
    </>
  );
}

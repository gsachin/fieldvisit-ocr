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
import type { StockLocationList } from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function NewTransferPage() {
  const session = await requireRole(INVENTORY_ROLES);
  const canTransfer = hasRole(session, TRANSFER_ROLES);

  let locationsError: string | null = null;
  let locations: StockLocationList["items"] = [];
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
    locationsError = "No active stock locations are available.";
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
            previewAsOf={formatDateTime(new Date().toISOString())}
          />
        </Panel>
      )}
    </>
  );
}

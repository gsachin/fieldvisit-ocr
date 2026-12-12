import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import { formatDateTime, relativeAge, statusLabel } from "@/lib/format";
import type {
  InventoryBalance,
  InventoryBalanceList,
  MaterialTransaction,
  MaterialTransactionList,
} from "@/domain/types";

const DECIDED: Record<string, string> = {
  approve: "approved",
  reject: "rejected",
};

export const dynamic = "force-dynamic";

export default async function InventoryPage({
  searchParams,
}: {
  searchParams: Promise<{ decided?: string; error?: string }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const params = await searchParams;

  let pending: MaterialTransaction[] = [];
  let balances: InventoryBalance[] = [];
  let error: string | null = null;
  try {
    const [transactions, stock] = await Promise.all([
      apiGet<MaterialTransactionList>(
        "/v1/inventory/transactions?status=proposed&limit=100",
        session.phone,
      ),
      apiGet<InventoryBalanceList>("/v1/inventory/balances", session.phone),
    ]);
    pending = transactions.items;
    balances = stock.items;
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The inventory ledger could not load.";
  }

  return (
    <>
      <PageHeader
        title="Inventory"
        subtitle="Material movements waiting for approval and the current stock ledger."
        meta={
          <>
            <Link className="inline-link" href="/inventory/locations">
              Locations
            </Link>
            <span>{pending.length}</span>
            <span className="meta-label">pending</span>
          </>
        }
      />

      {params.decided && DECIDED[params.decided] ? (
        <div className="banner banner-ok" role="status">
          Material movement {DECIDED[params.decided]}.
        </div>
      ) : null}
      {params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
        </div>
      ) : null}
      {error ? (
        <div className="banner banner-error" role="alert">
          {error}{" "}
          <Link className="inline-link" href="/inventory">
            Retry
          </Link>
        </div>
      ) : null}

      <Panel
        title="Pending material movements"
        aside={<span className="panel-aside">Stock changes only after approval</span>}
      >
        {pending.length === 0 ? (
          <EmptyState
            title="No material movements waiting"
            body="Materials proposed from a field visit appear here for the inventory team."
          />
        ) : (
          <div className="queue inventory-queue">
            <div className="queue-head" aria-hidden="true">
              <span>Material</span>
              <span>Ticket</span>
              <span>Movement</span>
              <span>Submitted by</span>
              <span>Age</span>
              <span>Status</span>
            </div>
            {pending.map((item) => (
              <Link
                key={item.id}
                href={`/inventory/${item.id}`}
                className="queue-row"
              >
                <span className="queue-centre">
                  <span className="queue-title">
                    {item.material_name ?? item.material_code ?? "Material"}
                  </span>
                  <span className="queue-sub">
                    {item.material_code ?? "—"}
                    {item.stock_location ? ` · ${item.stock_location}` : ""}
                  </span>
                </span>
                <span className="queue-person">
                  {item.ticket_code ?? "No ticket"}
                </span>
                <span className="queue-person">
                  {statusLabel(item.transaction_type)} {item.quantity} {item.unit}
                </span>
                <span className="queue-person">
                  {item.submitted_by_name ?? "Unknown"}
                </span>
                <span className="queue-age">
                  {relativeAge(item.created_at)}
                </span>
                <span className="queue-status">
                  <StatusPill status={item.status} />
                </span>
              </Link>
            ))}
          </div>
        )}
      </Panel>

      <Panel
        title="Stock on hand"
        aside={<span className="panel-aside">Approved ledger totals</span>}
      >
        {balances.length === 0 ? (
          <p className="muted">No approved stock movements yet.</p>
        ) : (
          <div className="ledger">
            <div className="ledger-head" aria-hidden="true">
              <span>Material</span>
              <span>Location</span>
              <span>On hand</span>
              <span>Proposed</span>
              <span>Last movement</span>
            </div>
            {balances.map((item) => (
              <div
                className="ledger-row"
                key={`${item.material_id}-${item.stock_location}`}
              >
                <span>
                  <span className="queue-title">{item.material_name}</span>
                  <span className="queue-sub">{item.material_code}</span>
                </span>
                <span>{item.stock_location}</span>
                <span className="mono">
                  {item.on_hand} {item.unit}
                </span>
                <span className="mono">
                  {item.proposed > 0 ? "+" : ""}
                  {item.proposed}
                </span>
                <span>{formatDateTime(item.last_activity_at)}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}

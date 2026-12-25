import Link from "next/link";

import { AuditHistory } from "@/components/AuditHistory";
import { CycleCountSheet } from "@/components/CycleCountSheet";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import { formatDateTime } from "@/lib/format";
import { countStatusLabel } from "@/lib/cycle-counts";
import { isLedgerCursor } from "@/lib/inventory-ledger";
import type { AuditEventList, StockCountSession } from "@/domain/types";

export const metadata = { title: "Cycle count" };

export const dynamic = "force-dynamic";

export default async function CycleCountDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ history_cursor?: string }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const { id } = await params;
  const { history_cursor } = await searchParams;

  let count: StockCountSession | null = null;
  let error: string | null = null;
  try {
    count = await apiGet<StockCountSession>(
      `/v1/inventory/counts/${encodeURIComponent(id)}`,
      session.phone,
    );
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The cycle count could not load.";
  }

  if (!count) {
    return (
      <>
        <PageHeader title="Cycle count" subtitle="Cycle count session" />
        <div className="banner banner-error" role="alert">
          {error ?? "The cycle count could not be found."}{" "}
          <Link className="inline-link" href="/inventory/cycle-counts">
            Back to cycle counts
          </Link>
        </div>
      </>
    );
  }

  let auditHistory: AuditEventList = { items: [], next_cursor: null };
  let auditHistoryError: string | null = null;
  const historyCursor = isLedgerCursor(history_cursor) ? history_cursor : "";
  {
    const query = new URLSearchParams({ limit: "50" });
    if (historyCursor) query.set("cursor", historyCursor);
    try {
      auditHistory = await apiGet<AuditEventList>(
        `/v1/audit/entities/stock_count_session/${count.id}?${query.toString()}`,
        session.phone,
      );
    } catch (err) {
      auditHistoryError =
        err instanceof Error ? err.message : "Count history could not load.";
    }
  }

  return (
    <>
      <PageHeader
        title={`Cycle count ${count.code}`}
        subtitle={`${count.location_code ?? "Location"} · ${
          count.location_name ?? ""
        } · ${countStatusLabel(count.status)}${
          count.blind_count ? " · blind count" : " · expected visible"
        }`}
        meta={
          <>
            <Link className="inline-link" href="/inventory/cycle-counts">
              Cycle counts
            </Link>
            <Link className="inline-link" href="/inventory">
              Inventory
            </Link>
            <Link className="inline-link" href="/inventory/locations">
              Locations
            </Link>
            <span>Created {formatDateTime(count.created_at)}</span>
          </>
        }
      />
      <CycleCountSheet
        initial={count}
        canAdminClose={session.roles.includes("system_admin")}
      />

      <Panel
        title="History"
        aside={
          <span className="panel-aside">
            Started, variance proposals, submission and closure events
          </span>
        }
      >
        {auditHistoryError ? (
          <div className="banner banner-error" role="alert">
            {auditHistoryError}{" "}
            <Link
              className="inline-link"
              href={`/inventory/cycle-counts/${count.id}`}
            >
              Retry
            </Link>
          </div>
        ) : null}
        {!auditHistoryError && auditHistory.items.length === 0 ? (
          <EmptyState
            title="No history yet"
            body="Start, save, variance and closure events for this cycle count will appear here."
          />
        ) : null}
        {auditHistory.items.length > 0 ? (
          <>
            <AuditHistory
              events={auditHistory.items}
              canOpenTicket={false}
              showEntityLink={false}
            />
            {historyCursor || auditHistory.next_cursor ? (
              <div className="audit-history-pager">
                <span className="muted">
                  {auditHistory.items.length} event
                  {auditHistory.items.length === 1 ? "" : "s"} shown
                  {historyCursor ? " · older page" : ""}
                </span>
                <div className="decision-actions">
                  {historyCursor ? (
                    <Link
                      className="btn"
                      href={`/inventory/cycle-counts/${count.id}`}
                    >
                      Newest first
                    </Link>
                  ) : null}
                  {auditHistory.next_cursor ? (
                    <Link
                      className="btn"
                      href={`/inventory/cycle-counts/${count.id}?history_cursor=${encodeURIComponent(
                        auditHistory.next_cursor,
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
    </>
  );
}

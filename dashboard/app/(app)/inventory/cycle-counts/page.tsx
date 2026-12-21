import Link from "next/link";

import { StatusPill } from "@/components/StatusPill";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import { formatDateTime } from "@/lib/format";
import {
  COUNT_STATUS_OPTIONS,
  buildCountsHref,
  countProgressLabel,
  countScopeLabel,
  countStatusLabel,
  parseCountListFilters,
} from "@/lib/cycle-counts";
import type {
  StockCountSession,
  StockCountSessionList,
  StockLocationList,
} from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function CycleCountsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    location_id?: string;
    cursor?: string;
  }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const params = await searchParams;
  const parsed = parseCountListFilters(params);

  let result: StockCountSessionList = { items: [], next_cursor: null };
  let error: string | null = parsed.error;
  if (!parsed.error) {
    try {
      result = await apiGet<StockCountSessionList>(
        `/v1/inventory/counts?${parsed.query}`,
        session.phone,
      );
    } catch (err) {
      error =
        err instanceof Error ? err.message : "Cycle counts could not load.";
    }
  }

  let locations: { id: string; code: string; name: string; active: boolean }[] =
    [];
  try {
    const response = await apiGet<StockLocationList>(
      "/v1/stock-locations?include_inactive=true",
      session.phone,
    );
    locations = response.items;
  } catch {
    locations = [];
  }

  const items: StockCountSession[] = result.items;
  const clearHref = "/inventory/cycle-counts";

  return (
    <>
      <PageHeader
        title="Cycle counts"
        subtitle="Physical stock counts create proposed variance adjustments for second-person approval — stock never posts directly from a count."
        meta={
          <>
            <Link className="btn btn-primary" href="/inventory/cycle-counts/new">
              New count
            </Link>
            <Link className="inline-link" href="/inventory">
              Inventory
            </Link>
            <Link className="inline-link" href="/inventory/locations">
              Locations
            </Link>
          </>
        }
      />

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}{" "}
          <Link className="inline-link" href={clearHref}>
            Reset filters
          </Link>
        </div>
      ) : null}

      <Panel
        title="Count sessions"
        aside={
          <span className="panel-aside">
            {items.length} shown · newest first
          </span>
        }
      >
        <form
          className="ledger-filters"
          action="/inventory/cycle-counts"
          method="get"
        >
          <div className="field">
            <label htmlFor="count-status-filter">Status</label>
            <select
              id="count-status-filter"
              name="status"
              defaultValue={parsed.filters.status}
            >
              {COUNT_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="count-location-filter">Location</label>
            <select
              id="count-location-filter"
              name="location_id"
              defaultValue={parsed.filters.location_id}
            >
              <option value="">All locations</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.code} · {location.name}
                  {location.active ? "" : " (inactive)"}
                </option>
              ))}
            </select>
          </div>
          <div className="ledger-actions">
            <button className="btn btn-primary" type="submit">
              Apply filters
            </button>
            {parsed.filters.status || parsed.filters.location_id ? (
              <Link className="btn" href={clearHref}>
                Clear
              </Link>
            ) : null}
          </div>
        </form>

        {items.length === 0 && !error ? (
          <EmptyState
            title="No cycle counts yet"
            body="Start a count for a store, van or engineer kit to compare physical stock with the system balance. Differences become proposed adjustments."
          />
        ) : items.length > 0 ? (
          <div className="audit-table-wrap">
            <table className="audit-table count-list-table">
              <caption className="sr-only">
                Cycle count sessions with status, location, progress and linked
                variance adjustments
              </caption>
              <thead>
                <tr>
                  <th scope="col">Count</th>
                  <th scope="col">Location</th>
                  <th scope="col">Progress</th>
                  <th scope="col">Variances</th>
                  <th scope="col">Adjustments</th>
                  <th scope="col">Status</th>
                  <th scope="col">Created / submitted</th>
                  <th scope="col">Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link
                        className="table-title inline-link"
                        href={`/inventory/cycle-counts/${item.id}`}
                      >
                        {item.code}
                      </Link>
                      <span className="queue-sub">
                        {countScopeLabel(item.scope)}
                        {item.blind_count ? " · blind" : " · visible expected"}
                      </span>
                      {item.previous_count_id ? (
                        <span className="queue-sub">
                          Recount of{" "}
                          <Link
                            className="inline-link"
                            href={`/inventory/cycle-counts/${item.previous_count_id}`}
                          >
                            previous count
                          </Link>
                        </span>
                      ) : null}
                    </td>
                    <td>
                      {item.location_code ?? "—"}
                      <span className="queue-sub">
                        {item.location_name ?? ""}
                      </span>
                    </td>
                    <td>{countProgressLabel(item)}</td>
                    <td>
                      {item.status === "draft" || item.status === "in_progress"
                        ? item.blind_count
                          ? "Hidden (blind)"
                          : `${item.variance_count}`
                        : item.variance_count}
                      <span className="queue-sub">
                        {item.match_count} match
                      </span>
                    </td>
                    <td>
                      {item.adjustment_count} total
                      <span className="queue-sub">
                        {item.pending_adjustment_count} pending ·{" "}
                        {item.approved_adjustment_count} approved ·{" "}
                        {item.rejected_adjustment_count} rejected
                      </span>
                    </td>
                    <td>
                      <StatusPill
                        status={
                          item.status === "closed"
                            ? "approved"
                            : item.status === "closed_with_rejections" ||
                                item.status === "cancelled"
                              ? "rejected"
                              : item.status === "submitted" ||
                                  item.status === "in_progress"
                                ? "pending"
                                : "neutral"
                        }
                        label={countStatusLabel(item.status)}
                      />
                    </td>
                    <td>
                      {formatDateTime(item.created_at)}
                      <span className="queue-sub">
                        {item.submitted_at
                          ? `Submitted ${formatDateTime(item.submitted_at)}`
                          : "Not submitted"}
                      </span>
                    </td>
                    <td>
                      <Link
                        className="btn"
                        href={`/inventory/cycle-counts/${item.id}`}
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {result.next_cursor || parsed.filters.cursor ? (
          <div className="ledger-pager">
            <span className="muted">{items.length} count sessions shown</span>
            <div className="decision-actions">
              {parsed.filters.cursor ? (
                <Link
                  className="btn"
                  href={buildCountsHref({
                    status: parsed.filters.status,
                    locationId: parsed.filters.location_id,
                  })}
                >
                  First page
                </Link>
              ) : null}
              {result.next_cursor ? (
                <Link
                  className="btn"
                  href={buildCountsHref({
                    status: parsed.filters.status,
                    locationId: parsed.filters.location_id,
                    cursor: result.next_cursor,
                  })}
                >
                  More counts
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </Panel>
    </>
  );
}

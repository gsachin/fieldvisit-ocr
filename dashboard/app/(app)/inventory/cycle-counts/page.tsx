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
  countListHasFilters,
  countListMatchLabel,
  countListVarianceLabel,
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

export const metadata = { title: "Cycle counts" };

export const dynamic = "force-dynamic";

export default async function CycleCountsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    location_id?: string;
    q?: string;
    date_from?: string;
    date_to?: string;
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
  let locationsError: string | null = null;
  try {
    const response = await apiGet<StockLocationList>(
      "/v1/stock-locations?include_inactive=true",
      session.phone,
    );
    locations = response.items;
  } catch (err) {
    locations = [];
    locationsError =
      err instanceof Error
        ? err.message
        : "Location filter options could not load.";
  }

  const items: StockCountSession[] = result.items;
  const clearHref = "/inventory/cycle-counts";
  const hasFilters = countListHasFilters(parsed.filters);
  const retryHref = buildCountsHref({
    status: parsed.filters.status,
    locationId: parsed.filters.location_id,
    q: parsed.filters.q,
    dateFrom: parsed.filters.date_from,
    dateTo: parsed.filters.date_to,
  });

  return (
    <>
      <PageHeader
        title="Cycle counts"
        subtitle="Physical stock counts create proposed variance adjustments — another inventory user must approve them; stock never posts directly from a count."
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

      <section
        className="callout count-glossary"
        aria-labelledby="count-glossary-title"
      >
        <h2 id="count-glossary-title" className="count-glossary-title">
          How cycle counts work
        </h2>
        <ul className="plain-list">
          <li>
            <strong>Variance adjustment</strong> — the difference between
            physically counted stock and expected system stock. It becomes a
            proposed adjustment when the count is submitted.
          </li>
          <li>
            <strong>Another inventory user must approve</strong> — the
            submitter cannot approve their own variance adjustments; a second
            inventory user or system admin approves or rejects each one before
            stock changes.
          </li>
          <li>
            <strong>Blind count</strong> — hides expected quantities and
            variances from the counter until submit. <em>Visible expected</em>{" "}
            shows expected stock and live variances during counting; only a
            system administrator can turn blind count off. Count rows labelled{" "}
            <strong>blind</strong> hide expected stock; rows labelled{" "}
            <strong>visible expected</strong> show it to the counter.
          </li>
          <li>
            <strong>Adjustments column</strong> — appears after submission;
            draft and in-progress counts have no adjustments yet.
          </li>
        </ul>
      </section>

      <Panel
        title="Count sessions"
        aside={
          <span className="panel-aside">
            {items.length} shown
            {hasFilters ? " · filtered" : ""} · newest first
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
          <div className="field">
            <label htmlFor="count-code-filter">Count code</label>
            <input
              id="count-code-filter"
              name="q"
              type="search"
              maxLength={100}
              defaultValue={parsed.filters.q}
              placeholder="e.g. CNT-2026"
            />
          </div>
          <div className="field">
            <label htmlFor="count-from-filter">Created from</label>
            <input
              id="count-from-filter"
              name="date_from"
              type="date"
              defaultValue={parsed.filters.date_from}
            />
          </div>
          <div className="field">
            <label htmlFor="count-to-filter">Created to</label>
            <input
              id="count-to-filter"
              name="date_to"
              type="date"
              defaultValue={parsed.filters.date_to}
            />
          </div>
          <div className="ledger-actions">
            <button className="btn btn-primary" type="submit">
              Apply filters
            </button>
            {hasFilters ? (
              <Link className="btn" href={clearHref}>
                Clear
              </Link>
            ) : null}
          </div>
        </form>

        {locationsError ? (
          <div className="banner banner-warn" role="status">
            {locationsError} Location filter shows only &ldquo;All
            locations&rdquo;.{" "}
            <Link className="inline-link" href={retryHref}>
              Retry
            </Link>
          </div>
        ) : null}

        {items.length === 0 && !error ? (
          <EmptyState
            title={
              hasFilters
                ? "No cycle counts match these filters"
                : "No cycle counts yet"
            }
            body={
              hasFilters
                ? "No count sessions match the selected status, location, count code or date range. Clear the filters or start a new count."
                : "Start a count for a store, van or engineer kit to compare physical stock with the system balance. Differences become proposed adjustments."
            }
            action={
              hasFilters ? (
                <div className="decision-actions">
                  <Link className="btn" href={clearHref}>
                    Clear filters
                  </Link>
                  <Link
                    className="btn btn-primary"
                    href="/inventory/cycle-counts/new"
                  >
                    New count
                  </Link>
                </div>
              ) : (
                <Link
                  className="btn btn-primary"
                  href="/inventory/cycle-counts/new"
                >
                  New count
                </Link>
              )
            }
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
                      {countListVarianceLabel(item)}
                      <span className="queue-sub">
                        {countListMatchLabel(item)}
                      </span>
                    </td>
                    <td>
                      {item.status === "draft" || item.status === "in_progress" ? (
                        <>
                          <span className="muted">—</span>
                          <span className="queue-sub">Not submitted yet</span>
                        </>
                      ) : item.adjustment_count === 0 ? (
                        <>
                          <span className="muted">No adjustments</span>
                          <span className="queue-sub">
                            Submitted count · no variances
                          </span>
                        </>
                      ) : (
                        <>
                          {item.adjustment_count} total
                          <span className="queue-sub">
                            {item.pending_adjustment_count} pending ·{" "}
                            {item.approved_adjustment_count} approved ·{" "}
                            {item.rejected_adjustment_count} rejected
                          </span>
                        </>
                      )}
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
                    q: parsed.filters.q,
                    dateFrom: parsed.filters.date_from,
                    dateTo: parsed.filters.date_to,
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
                    q: parsed.filters.q,
                    dateFrom: parsed.filters.date_from,
                    dateTo: parsed.filters.date_to,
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

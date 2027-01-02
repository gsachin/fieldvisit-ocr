import Link from "next/link";

import { ReportFilters } from "@/components/ReportFilters";
import { StatusPill } from "@/components/StatusPill";
import { TeamReportAccordion } from "@/components/TeamReportAccordion";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import {
  CENTRE_ROLES,
  INVENTORY_ROLES,
  REPORT_VIEW_ROLES,
  TICKET_APPROVER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import {
  formatDateTime,
  statusLabel,
  utcTimestampTitle,
} from "@/lib/format";
import {
  canonicalDistrict,
  filtersWithoutDates,
  formatQuantity,
  isInventoryOnlyReportViewer,
  materialUnitSummary,
  parseReportSearchParams,
  parseTeamOpenState,
  reportActiveFilterChips,
  reportApiQuery,
  reportDatePresets,
  reportExportHref,
  reportHref,
  reportPageSummary,
  reportQueryFields,
  reportScopeInfo,
  reportScopeStatement,
  reportTabHref,
  validateReportFilterOptions,
  visitStatusSummary,
} from "@/lib/reports";
import { movementTypeLabel } from "@/lib/stock-movement";
import type {
  MaterialReportPage,
  ReportFilterOptions,
  TeamReportPage,
  VisitReportPage,
} from "@/domain/types";

export const metadata = { title: "Reports" };

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const session = await requireRole(REPORT_VIEW_ROLES);
  const params = await searchParams;
  const base = parseReportSearchParams(params.tab, params);
  const tab = base.tab;
  const canOpenTickets = hasRole(session, TICKET_APPROVER_ROLES);
  const canOpenInventory = hasRole(session, INVENTORY_ROLES);
  const canOpenCentres = hasRole(session, CENTRE_ROLES);
  const inventoryOnlyViewer = isInventoryOnlyReportViewer(session.roles);

  let options: ReportFilterOptions | null = null;
  try {
    options = await apiGet<ReportFilterOptions>(
      "/v1/reports/options",
      session.phone,
    );
  } catch {
    options = null;
  }

  const values: Record<string, string> = { ...base.values };
  if (options && values.district) {
    values.district = canonicalDistrict(values.district, options);
  }
  const errors: Record<string, string> = { ...base.errors };
  if (options) {
    const optionErrors = validateReportFilterOptions(tab, values, options);
    for (const [key, message] of Object.entries(optionErrors)) {
      if (!(key in errors)) errors[key] = message;
    }
  }
  const dateRangeError = base.dateRangeError;
  const hasErrors =
    Object.keys(errors).length > 0 || Boolean(dateRangeError);

  const isTeams = tab === "teams";
  const teamOpenState = isTeams ? parseTeamOpenState(params) : null;
  const validFilters: Record<string, string> = {};
  if (!hasErrors) {
    for (const key of reportQueryFields(tab)) {
      const value = values[key]?.trim();
      if (value) validFilters[key] = value;
    }
  }

  const activeChips = reportActiveFilterChips(
    tab,
    validFilters,
    options,
    isTeams ? teamOpenState : undefined,
  );
  const presets = isTeams ? [] : reportDatePresets(tab, validFilters);
  const clearAllHref = reportHref(
    tab,
    {},
    isTeams ? { openState: teamOpenState } : {},
  );
  const exportHrefs = hasErrors
    ? null
    : {
        csv: reportExportHref(tab, validFilters, "csv"),
        json: reportExportHref(tab, validFilters, "json"),
      };

  let data: VisitReportPage | MaterialReportPage | TeamReportPage | null =
    null;
  let loadError: string | null = null;
  if (!hasErrors) {
    try {
      const query = reportApiQuery(tab, validFilters, {
        cursor: base.currentCursor,
      });
      if (tab === "teams") {
        data = await apiGet<TeamReportPage>(
          `/v1/reports/teams?${query}`,
          session.phone,
        );
      } else if (tab === "materials") {
        data = await apiGet<MaterialReportPage>(
          `/v1/reports/materials?${query}`,
          session.phone,
        );
      } else {
        data = await apiGet<VisitReportPage>(
          `/v1/reports/visits?${query}`,
          session.phone,
        );
      }
    } catch {
      loadError =
        "The report could not load. Check your connection or clear filters and try again.";
    }
  }

  const visits = tab === "visits" ? (data as VisitReportPage | null) : null;
  const materials =
    tab === "materials" ? (data as MaterialReportPage | null) : null;
  const teams = tab === "teams" ? (data as TeamReportPage | null) : null;
  const activeScope = visits?.scope ?? materials?.scope ?? teams?.scope;
  const scopeInfo = reportScopeInfo(tab, activeScope, session.roles);
  const inventoryOnlyVisits = tab === "visits" && inventoryOnlyViewer;
  const switchToMaterialsHref = reportTabHref("materials", validFilters);
  const items = visits?.items ?? materials?.items ?? teams?.items ?? [];
  const nextCursor = visits?.next_cursor ?? materials?.next_cursor ?? teams?.next_cursor ?? null;
  const rawTotal = visits?.total_count ?? materials?.total_count ?? teams?.total_count;
  const totalCount = typeof rawTotal === "number" ? rawTotal : null;
  const teamSort = values.sort?.trim() || "team_name";
  const teamOrder = values.order?.trim() || "asc";
  const expandedParam = (params.expanded ?? "").trim();
  const openParam = (params.open ?? "").trim();
  const initialOpen = teamOpenState;
  const teamLinkOptions = isTeams ? { openState: teamOpenState } : {};
  const loaded = data !== null && !loadError && !hasErrors;
  const page = base.page;
  const trail = base.trail;
  const pageSummary = loaded
    ? reportPageSummary(page, items.length, totalCount, isTeams ? "teams" : "rows")
    : null;
  const previousHref =
    trail.length > 0
      ? reportHref(tab, validFilters, {
          trail: trail.slice(0, -1),
          ...teamLinkOptions,
        })
      : null;
  const nextHref =
    loaded && nextCursor
      ? reportHref(tab, validFilters, {
          trail: [...trail, nextCursor],
          ...teamLinkOptions,
        })
      : null;

  const hasNonDateFilters = Object.keys(validFilters).some(
    (key) =>
      key !== "date_from" &&
      key !== "date_to" &&
      key !== "sort" &&
      key !== "order",
  );
  const hasDates = Boolean(validFilters.date_from || validFilters.date_to);
  const widenDatesHref = reportHref(
    tab,
    filtersWithoutDates(tab, validFilters),
    teamLinkOptions,
  );
  const retryHref = reportHref(tab, validFilters, {
    trail,
    ...teamLinkOptions,
  });

  const visitTotals = visitStatusSummary(visits?.status_counts);
  const unitTotals = materialUnitSummary(materials?.quantity_totals);

  // Keep filter drafts mounted when sort/order or paging trail change.
  const filterDraftValues = { ...values };
  delete filterDraftValues.sort;
  delete filterDraftValues.order;
  const filterKey = `${tab}:${JSON.stringify(
    filterDraftValues,
  )}:${JSON.stringify(errors)}:${dateRangeError ?? ""}:${options ? "1" : "0"}`;
  const inventoryVisitsBody =
    "Inventory User visits reports show only tickets you recorded yourself. Material transactions across all centres are available on the Materials tab.";

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle={
          isTeams
            ? "Teams, managers and reportees available to every authenticated user."
            : "Visits and material usage for the selected period. Date basis is the ticket/transaction creation date."
        }
        meta={
          loaded ? (
            isTeams ? (
              <>
                <span>{totalCount ?? items.length}</span>
                <span className="meta-label">
                  {(totalCount ?? items.length) === 1 ? "team" : "teams"} (all
                  pages)
                </span>
              </>
            ) : (
              <>
                <span>{totalCount ?? items.length}</span>
                <span className="meta-label">rows (all pages)</span>
              </>
            )
          ) : undefined
        }
      />

      <div className="banner banner-info report-scope-note" role="note">
        <strong className="report-active-scope" data-scope={scopeInfo.code}>
          {tab === "visits"
            ? "Visits"
            : tab === "materials"
              ? "Materials"
              : "Teams"}{" "}
          scope: {scopeInfo.label}.
        </strong>{" "}
        {isTeams
          ? "All authenticated users can view every team, its manager and its reportees. Manager and reportee roles are shown as badges; one person may hold several roles."
          : `${reportScopeStatement(session.roles)} Dates filter by UTC calendar day; timestamps are shown in IST. Exports follow the same scope and filters (CSV / JSON, capped at 10,000 rows).`}
      </div>

      {!isTeams && !canOpenTickets && loaded && items.length > 0 ? (
        <p
          className="field-hint report-ticket-links-note"
          role="note"
        >
          Tickets are not available for your role. Ticket numbers are shown as
          plain text; Reporting Manager and System Admin roles can open ticket
          records.
        </p>
      ) : null}

      {hasErrors ? (
        <div
          id="report-validation-summary"
          className="banner banner-error report-validation"
          role="alert"
        >
          Some filters are not valid. Fix the highlighted fields or clear all
          filters.{" "}
          <Link className="inline-link" href={clearAllHref}>
            Clear all filters
          </Link>
        </div>
      ) : null}

      <Panel title="Filters" className="report-filter-panel">
        <nav className="filters report-tabs" aria-label="Report tabs">
          <Link
            href={reportTabHref("visits", values)}
            aria-current={tab === "visits" ? "page" : undefined}
          >
            Visits
          </Link>
          <Link
            href={reportTabHref("materials", values)}
            aria-current={tab === "materials" ? "page" : undefined}
          >
            Materials
          </Link>
          <Link
            href={reportTabHref(
              "teams",
              values,
              isTeams ? teamOpenState : undefined,
            )}
            aria-current={tab === "teams" ? "page" : undefined}
          >
            Teams
          </Link>
        </nav>
        <ReportFilters
          key={filterKey}
          tab={tab}
          initialValues={values}
          options={options}
          fieldErrors={errors}
          dateRangeError={dateRangeError}
          activeChips={activeChips}
          presets={presets}
          clearAllHref={clearAllHref}
          exportHrefs={exportHrefs}
          openState={isTeams ? teamOpenState : undefined}
        />
      </Panel>

      {loadError ? (
        <div className="banner banner-error" role="alert">
          {loadError}{" "}
          <Link className="inline-link" href={retryHref}>
            Try again
          </Link>{" "}
          <Link className="inline-link" href={clearAllHref}>
            Clear filters
          </Link>
        </div>
      ) : null}

      {loaded && visits && (totalCount ?? items.length) > 0 ? (
        <section className="report-summary" aria-label="Visit totals by status">
          <div className="report-summary-head">
            <h2 className="report-summary-title">Totals by status</h2>
            <span className="muted">
              {totalCount ?? items.length}{" "}
              {(totalCount ?? items.length) === 1 ? "visit" : "visits"}{" "}
              matching the filters and your scope
            </span>
          </div>
          <div className="report-total-cards">
            {visitTotals.map((item) => (
              <div key={item.status} className="report-total-card">
                <StatusPill status={item.status} label={item.label} />
                <strong className="report-total-value">{item.count}</strong>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {loaded && materials && unitTotals.length > 0 ? (
        <section
          className="report-summary"
          aria-label="Material quantity totals by unit"
        >
          <div className="report-summary-head">
            <h2 className="report-summary-title">Quantity totals by unit</h2>
            <span className="muted">
              {totalCount ?? items.length}{" "}
              {(totalCount ?? items.length) === 1
                ? "transaction"
                : "transactions"}{" "}
              matching the filters; quantities are grouped by unit and never
              added across units
            </span>
          </div>
          <div className="report-total-cards">
            {unitTotals.map((group) => (
              <div key={group.unit} className="report-total-card">
                <span className="report-total-unit">{group.unit}</span>
                <strong className="report-total-value">
                  {formatQuantity(group.total)} {group.unit}
                </strong>
                <ul className="report-total-breakdown">
                  {group.rows.map((row) => (
                    <li key={row.transactionType}>
                      <span>{row.label}</span>
                      <span>
                        {formatQuantity(row.quantity)} {group.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {loaded && teams && items.length > 0 ? (
        <section className="report-summary" aria-label="Teams summary">
          <div className="report-summary-head">
            <h2 className="report-summary-title">Teams overview</h2>
            <span className="muted">
              {teams.summary.team_count}{" "}
              {teams.summary.team_count === 1 ? "team" : "teams"} matching the
              filters; all authenticated users see all teams
            </span>
          </div>
          <div className="report-total-cards">
            <div className="report-total-card">
              <span className="report-total-unit">Teams</span>
              <strong className="report-total-value">
                {teams.summary.team_count}
              </strong>
            </div>
            <div className="report-total-card">
              <span className="report-total-unit">With manager</span>
              <strong className="report-total-value">
                {teams.summary.managed_count}
              </strong>
            </div>
            <div className="report-total-card">
              <span className="report-total-unit">Without manager</span>
              <strong className="report-total-value">
                {teams.summary.unmanaged_count}
              </strong>
            </div>
            <div className="report-total-card">
              <span className="report-total-unit">Reportee memberships</span>
              <strong className="report-total-value">
                {teams.summary.reportee_count}
              </strong>
            </div>
            <div className="report-total-card">
              <span className="report-total-unit">Unique reportees</span>
              <strong className="report-total-value">
                {teams.summary.unique_reportee_count}
              </strong>
            </div>
            <div className="report-total-card">
              <span className="report-total-unit">Teams with warnings</span>
              <strong className="report-total-value">
                {teams.summary.warning_count}
              </strong>
            </div>
          </div>
        </section>
      ) : null}

      {loaded && items.length === 0 ? (
        <div className="queue">
          {totalCount !== null && totalCount > 0 ? (
            <EmptyState
              title={isTeams ? "No teams on this page" : "No rows on this page"}
              body="This page is beyond the current results. Return to the previous page or clear filters."
              action={
                previousHref ? (
                  <Link className="btn" href={previousHref}>
                    Previous page
                  </Link>
                ) : (
                  <Link className="btn" href={clearAllHref}>
                    Clear all filters
                  </Link>
                )
              }
            />
          ) : hasNonDateFilters ? (
            <EmptyState
              title={
                isTeams
                  ? "No teams match these filters."
                  : inventoryOnlyVisits
                    ? "No visits recorded by you match these filters."
                    : "No rows match these filters."
              }
              body={
                isTeams
                  ? "Try removing a filter or clearing the search."
                  : inventoryOnlyVisits
                    ? inventoryVisitsBody
                    : "Try removing a filter or widening the date range."
              }
              action={
                <div className="decision-actions">
                  {hasDates ? (
                    <Link className="btn" href={widenDatesHref}>
                      Widen dates (all time)
                    </Link>
                  ) : null}
                  <Link className="btn" href={clearAllHref}>
                    Clear all filters
                  </Link>
                  {inventoryOnlyVisits ? (
                    <Link className="btn" href={switchToMaterialsHref}>
                      View material transactions
                    </Link>
                  ) : null}
                </div>
              }
            />
          ) : hasDates && !isTeams ? (
            <EmptyState
              title={
                inventoryOnlyVisits
                  ? "No visits recorded by you in this period."
                  : "No report data in this period."
              }
              body={
                inventoryOnlyVisits
                  ? inventoryVisitsBody
                  : "Nothing was recorded in the selected date range for your scope."
              }
              action={
                <div className="decision-actions">
                  <Link className="btn" href={clearAllHref}>
                    Show all time
                  </Link>
                  {inventoryOnlyVisits ? (
                    <Link className="btn" href={switchToMaterialsHref}>
                      View material transactions
                    </Link>
                  ) : null}
                </div>
              }
            />
          ) : (
            <EmptyState
              title={
                isTeams
                  ? "No teams available"
                  : inventoryOnlyVisits
                    ? "No visits recorded by you"
                    : "No report data yet"
              }
              body={
                isTeams
                  ? "Teams appear here once an administrator creates them in Users & Teams administration."
                  : tab === "materials"
                    ? canOpenInventory
                      ? "Material transactions appear here once engineers record material usage."
                      : "No material transactions recorded by you or your team appear here. Inventory-wide supplier receipts, stock transfers and cycle-count adjustments recorded by other inventory users are excluded; use an inventory role to view them."
                    : inventoryOnlyVisits
                      ? inventoryVisitsBody
                      : "Visits appear here once tickets are created."
              }
              action={
                inventoryOnlyVisits ? (
                  <Link className="btn" href={switchToMaterialsHref}>
                    View material transactions
                  </Link>
                ) : undefined
              }
            />
          )}
        </div>
      ) : null}

      {loaded && items.length > 0 && tab === "visits" && visits ? (
        <div className="report-table-block">
          <p className="field-hint report-table-hint">
            Scroll sideways inside the table to see every column.
          </p>
          <div
            className="report-table-wrap"
            tabIndex={0}
            role="region"
            aria-label="Visits report table, horizontally scrollable"
          >
            <table className="report-table report-table-visits">
              <caption className="sr-only">
                Visit report rows matching the selected filters
              </caption>
              <thead>
                <tr>
                  <th scope="col">Ticket</th>
                  <th scope="col">Centre</th>
                  <th scope="col">Service type</th>
                  <th scope="col">Engineer</th>
                  <th scope="col">Status</th>
                  <th scope="col">Created (IST)</th>
                  <th scope="col">Equipment</th>
                  <th scope="col">Verification</th>
                </tr>
              </thead>
              <tbody>
                {visits.items.map((row) => (
                  <tr key={row.ticket_id}>
                    <td data-label="Ticket" className="report-primary-cell">
                      {canOpenTickets ? (
                        <Link
                          className="inline-link table-title"
                          href={`/tickets/${row.ticket_id}`}
                        >
                          {row.ticket_code}
                        </Link>
                      ) : (
                        <span className="table-title">{row.ticket_code}</span>
                      )}
                    </td>
                    <td data-label="Centre">
                      {canOpenCentres && row.centre_id && row.centre_name ? (
                        <Link
                          className="inline-link"
                          href={`/centres/${row.centre_id}`}
                        >
                          {row.centre_name}
                        </Link>
                      ) : (
                        (row.centre_name ?? "—")
                      )}
                      {row.district ? ` · ${row.district}` : ""}
                    </td>
                    <td data-label="Service type">{row.service_type ?? "—"}</td>
                    <td data-label="Engineer">{row.engineer_name ?? "—"}</td>
                    <td data-label="Status">
                      <StatusPill status={row.status} />
                    </td>
                    <td data-label="Created">
                      <time
                        dateTime={row.created_at}
                        title={utcTimestampTitle(row.created_at)}
                      >
                        {formatDateTime(row.created_at)}
                      </time>
                    </td>
                    <td data-label="Equipment">
                      {row.model_name ?? row.equipment_serial ?? "—"}
                      {row.equipment_serial && row.model_name
                        ? ` · ${row.equipment_serial}`
                        : ""}
                    </td>
                    <td data-label="Verification">
                      {statusLabel(row.verification)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
      {loaded && items.length > 0 && tab === "visits" && visits ? (
        <p className="field-hint report-table-footer">
          {visits.items.length} row{visits.items.length === 1 ? "" : "s"} shown
          · no on-screen totals (export for summaries)
        </p>
      ) : null}

      {loaded && items.length > 0 && tab === "materials" && materials ? (
        <div className="report-table-block">
          <p className="field-hint report-table-hint">
            Scroll sideways inside the table to see every column.
          </p>
          <div
            className="report-table-wrap"
            tabIndex={0}
            role="region"
            aria-label="Materials report table, horizontally scrollable"
          >
            <table className="report-table report-table-materials">
              <caption className="sr-only">
                Material usage report rows matching the selected filters
              </caption>
              <thead>
                <tr>
                  <th scope="col">Ticket</th>
                  <th scope="col">Material</th>
                  <th scope="col">Type</th>
                  <th scope="col">Qty</th>
                  <th scope="col">Status</th>
                  <th scope="col">Cycle count</th>
                  <th scope="col">Reason</th>
                  <th scope="col">Centre</th>
                  <th scope="col">Recorded by</th>
                  <th scope="col">Created</th>
                </tr>
              </thead>
              <tbody>
                {materials.items.map((row) => (
                  <tr key={row.transaction_id}>
                    <td data-label="Ticket" className="report-primary-cell">
                      {row.ticket_code ? (
                        <>
                          {canOpenTickets && row.ticket_id ? (
                            <Link
                              className="inline-link table-title"
                              href={`/tickets/${row.ticket_id}`}
                            >
                              {row.ticket_code}
                            </Link>
                          ) : (
                            <span className="table-title">
                              {row.ticket_code}
                            </span>
                          )}
                          {canOpenInventory ? (
                            <Link
                              className="queue-sub inline-link"
                              href={`/inventory/${row.transaction_id}`}
                            >
                              View transaction
                            </Link>
                          ) : null}
                        </>
                      ) : canOpenInventory ? (
                        <Link
                          className="inline-link"
                          href={`/inventory/${row.transaction_id}`}
                        >
                          {movementTypeLabel(
                            row.transaction_type,
                            row.quantity,
                          )}
                        </Link>
                      ) : (
                        <span className="muted">
                          {movementTypeLabel(
                            row.transaction_type,
                            row.quantity,
                          )}
                        </span>
                      )}
                    </td>
                    <td data-label="Material">
                      {canOpenInventory ? (
                        <Link
                          className="inline-link"
                          href={`/inventory/materials/${row.material_id}`}
                        >
                          {row.material_name} · {row.material_code}
                        </Link>
                      ) : (
                        <>
                          {row.material_name} · {row.material_code}
                        </>
                      )}
                    </td>
                    <td data-label="Type">
                      {movementTypeLabel(row.transaction_type, row.quantity)}
                    </td>
                    <td data-label="Qty">
                      {formatQuantity(row.quantity)} {row.unit}
                    </td>
                    <td data-label="Status">
                      <StatusPill status={row.status} />
                    </td>
                    <td data-label="Cycle count">
                      {row.count_session_id ? (
                        canOpenInventory ? (
                          <Link
                            className="inline-link mono"
                            href={`/inventory/cycle-counts/${row.count_session_id}`}
                          >
                            {row.count_code ??
                              row.count_session_id.slice(0, 8)}
                          </Link>
                        ) : (
                          <span className="mono">
                            {row.count_code ??
                              row.count_session_id.slice(0, 8)}
                          </span>
                        )
                      ) : row.count_code ? (
                        <span className="mono">{row.count_code}</span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td data-label="Reason">{row.reason ?? "—"}</td>
                    <td data-label="Centre">
                      {canOpenCentres && row.centre_id && row.centre_name ? (
                        <Link
                          className="inline-link"
                          href={`/centres/${row.centre_id}`}
                        >
                          {row.centre_name}
                        </Link>
                      ) : (
                        (row.centre_name ?? "—")
                      )}
                    </td>
                    <td data-label="Recorded by">
                      {row.engineer_name ?? "—"}
                    </td>
                    <td data-label="Created">
                      <time
                        dateTime={row.created_at}
                        title={utcTimestampTitle(row.created_at)}
                      >
                        {formatDateTime(row.created_at)}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {loaded && items.length > 0 && tab === "teams" && teams ? (
        <TeamReportAccordion
          key={`${filterKey}:${teamSort}:${teamOrder}:${expandedParam}:${openParam}:${trail.join(",")}`}
          items={teams.items}
          filters={validFilters}
          sort={teamSort}
          order={teamOrder}
          initialOpen={initialOpen}
        />
      ) : null}

      {loaded && (items.length > 0 || page > 1) ? (
        <div className="ledger-pager report-pager">
          <span className="muted">{pageSummary}</span>
          <div className="decision-actions">
            {previousHref ? (
              <Link className="btn" href={previousHref}>
                ← Previous page
              </Link>
            ) : null}
            {nextHref ? (
              <Link className="btn" href={nextHref}>
                Next page →
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

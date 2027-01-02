import Link from "next/link";

import { AuditExportButton } from "@/components/AuditExportButton";
import { AuditViewer } from "@/components/AuditViewer";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import {
  AUDIT_ROLES,
  TICKET_APPROVER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import {
  AUDIT_ALL_ENTITIES,
  AUDIT_MDA_ENTITIES,
  AUDIT_PAGE_LIMITS,
  auditEntityLabel,
  buildAuditExportHref,
  buildAuditPageHref,
  parseAuditFilters,
} from "@/lib/audit";
import type { AuditEventList } from "@/domain/types";

export const metadata = { title: "Audit trail" };

export const dynamic = "force-dynamic";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{
    entity?: string;
    entity_id?: string;
    action?: string;
    actor?: string;
    reason?: string;
    date_from?: string;
    date_to?: string;
    limit?: string;
    cursor?: string;
  }>;
}) {
  const session = await requireRole(AUDIT_ROLES);
  const params = await searchParams;
  const isSystemAdmin = session.roles.includes("system_admin");
  const entityOptions = isSystemAdmin ? AUDIT_ALL_ENTITIES : AUDIT_MDA_ENTITIES;
  const parsed = parseAuditFilters(params, {
    allowedEntities: isSystemAdmin ? undefined : AUDIT_MDA_ENTITIES,
  });
  const canOpenTicket = hasRole(session, TICKET_APPROVER_ROLES);

  let result: AuditEventList = { items: [], next_cursor: null };
  let loadError: string | null = null;
  if (!parsed.error) {
    try {
      result = await apiGet<AuditEventList>(
        `/v1/audit?${parsed.query}`,
        session.phone,
      );
    } catch (err) {
      loadError =
        err instanceof Error ? err.message : "Audit events could not load.";
    }
  }
  const exportHref = parsed.error ? null : buildAuditExportHref(parsed.filters);
  const retryHref = parsed.pageQuery
    ? `/audit?${parsed.pageQuery}`
    : "/audit";

  return (
    <>
      <PageHeader
        title="Audit"
        subtitle="Read-only, role-masked audit trail across permitted entities."
        meta={
          <>
            <Link className="inline-link" href="/reports">
              Reports
            </Link>
            <Link className="inline-link" href="/inventory">
              Inventory
            </Link>
            <span>{isSystemAdmin ? "All entities" : "Permitted entities"}</span>
            {exportHref ? (
              <AuditExportButton href={exportHref} />
            ) : (
              <span className="field-hint">
                Fix the filter error before exporting.
              </span>
            )}
          </>
        }
      />

      <div className="banner banner-info" role="note">
        <strong>Role-masked:</strong> the trail and CSV export apply the same
        role masking as the console. Some fields may be hidden for roles
        without permission. Event times display in IST; filters use UTC dates.
      </div>

      <div className="callout">
        <strong>Append-only audit trail</strong>
        <p>
          Audit events cannot be edited or deleted from the UI or API. The
          documented retention policy is 7 years
          ({" "}
          <code>audit_retention_years</code>), but automated purge/archival is
          not yet implemented. Price/GST and cost/valuation values are masked
          by your role; exports apply the same filters and masking as the
          table.
        </p>
      </div>

      {parsed.error ? (
        <div className="banner banner-error" role="alert">
          {parsed.error}{" "}
          <Link className="inline-link" href="/audit">
            Reset filters
          </Link>
        </div>
      ) : null}

      <Panel
        title="Filters"
        className="audit-filters-card"
        aside={
          <span className="panel-aside">
            Bookmarkable URL · UTC date inputs · IST time display
          </span>
        }
      >
        <form className="ledger-filters" action="/audit" method="get">
          <div className="field">
            <label htmlFor="audit-entity">Entity</label>
            <select
              id="audit-entity"
              name="entity"
              defaultValue={parsed.filters.entity}
            >
              <option value="">All permitted entities</option>
              {entityOptions.map((entity) => (
                <option key={entity} value={entity}>
                  {auditEntityLabel(entity)}
                </option>
              ))}
              {parsed.filters.entity &&
              !(entityOptions as readonly string[]).includes(
                parsed.filters.entity,
              ) ? (
                <option value={parsed.filters.entity}>
                  {parsed.filters.entity}
                </option>
              ) : null}
            </select>
          </div>
          <div className="field">
            <label htmlFor="audit-entity-id">Entity ID</label>
            <input
              id="audit-entity-id"
              name="entity_id"
              defaultValue={parsed.filters.entity_id}
              placeholder="UUID"
              maxLength={36}
            />
          </div>
          <div className="field">
            <label htmlFor="audit-action">Action</label>
            <input
              id="audit-action"
              name="action"
              defaultValue={parsed.filters.action}
              placeholder="e.g. material or material.updated"
              maxLength={80}
            />
          </div>
          <div className="field">
            <label htmlFor="audit-actor">Actor</label>
            <input
              id="audit-actor"
              name="actor"
              defaultValue={parsed.filters.actor}
              placeholder="Name, phone or user ID"
              maxLength={120}
            />
          </div>
          <div className="field">
            <label htmlFor="audit-reason">Reason</label>
            <input
              id="audit-reason"
              name="reason"
              defaultValue={parsed.filters.reason}
              placeholder="Reason or note text"
              maxLength={200}
            />
          </div>
          <div className="field">
            <label htmlFor="audit-date-from">From date (UTC)</label>
            <input
              id="audit-date-from"
              name="date_from"
              type="date"
              defaultValue={parsed.filters.date_from}
            />
          </div>
          <div className="field">
            <label htmlFor="audit-date-to">To date (UTC)</label>
            <input
              id="audit-date-to"
              name="date_to"
              type="date"
              defaultValue={parsed.filters.date_to}
            />
          </div>
          <div className="field">
            <label htmlFor="audit-limit">Rows per page</label>
            <select
              id="audit-limit"
              name="limit"
              defaultValue={String(parsed.filters.limit)}
            >
              {AUDIT_PAGE_LIMITS.map((limit) => (
                <option key={limit} value={limit}>
                  {limit}
                </option>
              ))}
            </select>
          </div>
          <div className="ledger-actions">
            <button className="btn btn-primary" type="submit">
              Apply audit filters
            </button>
            <Link className="btn" href="/audit">
              Reset filters
            </Link>
          </div>
        </form>
        <p className="field-hint">
          Dates are interpreted in UTC (YYYY-MM-DD); table times are shown in
          IST with a UTC tooltip. Action matches an exact action or namespace
          prefix (e.g. <code>material</code> matches <code>material.*</code>);
          add <code>*</code> for an arbitrary prefix. Reason matches the
          reason/note text recorded in the event&apos;s before/after payload
          (case-insensitive).
        </p>
      </Panel>

      <Panel
        title="Audit events"
        aside={
          <span className="panel-aside">
            {result.items.length} shown
            {parsed.filters.cursor ? " · older page" : " · newest first"}
          </span>
        }
      >
        {loadError ? (
          <div className="banner banner-error" role="alert">
            {loadError}{" "}
            <Link className="inline-link" href={retryHref}>
              Retry
            </Link>
          </div>
        ) : null}

        {!parsed.error && !loadError && result.items.length === 0 ? (
          <EmptyState
            title="No audit events match these filters"
            body="Clear or adjust the filters to see more events."
          />
        ) : null}

        {result.items.length > 0 ? (
          <>
            <AuditViewer events={result.items} canOpenTicket={canOpenTicket} />
            {parsed.filters.cursor || result.next_cursor ? (
              <div className="ledger-pager">
                <span className="muted">
                  {result.items.length} event
                  {result.items.length === 1 ? "" : "s"} shown
                  {parsed.filters.cursor ? " · older page" : ""}
                </span>
                <div className="decision-actions">
                  {parsed.filters.cursor ? (
                    <Link
                      className="btn"
                      href={buildAuditPageHref(parsed.filters, { cursor: null })}
                    >
                      Newest first
                    </Link>
                  ) : null}
                  {result.next_cursor ? (
                    <Link
                      className="btn"
                      href={buildAuditPageHref(parsed.filters, {
                        cursor: result.next_cursor,
                      })}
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

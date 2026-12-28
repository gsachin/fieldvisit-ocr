import Link from "next/link";

import { CommercialNav } from "@/components/CommercialNav";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import {
  COMMERCIAL_ROLES,
  SYSTEM_ADMIN_ROLES,
  TICKET_APPROVER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import { formatDateTime, formatInrFromPaise } from "@/lib/format";
import {
  buildFinanceExportQuery,
  financeExportWindowError,
  formatAgeSeconds,
} from "@/lib/finance-export";
import type {
  CommercialOutboxReport,
  FinanceExport,
} from "@/domain/types";


async function loadInboxCount(phone: string): Promise<number | null> {
  try {
    const data = await apiGet<{ actionable_count?: number; items?: unknown[] }>(
      "/v1/commercial/approval-inbox?limit=1",
      phone,
    );
    return typeof data.actionable_count === "number"
      ? data.actionable_count
      : (data.items?.length ?? 0);
  } catch {
    return null;
  }
}

export const metadata = { title: "Finance export" };

export const dynamic = "force-dynamic";

/**
 * MOD-07 Phase 0 finance handoff (docs/sdlc/28 §9): downloads the
 * read-only commercial facts finance enters manually into their system.
 * Anita creates no invoice/payment data here (ADR-014) — every download
 * is audited server-side.
 */
export default async function FinanceExportPage({
  searchParams,
}: {
  searchParams: Promise<{
    from?: string;
    to?: string;
    confirm_all?: string;
  }>;
}) {
  const session = await requireRole(COMMERCIAL_ROLES);
  const params = await searchParams;
  const fromRaw = params.from ?? "";
  const toRaw = params.to ?? "";
  const hasWindow = Boolean(fromRaw || toRaw);
  const allDates = !hasWindow;
  const allDatesConfirmed = !allDates || params.confirm_all === "1";
  const canRegister = hasRole(session, TICKET_APPROVER_ROLES);
  const canMonitorOutbox = hasRole(session, SYSTEM_ADMIN_ROLES);

  const windowError = financeExportWindowError(fromRaw, toRaw);

  let summary: FinanceExport | null = null;
  let summaryError: string | null = null;
  if (!windowError) {
    try {
      const previewQuery =
        buildFinanceExportQuery({
          from: fromRaw || null,
          to: toRaw || null,
          format: "json",
        }) + "&preview=true";
      summary = await apiGet<FinanceExport>(
        `/v1/commercial/finance-export?${previewQuery}`,
        session.phone,
      );
    } catch (err) {
      summaryError =
        err instanceof Error ? err.message : "The export preview could not load.";
    }
  }

  let outbox: CommercialOutboxReport | null = null;
  let outboxError: string | null = null;
  if (canMonitorOutbox) {
    try {
      outbox = await apiGet<CommercialOutboxReport>(
        "/v1/commercial/outbox-report",
        session.phone,
      );
    } catch (err) {
      outboxError =
        err instanceof Error ? err.message : "The outbox report could not load.";
    }
  }
  const inboxCount = await loadInboxCount(session.phone);

  const downloadsEnabled = !windowError && allDatesConfirmed;
  const downloadHref = (format: "json" | "csv") =>
    `/api/commercial/finance-export?${buildFinanceExportQuery({
      from: fromRaw || null,
      to: toRaw || null,
      format,
    })}`;

  const quotationTotal = summary
    ? summary.quotations.reduce((sum, row) => sum + row.total_paise, 0)
    : 0;
  const quotationTax = summary
    ? summary.quotations.reduce((sum, row) => sum + row.tax_paise, 0)
    : 0;
  const poValue = summary
    ? summary.purchase_orders.reduce((sum, row) => sum + row.value_paise, 0)
    : 0;

  return (
    <>
      <PageHeader
        title="Finance export"
        subtitle="Manual handoff of commercial facts for finance entry. Amounts stay in paise as recorded in Anita; no invoice data is created here."
        meta={
          summary ? (
            <>
              <span>{summary.counts.quotations + summary.counts.purchase_orders + summary.counts.parts_releases} rows</span>
              <span className="meta-label">
                {summary.from_date ?? "All dates"} → {summary.to_date ?? "All dates"}
              </span>
            </>
          ) : undefined
        }
      />
      <CommercialNav
        active="finance"
        inboxCount={inboxCount}
        canRegister={canRegister}
      />

      <Panel title="Audience and scope">
        <p>
          <strong>Audience:</strong> internal finance handoff for authorised
          dashboard approvers.
        </p>
        <p>
          <strong>Scope:</strong> company-wide across every centre. This export
          includes customer GSTINs, quotation values, approved POs and parts
          releases as recorded in Anita.
        </p>
        <p className="field-hint">
          A dedicated finance role is still a pending product decision; access
          currently follows dashboard approver roles. No invoice or payment
          records are created or changed here.
        </p>
      </Panel>

      <Panel title="Handoff window">
        <form method="get" action="/commercial/finance-export">
          <div className="field">
            <label htmlFor="export-from">From (inclusive)</label>
            <input
              id="export-from"
              name="from"
              type="date"
              defaultValue={fromRaw}
            />
          </div>
          <div className="field">
            <label htmlFor="export-to">To (inclusive)</label>
            <input id="export-to" name="to" type="date" defaultValue={toRaw} />
          </div>
          <p className="field-hint">
            Scope: <strong>{hasWindow ? "Selected window" : "All dates"}</strong>
            . Leave both dates blank to export all dates; the end date covers
            the whole day. Previews are recorded as preview events; actual
            downloads are recorded as exports.
          </p>
          {allDates && !windowError ? (
            <div
              className={`callout ${
                allDatesConfirmed ? "callout-ok" : "callout-warn"
              }`}
              role="status"
            >
              {allDatesConfirmed ? (
                <p>
                  <strong>All-dates scope confirmed.</strong> Downloads below
                  include every date.
                </p>
              ) : (
                <p>
                  <strong>All-dates export needs confirmation.</strong> The
                  preview below covers every date. Confirm the scope before
                  enabling downloads.{" "}
                  <Link
                    className="btn btn-primary"
                    href="/commercial/finance-export?confirm_all=1"
                  >
                    Confirm all-dates scope
                  </Link>
                </p>
              )}
            </div>
          ) : null}
          <div className="queue-toolbar">
            <button className="btn" type="submit">
              Preview counts
            </button>
            {!downloadsEnabled ? (
              <>
                <button
                  className="btn btn-primary"
                  type="button"
                  disabled
                  aria-disabled="true"
                >
                  Download CSV
                </button>
                <button
                  className="btn"
                  type="button"
                  disabled
                  aria-disabled="true"
                >
                  Download JSON
                </button>
              </>
            ) : (
              <>
                <a className="btn btn-primary" href={downloadHref("csv")}>
                  Download CSV
                </a>
                <a className="btn" href={downloadHref("json")}>
                  Download JSON
                </a>
              </>
            )}
          </div>
        </form>
      </Panel>

      {windowError || summaryError ? (
        <div className="banner banner-error" role="alert">
          {windowError ?? summaryError}
        </div>
      ) : null}

      {summary ? (
        <Panel
          title="Export summary"
          aside={
            <span className="panel-aside">
              Generated {formatDateTime(summary.generated_at)}
            </span>
          }
        >
          <dl className="kv two-col">
            <div>
              <dt>Quotations (issued/accepted)</dt>
              <dd>
                {summary.counts.quotations} · Total{" "}
                {formatInrFromPaise(quotationTotal)} · GST{" "}
                {formatInrFromPaise(quotationTax)}
              </dd>
            </div>
            <div>
              <dt>Approved purchase orders</dt>
              <dd>
                {summary.counts.purchase_orders} ·{" "}
                {formatInrFromPaise(poValue)}
              </dd>
            </div>
            <div>
              <dt>Parts releases</dt>
              <dd>{summary.counts.parts_releases} (incl. reversals)</dd>
            </div>
            <div>
              <dt>Window</dt>
              <dd>
                {summary.from_date ?? "Earliest"} → {summary.to_date ?? "Latest"}
              </dd>
            </div>
          </dl>
          <p className="field-hint">
            CSV carries a record_type column (quotation / purchase_order /
            parts_release) with the stable Anita ids finance reconciles
            against. Quotations missing a GSTIN or place of supply are
            exported as recorded — fix the source record and re-export.
          </p>
        </Panel>
      ) : null}

      {canMonitorOutbox ? (
      <Panel
        title="Commercial outbox monitor"
        aside={
          outbox ? (
            <span className="panel-aside">
              Publication {outbox.events_enabled ? "enabled" : "gated off (D-03)"}
            </span>
          ) : undefined
        }
      >
        {outboxError ? (
          <div className="banner banner-error" role="alert">
            {outboxError}
          </div>
        ) : outbox && outbox.types.length > 0 ? (
          <>
            <dl className="kv two-col">
              <div>
                <dt>Pending</dt>
                <dd>{outbox.pending_total}</dd>
              </div>
              <div>
                <dt>Published</dt>
                <dd>{outbox.published_total}</dd>
              </div>
              <div>
                <dt>Oldest pending</dt>
                <dd>
                  {outbox.oldest_pending_at
                    ? `${formatDateTime(outbox.oldest_pending_at)} (${formatAgeSeconds(outbox.oldest_pending_age_seconds)} old)`
                    : "—"}
                </dd>
              </div>
            </dl>
            <div className="table">
              <div className="table-head">
                <span>Event type</span>
                <span>Pending</span>
                <span>Published</span>
                <span>Failed</span>
                <span>Oldest pending</span>
              </div>
              {outbox.types.map((entry) => (
                <div className="table-row" key={entry.event_type}>
                  <span className="table-title">{entry.event_type}</span>
                  <span>{entry.pending}</span>
                  <span>{entry.published}</span>
                  <span>{entry.failed}</span>
                  <span>
                    {entry.oldest_pending_at
                      ? formatDateTime(entry.oldest_pending_at)
                      : "—"}
                  </span>
                </div>
              ))}
            </div>
            <p className="field-hint">
              Facts are recorded with each commercial change and accumulate
              here while publication is gated. Nothing is published from
              this page.
            </p>
          </>
        ) : (
          <p>No commercial events recorded yet.</p>
        )}
      </Panel>
      ) : (
        <p className="field-hint">
          Commercial outbox monitoring is available to system administrators.
        </p>
      )}
    </>
  );
}

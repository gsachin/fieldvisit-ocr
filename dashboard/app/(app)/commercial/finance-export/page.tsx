import Link from "next/link";

import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { APPROVER_ROLES, requireRole } from "@/infrastructure/auth";
import { formatDateTime } from "@/lib/format";
import {
  buildFinanceExportQuery,
  financeExportWindowError,
  formatAgeSeconds,
  formatPaise,
} from "@/lib/finance-export";
import type {
  CommercialOutboxReport,
  FinanceExport,
} from "@/domain/types";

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
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const session = await requireRole(APPROVER_ROLES);
  const params = await searchParams;
  const fromRaw = params.from ?? "";
  const toRaw = params.to ?? "";
  const hasWindow = Boolean(fromRaw || toRaw);

  const windowError = financeExportWindowError(fromRaw, toRaw);

  let summary: FinanceExport | null = null;
  let summaryError: string | null = null;
  if (hasWindow && !windowError) {
    try {
      summary = await apiGet<FinanceExport>(
        `/v1/commercial/finance-export?${buildFinanceExportQuery({
          from: fromRaw || null,
          to: toRaw || null,
          format: "json",
        })}`,
        session.phone,
      );
    } catch (err) {
      summaryError =
        err instanceof Error ? err.message : "The export preview could not load.";
    }
  }

  let outbox: CommercialOutboxReport | null = null;
  let outboxError: string | null = null;
  try {
    outbox = await apiGet<CommercialOutboxReport>(
      "/v1/commercial/outbox-report",
      session.phone,
    );
  } catch (err) {
    outboxError =
      err instanceof Error ? err.message : "The outbox report could not load.";
  }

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
                {summary.from_date ?? "…"} → {summary.to_date ?? "…"}
              </span>
            </>
          ) : undefined
        }
      />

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
            . This is a company-wide export covering every centre, intended
            for the finance handoff. Leave both dates blank to export all
            dates; the end date covers the whole day. Each preview and
            download is recorded in the audit log.
          </p>
          <div className="queue-toolbar">
            <button className="btn" type="submit">
              Preview counts
            </button>
            {windowError ? (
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
                {summary.counts.quotations} · ₹{formatPaise(quotationTotal)}{" "}
                incl. tax ₹{formatPaise(quotationTax)}
              </dd>
            </div>
            <div>
              <dt>Approved purchase orders</dt>
              <dd>
                {summary.counts.purchase_orders} · ₹{formatPaise(poValue)}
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

      <Panel
        title="Commercial outbox"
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

      <div className="queue-toolbar">
        <Link className="inline-link" href="/commercial">
          ← Commercial register
        </Link>
      </div>
    </>
  );
}

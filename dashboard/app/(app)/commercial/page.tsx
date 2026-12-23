import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import {
  APPROVER_ROLES,
  TICKET_APPROVER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import { relativeAge } from "@/lib/format";
import {
  PO_STATUS_OPTIONS,
  QUOTE_STATUS_OPTIONS,
  activeCommercialFilters,
  buildCommercialRegisterHref,
  commercialKpiCards,
  parseCommercialRegisterFilters,
  quoteIdentifier,
  quoteVersionLabel,
} from "@/lib/commercial-register";
import type {
  CentreList,
  CommercialRegisterList,
  CommercialRegisterSummary,
} from "@/domain/types";

function formatPaise(paise: number): string {
  return (paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export const dynamic = "force-dynamic";

export default async function CommercialRegisterPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    po_status?: string;
    centre_id?: string;
    engineer_id?: string;
    from_date?: string;
    to_date?: string;
    min_value?: string;
    max_value?: string;
    cursor?: string;
  }>;
}) {
  const session = await requireRole(APPROVER_ROLES);
  const params = await searchParams;
  const parsed = parseCommercialRegisterFilters(params);
  const filters = parsed.filters;
  const canOpenTicket = hasRole(session, TICKET_APPROVER_ROLES);

  let data: CommercialRegisterList | null = null;
  let summary: CommercialRegisterSummary | null = null;
  let centres: { id: string; centre_code: string | null; centre_name: string }[] =
    [];
  let error: string | null = parsed.error;
  let summaryError: string | null = null;

  if (!parsed.error) {
    const [registerResult, summaryResult, centreResult] = await Promise.allSettled([
      apiGet<CommercialRegisterList>(
        `/v1/commercial/register?${parsed.query}`,
        session.phone,
      ),
      apiGet<CommercialRegisterSummary>(
        `/v1/commercial/register/summary${
          parsed.summaryQuery ? `?${parsed.summaryQuery}` : ""
        }`,
        session.phone,
      ),
      apiGet<CentreList>("/v1/centres?limit=200", session.phone),
    ]);
    if (registerResult.status === "fulfilled") {
      data = registerResult.value;
    } else {
      error =
        registerResult.reason instanceof Error
          ? registerResult.reason.message
          : "The commercial register could not load.";
    }
    if (summaryResult.status === "fulfilled") {
      summary = summaryResult.value;
    } else {
      summaryError =
        summaryResult.reason instanceof Error
          ? summaryResult.reason.message
          : "The KPI summary could not load.";
    }
    if (centreResult.status === "fulfilled") {
      centres = centreResult.value.items;
    }
  }

  const items = data?.items ?? [];
  const centreNames = Object.fromEntries(
    centres.map((centre) => [centre.id, centre.centre_name]),
  );
  const activeChips = activeCommercialFilters(filters, { centreNames });
  const hasActiveFilters = activeChips.length > 0;
  const kpiCards = summary ? commercialKpiCards(summary) : [];
  const selectedCentreMissing =
    Boolean(filters.centre_id) &&
    !centres.some((centre) => centre.id === filters.centre_id);

  return (
    <>
      <PageHeader
        title="Commercial register"
        subtitle="Quotations, linked customer POs and conversion for the current filtered scope."
        meta={
          <>
            <Link className="inline-link" href="/commercial/finance-export">
              Finance export →
            </Link>
            <Link className="inline-link" href="/commercial/approvals">
              Approval inbox →
            </Link>
            <span>
              {summary?.quotation_count ?? items.length}{" "}
              <span className="meta-label">quotations in scope</span>
            </span>
          </>
        }
      />

      {!parsed.error && summary ? (
        <section className="commercial-kpi-row" aria-label="Commercial KPIs">
          {kpiCards.map((card) => (
            <div key={card.key} className="commercial-kpi-card">
              <span className="commercial-kpi-label">{card.label}</span>
              <strong className="commercial-kpi-value">{card.value}</strong>
              <span className="commercial-kpi-detail">{card.detail}</span>
            </div>
          ))}
        </section>
      ) : null}
      {summaryError ? (
        <div className="banner banner-error" role="alert">
          KPI summary unavailable: {summaryError}
        </div>
      ) : null}

      <form
        className="commercial-filterbar"
        action="/commercial"
        method="get"
        aria-label="Filter commercial register"
      >
        <div className="field commercial-filter-search">
          <label htmlFor="commercial-q">Search</label>
          <input
            id="commercial-q"
            name="q"
            defaultValue={filters.q}
            maxLength={200}
            placeholder="Quote no., ticket, centre, CRM or PO no."
          />
        </div>
        <div className="field">
          <label htmlFor="commercial-status">Quote status</label>
          <select
            id="commercial-status"
            name="status"
            defaultValue={filters.status}
          >
            {QUOTE_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="commercial-po-status">PO status</label>
          <select
            id="commercial-po-status"
            name="po_status"
            defaultValue={filters.po_status}
          >
            {PO_STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="commercial-centre">Centre</label>
          <select
            id="commercial-centre"
            name="centre_id"
            defaultValue={filters.centre_id}
          >
            <option value="">All centres</option>
            {centres.map((centre) => (
              <option key={centre.id} value={centre.id}>
                {centre.centre_code
                  ? `${centre.centre_code} · ${centre.centre_name}`
                  : centre.centre_name}
              </option>
            ))}
            {selectedCentreMissing ? (
              <option value={filters.centre_id}>{filters.centre_id}</option>
            ) : null}
          </select>
        </div>
        <div className="field">
          <label htmlFor="commercial-engineer">Engineer ID</label>
          <input
            id="commercial-engineer"
            name="engineer_id"
            defaultValue={filters.engineer_id}
            maxLength={36}
            placeholder="Engineer UUID"
          />
        </div>
        <div className="field">
          <label htmlFor="commercial-from">From date</label>
          <input
            id="commercial-from"
            name="from_date"
            type="date"
            defaultValue={filters.from_date}
          />
        </div>
        <div className="field">
          <label htmlFor="commercial-to">To date</label>
          <input
            id="commercial-to"
            name="to_date"
            type="date"
            defaultValue={filters.to_date}
          />
        </div>
        <div className="field">
          <label htmlFor="commercial-min">Min value (₹)</label>
          <input
            id="commercial-min"
            name="min_value"
            inputMode="decimal"
            defaultValue={filters.min_value}
            placeholder="0.00"
          />
        </div>
        <div className="field">
          <label htmlFor="commercial-max">Max value (₹)</label>
          <input
            id="commercial-max"
            name="max_value"
            inputMode="decimal"
            defaultValue={filters.max_value}
            placeholder="0.00"
          />
        </div>
        <div className="commercial-filter-actions">
          <button type="submit" className="btn btn-primary">
            Apply filters
          </button>
          {hasActiveFilters || !parsed.error ? (
            <Link className="btn" href="/commercial">
              Clear filters
            </Link>
          ) : null}
        </div>
      </form>

      {activeChips.length > 0 ? (
        <div className="commercial-active-filters" aria-label="Applied filters">
          <span className="field-hint">Applied:</span>
          {activeChips.map((chip) => (
            <Link
              key={chip.key}
              className="filter-chip"
              href={chip.href}
              aria-label={`Remove filter ${chip.label}: ${chip.value}`}
            >
              {chip.label}: {chip.value}{" "}
              <span aria-hidden="true">×</span>
            </Link>
          ))}
          <Link className="inline-link" href="/commercial">
            Clear all
          </Link>
        </div>
      ) : null}

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}{" "}
          <Link className="inline-link" href="/commercial">
            Reset filters
          </Link>
        </div>
      ) : null}

      {!error && items.length === 0 ? (
        <div className="queue">
          {hasActiveFilters ? (
            <EmptyState
              title="No results for these filters"
              body="Try removing a filter or clearing all filters to see the full register."
              action={
                <Link className="btn" href="/commercial">
                  Clear filters
                </Link>
              }
            />
          ) : (
            <EmptyState
              title="No quotations yet"
              body="Quotations created from service tickets appear here with their purchase-order conversion status."
            />
          )}
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className="queue">
          <div className="queue-head" aria-hidden="true">
            <span>Quotation</span>
            <span>Centre / ticket</span>
            <span>Value</span>
            <span>PO</span>
            <span>Status</span>
            <span />
          </div>
          {items.map((item) => (
            <div key={item.id} className="queue-row commercial-register-row">
              <span className="queue-kind ticket-code">
                <Link
                  className="table-title inline-link"
                  href={`/commercial/quotations/${item.id}`}
                >
                  {quoteIdentifier(item)}
                </Link>
                <span className="queue-sub commercial-row-badges">
                  <span
                    className="commercial-version-badge"
                    title={`Version ${item.version}`}
                  >
                    {quoteVersionLabel(item.version)}
                  </span>
                  <span>PDF {item.pdf_status.replaceAll("_", " ")}</span>
                </span>
              </span>
              <span className="queue-centre">
                <span className="queue-title">{item.centre_name ?? "Centre"}</span>
                <span className="queue-sub">
                  {canOpenTicket ? (
                    <Link
                      className="inline-link"
                      href={`/tickets/${item.ticket_id}`}
                    >
                      {item.ticket_code ?? "Ticket"}
                    </Link>
                  ) : (
                    (item.ticket_code ?? "Ticket")
                  )}{" "}
                  · {relativeAge(item.created_at)}
                </span>
              </span>
              <span className="queue-person">
                ₹{formatPaise(item.total_paise)}
                <span className="queue-sub">
                  incl. tax ₹{formatPaise(item.tax_paise)}
                </span>
              </span>
              <span className="queue-age">
                {item.po_number ? (
                  <Link
                    className="inline-link"
                    href={`/commercial/quotations/${item.id}#purchase-order`}
                  >
                    {item.po_number}
                  </Link>
                ) : (
                  "—"
                )}
                <span className="queue-sub">
                  {item.po_status
                    ? item.po_status.replaceAll("_", " ")
                    : "no PO"}
                  {item.mismatch_paise
                    ? ` · Δ ₹${formatPaise(Math.abs(item.mismatch_paise))}`
                    : ""}
                </span>
              </span>
              <span className="queue-status">
                <StatusPill status={item.status} />
              </span>
              <span className="queue-chev">
                <Link
                  className="inline-link"
                  href={`/commercial/quotations/${item.id}`}
                  aria-label={`Open quotation ${quoteIdentifier(item)}`}
                  title="Open quotation detail"
                >
                  ›
                </Link>
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {data && (data.next_cursor || filters.cursor) ? (
        <div className="ledger-pager">
          <span className="muted">{items.length} quotations shown · newest first</span>
          <div className="decision-actions">
            {filters.cursor ? (
              <Link
                className="btn"
                href={buildCommercialRegisterHref(filters, { cursor: "" })}
              >
                Newest first
              </Link>
            ) : null}
            {data.next_cursor ? (
              <Link
                className="btn"
                href={buildCommercialRegisterHref(filters, {
                  cursor: data.next_cursor,
                })}
              >
                Next page →
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}

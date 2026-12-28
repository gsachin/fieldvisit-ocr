import Link from "next/link";
import { redirect } from "next/navigation";

import { CommercialNav } from "@/components/CommercialNav";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import {
  COMMERCIAL_ROLES,
  TICKET_APPROVER_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import { formatInrFromPaise } from "@/lib/format";
import {
  PO_STATUS_OPTIONS,
  QUOTE_STATUS_OPTIONS,
  activeCommercialFilters,
  buildCommercialRegisterHref,
  commercialKpiCards,
  mismatchLabel,
  parseCommercialRegisterFilters,
  quoteAgeLabel,
  quoteIdentifier,
  quoteSupersededByLabel,
  quoteValidityLabel,
  quoteVersionLabel,
  quotationGrandTotalPaise,
} from "@/lib/commercial-register";
import type {
  CentreList,
  CommercialRegisterList,
  CommercialRegisterSummary,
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

export const metadata = { title: "Commercial register" };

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
  const session = await requireRole(COMMERCIAL_ROLES);
  // G12/MDA-115: register scope matches TICKET_APPROVER_ROLES; accounts-only
  // approvers are routed to their approval inbox (T14).
  const canRegister = hasRole(session, TICKET_APPROVER_ROLES);
  if (!canRegister) {
    redirect("/commercial/approvals");
  }
  const params = await searchParams;
  const parsed = parseCommercialRegisterFilters(params);
  const filters = parsed.filters;
  const canOpenTicket = canRegister;

  let data: CommercialRegisterList | null = null;
  let summary: CommercialRegisterSummary | null = null;
  let centres: { id: string; centre_code: string | null; centre_name: string }[] =
    [];
  let error: string | null = parsed.error;
  let summaryError: string | null = null;
  let inboxCount: number | null = null;

  if (!parsed.error) {
    const [registerResult, summaryResult, centreResult, inboxResult] =
      await Promise.allSettled([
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
        loadInboxCount(session.phone),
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
    if (inboxResult.status === "fulfilled") {
      inboxCount = inboxResult.value;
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
        subtitle="Read-only register of quotations, linked customer POs and conversion. Open a quotation to review, issue, send or manage its PO."
        meta={
          <>
            <span className="pill pill-neutral">Read-only register</span>
            <span>
              {summary?.quotation_count ?? items.length}{" "}
              <span className="meta-label">quotations in scope</span>
            </span>
            {canRegister ? (
              <Link className="btn btn-primary" href="/commercial/quotations/new">
                New quotation
              </Link>
            ) : null}
          </>
        }
      />

      <CommercialNav active="register" inboxCount={inboxCount} canRegister={canRegister} />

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
            placeholder="Quotation no., ticket, centre, CRM or PO no."
          />
        </div>
        <div className="field">
          <label htmlFor="commercial-status">Quotation status</label>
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
              body="Quotations and POs are created through the commercial or field workflow. This read-only register lists quotations in your scope with their purchase-order conversion status."
            />
          )}
        </div>
      ) : null}

      {items.length > 0 ? (
        <div
          className="queue commercial-register-list"
          role="table"
          aria-label="Commercial quotation register"
        >
          <div className="queue-head" role="row">
            <span role="columnheader">Quotation</span>
            <span role="columnheader">Centre / ticket</span>
            <span role="columnheader" className="commercial-head-value">
              Value
            </span>
            <span role="columnheader">PO</span>
            <span role="columnheader">Status</span>
            <span role="columnheader">
              <span className="sr-only">Open</span>
            </span>
          </div>
          {items.map((item) => {
            const mismatch = mismatchLabel(item.mismatch_paise);
            const hasMismatch =
              item.mismatch_paise !== null &&
              item.mismatch_paise !== undefined &&
              item.mismatch_paise !== 0;
            const validity = quoteValidityLabel(item.valid_until, item.status);
            const supersededBy = quoteSupersededByLabel(item);
            return (
              <div
                key={item.id}
                className="queue-row commercial-register-row"
                role="row"
              >
                <span
                  className="queue-kind commercial-quote-cell"
                  role="cell"
                >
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
                    <StatusPill
                      status={item.pdf_status}
                      label={`PDF ${item.pdf_status.replaceAll("_", " ")}`}
                    />
                  </span>
                  {item.parent_quotation_id ? (
                    <span className="queue-sub commercial-revision-from">
                      Revised from{" "}
                      <Link
                        className="inline-link"
                        href={`/commercial/quotations/${item.parent_quotation_id}`}
                      >
                        {item.parent_number ??
                          `quotation ${item.parent_quotation_id.slice(0, 8)}`}
                      </Link>
                      {item.parent_version !== null &&
                      item.parent_version !== undefined
                        ? ` (v${item.parent_version})`
                        : ""}
                    </span>
                  ) : null}
                  {supersededBy && item.superseded_by_quotation_id ? (
                    <span className="queue-sub commercial-superseded-by">
                      <Link
                        className="inline-link"
                        href={`/commercial/quotations/${item.superseded_by_quotation_id}`}
                      >
                        {supersededBy}
                      </Link>{" "}
                      — retained for history
                    </span>
                  ) : null}
                  <span className="queue-sub commercial-row-age">
                    {quoteAgeLabel(item)}
                  </span>
                  {validity ? (
                    <span
                      className={`queue-sub commercial-row-validity${
                        validity.overdue ? " commercial-overdue" : ""
                      }`}
                    >
                      {validity.label}
                    </span>
                  ) : null}
                </span>
                <span className="queue-centre" role="cell">
                  <span className="queue-title">
                    {item.centre_name ?? "Centre"}
                  </span>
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
                    )}
                    {item.crm_id ? ` · CRM ${item.crm_id}` : ""}
                  </span>
                </span>
                <span
                  className="commercial-value-cell"
                  role="cell"
                >
                  <span className="commercial-money">
                    Total {formatInrFromPaise(item.total_paise)}
                  </span>
                  <span className="queue-sub">
                    {" "}
                    · GST {formatInrFromPaise(item.tax_paise)}
                    {item.contingency_paise
                      ? ` · Contingency ${formatInrFromPaise(item.contingency_paise)}`
                      : ""}
                  </span>
                  {item.contingency_paise ? (
                    <span className="queue-sub">
                      Grand total{" "}
                      {formatInrFromPaise(quotationGrandTotalPaise(item))}
                    </span>
                  ) : null}
                </span>
                <span className="commercial-po-cell" role="cell">
                  {item.po_number ? (
                    <Link
                      className="inline-link"
                      href={`/commercial/quotations/${item.id}#purchase-order`}
                    >
                      {item.po_number}
                    </Link>
                  ) : null}
                  {item.po_status ? (
                    <StatusPill status={item.po_status} />
                  ) : (
                    <StatusPill status="none" label="No PO yet" />
                  )}
                  {item.po_value_paise !== null &&
                  item.po_value_paise !== undefined ? (
                    <span className="queue-sub">
                      PO value {formatInrFromPaise(item.po_value_paise)}
                    </span>
                  ) : null}
                  {mismatch ? (
                    <span
                      className={`queue-sub ${
                        hasMismatch ? "commercial-mismatch-flag" : ""
                      }`}
                    >
                      {mismatch}
                    </span>
                  ) : null}
                </span>
                <span className="queue-status" role="cell">
                  <StatusPill status={item.status} />
                </span>
                <span className="queue-chev" role="cell">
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
            );
          })}
        </div>
      ) : null}

      {data && (data.next_cursor || filters.cursor) ? (
        <div className="ledger-pager">
          <span className="muted">
            Showing {items.length}
            {typeof summary?.quotation_count === "number"
              ? ` of ${summary.quotation_count}`
              : ""}{" "}
            matching quotation
            {(typeof summary?.quotation_count === "number"
              ? summary.quotation_count
              : items.length) === 1
              ? ""
              : "s"}{" "}
            · newest first
          </span>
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

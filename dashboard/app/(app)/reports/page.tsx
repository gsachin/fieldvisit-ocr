import Link from "next/link";

import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import { REPORT_VIEW_ROLES, requireRole } from "@/infrastructure/auth";
import { formatDateTime } from "@/lib/format";
import { movementTypeLabel } from "@/lib/stock-movement";
import type {
  MaterialReportPage,
  MaterialReportRow,
  VisitReportPage,
  VisitReportRow,
} from "@/domain/types";

const VISIT_STATUSES = [
  "draft",
  "submitted",
  "pending_approval",
  "approved",
  "in_progress",
  "awaiting_information",
  "completed",
  "rejected",
  "cancelled",
];
const TXN_TYPES = [
  "used",
  "damaged",
  "returned",
  "replaced",
  "adjustment",
  "opening",
  "received",
  "transfer_out",
  "transfer_in",
];
const TXN_STATUSES = ["proposed", "approved", "rejected"];

const VISIT_COLUMNS = "150px 120px 200px 140px 150px 190px 140px 110px";
const MATERIAL_COLUMNS = "150px 190px 110px 80px 110px 190px 140px 140px";

export const dynamic = "force-dynamic";

function queryString(
  params: Record<string, string | undefined>,
  tab: string,
  extra: Record<string, string | undefined> = {},
): string {
  const query = new URLSearchParams({ tab });
  for (const [key, value] of Object.entries({ ...params, ...extra })) {
    if (key !== "tab" && value) query.set(key, value);
  }
  return query.toString();
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const session = await requireRole(REPORT_VIEW_ROLES);
  const params = await searchParams;
  const tab = params.tab === "materials" ? "materials" : "visits";
  const filters = {
    date_from: params.date_from,
    date_to: params.date_to,
    district: params.district,
    status: params.status,
    transaction_type: params.transaction_type,
  };
  const query = queryString({ ...filters, cursor: params.cursor }, tab);

  let visits: VisitReportPage | null = null;
  let materials: MaterialReportPage | null = null;
  let error: string | null = null;
  try {
    if (tab === "materials") {
      materials = await apiGet<MaterialReportPage>(
        `/v1/reports/materials?${query}`,
        session.phone,
      );
    } else {
      visits = await apiGet<VisitReportPage>(
        `/v1/reports/visits?${query}`,
        session.phone,
      );
    }
  } catch (err) {
    error = err instanceof Error ? err.message : "The report could not load.";
  }

  const count = visits?.items.length ?? materials?.items.length ?? 0;
  const nextCursor = visits?.next_cursor ?? materials?.next_cursor ?? null;

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Visits and material usage for the selected period. Date basis is the ticket/transaction creation date."
        meta={
          <>
            <span>{count}</span>
            <span className="meta-label">rows</span>
          </>
        }
      />

      <div className="queue-toolbar">
        <div className="filters" aria-label="Report">
          <Link
            href={`/reports?${queryString(filters, "visits")}`}
            aria-current={tab === "visits" ? "page" : undefined}
          >
            Visits
          </Link>
          <Link
            href={`/reports?${queryString(filters, "materials")}`}
            aria-current={tab === "materials" ? "page" : undefined}
          >
            Materials
          </Link>
        </div>
      </div>

      <Panel title="Filters">
        <form className="decision-form" action="/reports" method="get">
          <input type="hidden" name="tab" value={tab} />
          <div className="field">
            <label htmlFor="date_from">From</label>
            <input
              id="date_from"
              name="date_from"
              type="date"
              defaultValue={filters.date_from ?? ""}
            />
          </div>
          <div className="field">
            <label htmlFor="date_to">To</label>
            <input
              id="date_to"
              name="date_to"
              type="date"
              defaultValue={filters.date_to ?? ""}
            />
          </div>
          {tab === "visits" ? (
            <>
              <div className="field">
                <label htmlFor="district">District</label>
                <input
                  id="district"
                  name="district"
                  maxLength={120}
                  defaultValue={filters.district ?? ""}
                />
              </div>
              <div className="field">
                <label htmlFor="status">Status</label>
                <select id="status" name="status" defaultValue={filters.status ?? ""}>
                  <option value="">Any status</option>
                  {VISIT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : (
            <>
              <div className="field">
                <label htmlFor="transaction_type">Transaction</label>
                <select
                  id="transaction_type"
                  name="transaction_type"
                  defaultValue={filters.transaction_type ?? ""}
                >
                  <option value="">Any type</option>
                  {TXN_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {movementTypeLabel(type, 1)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="status">Status</label>
                <select id="status" name="status" defaultValue={filters.status ?? ""}>
                  <option value="">Any status</option>
                  {TXN_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
          <div className="decision-actions">
            <button type="submit" className="btn btn-primary">
              Apply filters
            </button>
          </div>
        </form>
      </Panel>

      <div className="decision-actions">
        <Link
          className="btn"
          href={`/api/exports/${tab}?${queryString(filters, tab)}&format=csv`}
        >
          Download CSV
        </Link>
        <Link
          className="btn"
          href={`/api/exports/${tab}?${queryString(filters, tab)}&format=json`}
        >
          JSON preview
        </Link>
      </div>

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}

      {!error && count === 0 ? (
        <div className="banner" role="status">
          No rows match these filters.
        </div>
      ) : null}

      {visits && visits.items.length > 0 ? (
        <div className="table">
          <div
            className="table-head"
            style={{ gridTemplateColumns: VISIT_COLUMNS }}
          >
            <span>Ticket</span>
            <span>Status</span>
            <span>Centre</span>
            <span>Engineer</span>
            <span>Service</span>
            <span>Equipment</span>
            <span>Created</span>
            <span>Verification</span>
          </div>
          {visits.items.map((row: VisitReportRow) => (
            <div
              key={row.ticket_id}
              className="table-row"
              style={{ gridTemplateColumns: VISIT_COLUMNS }}
            >
              <span className="table-title">{row.ticket_code}</span>
              <span>
                <StatusPill status={row.status} />
              </span>
              <span>
                {row.centre_name ?? "—"}
                {row.district ? ` · ${row.district}` : ""}
              </span>
              <span>{row.engineer_name ?? "—"}</span>
              <span>{row.service_type ?? "—"}</span>
              <span>
                {row.model_name ?? row.equipment_serial ?? "—"}
                {row.equipment_serial && row.model_name
                  ? ` · ${row.equipment_serial}`
                  : ""}
              </span>
              <span>{formatDateTime(row.created_at)}</span>
              <span>{row.verification.replaceAll("_", " ")}</span>
            </div>
          ))}
        </div>
      ) : null}

      {materials && materials.items.length > 0 ? (
        <div className="table">
          <div
            className="table-head"
            style={{ gridTemplateColumns: MATERIAL_COLUMNS }}
          >
            <span>Ticket</span>
            <span>Material</span>
            <span>Type</span>
            <span>Qty</span>
            <span>Status</span>
            <span>Centre</span>
            <span>Engineer</span>
            <span>Created</span>
          </div>
          {materials.items.map((row: MaterialReportRow) => (
            <div
              key={row.transaction_id}
              className="table-row"
              style={{ gridTemplateColumns: MATERIAL_COLUMNS }}
            >
              <span className="table-title">{row.ticket_code ?? "—"}</span>
              <span>
                {row.material_name} · {row.material_code}
              </span>
              <span>{movementTypeLabel(row.transaction_type, row.quantity)}</span>
              <span>
                {row.quantity} {row.unit}
              </span>
              <span>
                <StatusPill status={row.status} />
              </span>
              <span>{row.centre_name ?? "—"}</span>
              <span>{row.engineer_name ?? "—"}</span>
              <span>{formatDateTime(row.created_at)}</span>
            </div>
          ))}
        </div>
      ) : null}

      {nextCursor ? (
        <div className="decision-actions">
          <Link
            className="btn"
            href={`/reports?${queryString(filters, tab, { cursor: nextCursor })}`}
          >
            Next page
          </Link>
        </div>
      ) : null}
    </>
  );
}

import Link from "next/link";

import { DataTable, type DataTableColumn } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { apiGet } from "@/infrastructure/api";
import {
  APPROVER_ROLES,
  CENTRE_ROLES,
  MASTER_DATA_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import { formatDateTime } from "@/lib/format";
import type { Centre, CentreList } from "@/domain/types";
import {
  CENTRE_PAGE_SIZE,
  CENTRE_SORT_OPTIONS,
  CENTRE_STATUS_OPTIONS,
  centreCountSummary,
  centresListHref,
  parseCentrePage,
  parseCentreSort,
  parseCentreStatus,
  parseCentreText,
} from "@/lib/centres-list";

export const metadata = { title: "Centres" };

export const dynamic = "force-dynamic";

export default async function CentresPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    district?: string;
    pin?: string;
    status?: string;
    cursor?: string;
    sort?: string;
    page?: string;
  }>;
}) {
  const session = await requireRole(CENTRE_ROLES);
  const canProposeCorrections = hasRole(session, MASTER_DATA_ROLES);
  const canReviewRequests = hasRole(session, APPROVER_ROLES);
  const {
    q,
    district: districtParam,
    pin: pinParam,
    status: statusParam,
    cursor,
    sort: sortParam,
    page: pageParam,
  } = await searchParams;
  const query = parseCentreText(q, 200);
  const district = parseCentreText(districtParam, 120);
  const pin = parseCentreText(pinParam, 10);
  const status = parseCentreStatus(
    typeof statusParam === "string" ? statusParam : undefined,
  );
  const cursorValue = typeof cursor === "string" ? cursor : "";
  const sort = parseCentreSort(
    typeof sortParam === "string" ? sortParam : undefined,
  );
  const page = parseCentrePage(
    typeof pageParam === "string" ? pageParam : undefined,
  );
  const params = new URLSearchParams();
  params.set("limit", String(CENTRE_PAGE_SIZE));
  // Empty status asks the backend for every status (used by "All statuses");
  // omitted/active stays the default active directory.
  params.set("status", status === "all" ? "" : status);
  if (query) params.set("q", query);
  if (district) params.set("district", district);
  if (pin) params.set("pin", pin);
  if (sort !== "newest") params.set("sort", sort);
  if (cursorValue) params.set("cursor", cursorValue);

  let data: CentreList | null = null;
  let error: string | null = null;
  try {
    data = await apiGet<CentreList>(`/v1/centres?${params.toString()}`, session.phone);
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The centre master could not load.";
  }

  const items = data?.items ?? [];
  const totalCount =
    typeof data?.total_count === "number" ? data.total_count : null;
  const meta = centreCountSummary({
    error,
    itemsLength: items.length,
    totalCount,
    page,
    query,
    district,
    pin,
    status,
  });
  const nextHref = data?.next_cursor
    ? centresListHref({
        q: query,
        district,
        pin,
        status,
        sort,
        cursor: data.next_cursor,
        page: page + 1,
      })
    : null;
  const resetHref = "/centres";
  const hasViewState =
    Boolean(query) ||
    Boolean(district) ||
    Boolean(pin) ||
    status !== "active" ||
    Boolean(cursorValue) ||
    page > 1 ||
    sort !== "newest";
  const sortIsPreset = CENTRE_SORT_OPTIONS.some(
    (option) => option.value === sort,
  );
  const sortBaseParams: Record<string, string> = {};
  if (query) sortBaseParams.q = query;
  if (district) sortBaseParams.district = district;
  if (pin) sortBaseParams.pin = pin;
  if (status !== "active") sortBaseParams.status = status;
  const centreColumns: DataTableColumn<Centre>[] = [
    {
      key: "centre",
      label: "Centre",
      sortAsc: "name_asc",
      sortDesc: "name_desc",
      render: (centre) => (
        <Link
          className="table-title inline-link"
          href={`/centres/${centre.id}`}
        >
          {centre.centre_name}
        </Link>
      ),
    },
    {
      key: "district",
      label: "District",
      sortAsc: "district_asc",
      sortDesc: "district_desc",
      render: (centre) => centre.address.district ?? "—",
    },
    {
      key: "phones",
      label: "Phones",
      sortAsc: "phones_asc",
      sortDesc: "phones_desc",
      cellClassName: "mono",
      render: (centre) =>
        centre.phones.length ? centre.phones.join(", ") : "—",
    },
    {
      key: "version",
      label: "Version",
      sortAsc: "version_asc",
      sortDesc: "version_desc",
      cellClassName: "mono",
      render: (centre) => `v${centre.version}`,
    },
    {
      key: "approved",
      label: "Approved",
      sortAsc: "approved_asc",
      sortDesc: "approved_desc",
      render: (centre) => formatDateTime(centre.approved_at),
    },
    {
      key: "updated",
      label: "Updated",
      sortAsc: "updated_asc",
      sortDesc: "updated",
      render: (centre) => formatDateTime(centre.updated_at),
    },
    {
      key: "open",
      label: "Open",
      cellClassName: "centres-open",
      render: (centre) => (
        <Link
          className="inline-link"
          href={`/centres/${centre.id}`}
          aria-label={`Open ${centre.centre_name}`}
        >
          Open <span aria-hidden="true">›</span>
        </Link>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Centre directory"
        subtitle="Search centres used by field service. Open a centre to review its address, contact verification, correction history and approved record."
        meta={
          <>
            <span className="queue-meta-count">{meta.count}</span>{" "}
            <span className="meta-label">{meta.label}</span>
          </>
        }
      />

      <p className="report-scope-note" role="note">
        <strong>
          {canProposeCorrections
            ? "You can open a centre and propose corrections."
            : "Read-only centre directory for your role."}
        </strong>{" "}
        {canReviewRequests
          ? "Review change requests in the Centre approvals queue."
          : canProposeCorrections
            ? "Approved changes are recorded in the Centre approvals queue."
            : "Open a centre to review its address, contact verification and approved record."}
      </p>
      <details className="inline-help centre-help">
        <summary>How centre records work</summary>
        <ul>
          <li>
            Approved centre records come from field proposals or approved
            correction requests. Each approved correction updates the record
            and increments its version number (v1, v2, …).
          </li>
          <li>
            The Approved column shows when the current version was approved
            (IST); Updated shows the latest change.
          </li>
          <li>
            To change an approved record, open the centre and use Propose
            correction (master data admins or system admins). Corrections go to
            the{" "}
            {canReviewRequests ? (
              <Link className="inline-link" href="/queue?status=pending">
                Centre approvals queue
              </Link>
            ) : (
              "Centre approvals queue"
            )}{" "}
            where reporting managers, master data admins or system admins can
            approve, return or reject.
          </li>
        </ul>
      </details>

      <div className="queue-toolbar">
        <form
          className="ledger-filters centres-filters"
          action="/centres"
          method="get"
          aria-label="Filter centre directory"
        >
          <div className="field">
            <label htmlFor="centre-q">Centre name</label>
            <input
              id="centre-q"
              name="q"
              defaultValue={query}
              maxLength={200}
              placeholder="Search by centre name"
            />
          </div>
          <div className="field">
            <label htmlFor="centre-district">District</label>
            <input
              id="centre-district"
              name="district"
              defaultValue={district}
              maxLength={120}
              placeholder="District"
            />
          </div>
          <div className="field">
            <label htmlFor="centre-pin">PIN code</label>
            <input
              id="centre-pin"
              name="pin"
              defaultValue={pin}
              maxLength={10}
              inputMode="numeric"
              placeholder="PIN code"
            />
          </div>
          <div className="field">
            <label htmlFor="centre-status">Status</label>
            <select id="centre-status" name="status" defaultValue={status}>
              {CENTRE_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="centre-sort">Sort</label>
            <select id="centre-sort" name="sort" defaultValue={sort}>
              {CENTRE_SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
              {sortIsPreset ? null : (
                <option value={sort}>Column sort</option>
              )}
            </select>
          </div>
          <div className="ledger-actions">
            <button className="btn btn-primary" type="submit">
              Search
            </button>
            {hasViewState ? (
              <Link className="btn" href={resetHref}>
                Clear filters
              </Link>
            ) : null}
          </div>
        </form>
        <p className="field-hint">
          Centre name is a partial, case-insensitive match; district is a
          partial match and PIN is exact. Wildcards such as % and _ are
          treated as literal characters.
        </p>
      </div>

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}{" "}
          <Link className="inline-link" href="/centres">
            Retry
          </Link>
        </div>
      ) : null}

      {!error && items.length === 0 ? (
        <div className="table">
          <EmptyState
            role="status"
            title={
              hasViewState
                ? "No centres match these filters"
                : "No centres yet"
            }
            body={
              hasViewState
                ? "Try a shorter name, another district/PIN or clear the filters."
                : "Approved centre proposals appear here after review."
            }
            action={
              hasViewState ? (
                <Link className="btn" href={resetHref}>
                  Clear filters
                </Link>
              ) : undefined
            }
          />
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className="centres-table-wrap">
          <div className="centres-table">
            <DataTable<Centre>
              caption="Centre directory"
              className="centres-table-table"
              rows={items}
              rowKey={(centre) => centre.id}
              columns={centreColumns}
              sort={{
                param: "sort",
                value: sort,
                defaultSort: "newest",
                basePath: "/centres",
                baseParams: sortBaseParams,
              }}
            />
          </div>
        </div>
      ) : null}

      {nextHref ? (
        <div className="table-foot">
          <Link href={nextHref} className="btn btn-block">
            More centres
          </Link>
        </div>
      ) : null}
    </>
  );
}

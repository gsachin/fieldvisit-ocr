import Link from "next/link";

import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { apiGet } from "@/infrastructure/api";
import { INTERNAL_ROLES, requireRole } from "@/infrastructure/auth";
import { formatDateTime } from "@/lib/format";
import type { CentreList } from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function CentresPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const session = await requireRole(INTERNAL_ROLES);
  const { q } = await searchParams;
  const query = (q ?? "").trim();
  const suffix = query ? `&q=${encodeURIComponent(query)}` : "";

  let data: CentreList | null = null;
  let error: string | null = null;
  try {
    data = await apiGet<CentreList>(
      `/v1/centres?limit=100&status=active${suffix}`,
      session.phone,
    );
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The centre master could not load.";
  }

  const items = data?.items ?? [];

  return (
    <>
      <PageHeader
        title="Approved centres"
        subtitle="The centre and address master used by field service."
        meta={
          <>
            <span>{items.length}</span>
            <span className="meta-label">active</span>
          </>
        }
      />

      <div className="queue-toolbar">
        <form className="search" action="/centres" method="get">
          <input
            name="q"
            defaultValue={query}
            placeholder="Search by centre name"
            aria-label="Search centres"
          />
          <button className="btn" type="submit">
            Search
          </button>
        </form>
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
            title={query ? "No centres match that search" : "No centres yet"}
            body={
              query
                ? "Try a shorter name or clear the search."
                : "Approved centre proposals appear here after review."
            }
          />
        </div>
      ) : null}

      {items.length > 0 ? (
        <div className="table">
          <div className="table-head" aria-hidden="true">
            <span>Centre</span>
            <span>District</span>
            <span>Phones</span>
            <span>Version</span>
            <span>Approved</span>
            <span />
          </div>
          {items.map((centre) => (
            <Link
              key={centre.id}
              href={`/centres/${centre.id}`}
              className="table-row"
            >
              <span className="table-title">{centre.centre_name}</span>
              <span>{centre.address.district ?? "—"}</span>
              <span className="mono">
                {centre.phones.length ? centre.phones.join(", ") : "—"}
              </span>
              <span className="mono">v{centre.version}</span>
              <span>{formatDateTime(centre.approved_at)}</span>
              <span className="queue-chev" aria-hidden="true">
                ›
              </span>
            </Link>
          ))}
        </div>
      ) : null}
    </>
  );
}

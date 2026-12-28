import { ServiceCatalogueCreateForm } from "@/components/ServiceCatalogueCreateForm";
import { ServiceCatalogueEditForm } from "@/components/ServiceCatalogueEditForm";
import { StatusPill } from "@/components/StatusPill";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import type { ServiceCatalogue } from "@/domain/types";
import { catalogueChargeInput, catalogueGstInput } from "@/lib/service-catalogue-admin";

export const metadata = { title: "Services" };

export const dynamic = "force-dynamic";

/**
 * T13/AND-03: the Service Master screen. Only master-data administrators see
 * it; the charge and GST rate are master pricing data the server applies to
 * every service line.
 */
export default async function ServiceCataloguePage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string; status?: string }>;
}) {
  const session = await requireRole(MASTER_DATA_ROLES);
  const params = searchParams ? await searchParams : {};

  let items: ServiceCatalogue[] = [];
  let error: string | null = null;
  try {
    items = await apiGet<ServiceCatalogue[]>(
      "/v1/service-catalogue?include_inactive=true",
      session.phone,
    );
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The services could not load.";
  }

  const activeCount = items.filter((item) => item.active).length;
  const query = (params.q ?? "").trim().toLowerCase();
  const status = ["all", "active", "inactive"].includes(params.status ?? "")
    ? (params.status as "all" | "active" | "inactive")
    : "all";
  const visibleItems = items.filter((item) => {
    const matchesQuery =
      !query ||
      item.name.toLowerCase().includes(query) ||
      item.code.toLowerCase().includes(query) ||
      (item.sac_code ?? "").toLowerCase().includes(query);
    const matchesStatus =
      status === "all" || (status === "active" ? item.active : !item.active);
    return matchesQuery && matchesStatus;
  });

  return (
    <>
      <PageHeader
        title="Services"
        subtitle="Billable services engineers can add to a quotation. The server applies the standard charge and GST rate to every line."
        meta={
          <>
            <span>{activeCount}</span>
            <span className="meta-label">active</span>
            <span>{items.length}</span>
            <span className="meta-label">total</span>
          </>
        }
      />

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}

      <Panel id="create-service" title="New service">
        <ServiceCatalogueCreateForm />
      </Panel>

      <form className="queue-toolbar admin-service-filters" action="/admin/services" method="get">
        <div className="field">
          <label htmlFor="service-catalogue-search">Search</label>
          <input id="service-catalogue-search" name="q" defaultValue={params.q ?? ""} placeholder="Name, code or SAC" />
        </div>
        <div className="field">
          <label htmlFor="service-catalogue-status">Status</label>
          <select id="service-catalogue-status" name="status" defaultValue={status}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <div className="decision-actions">
          <button className="btn" type="submit">Apply filters</button>
          {query || status !== "all" ? (
            <a className="btn" href="/admin/services">Clear</a>
          ) : null}
        </div>
      </form>

      {!error && visibleItems.length === 0 ? (
        <div className="queue">
          <EmptyState
            title={items.length === 0 ? "No services yet" : "No services match the filters"}
            body={items.length === 0 ? "Create a service above so engineers can add it to a quotation." : "Adjust the filters or clear them to see all services."}
            action={
              items.length === 0 ? (
                <a className="btn btn-primary" href="#create-service">Create service</a>
              ) : (
                <a className="btn" href="/admin/services">Clear filters</a>
              )
            }
          />
        </div>
      ) : null}

      {!error && visibleItems.length > 0 ? (
        <div className="service-type-summary-list" aria-label="Services">
          {visibleItems.map((item) => (
            <details
              className="service-type-summary"
              id={`service-${item.id}`}
              key={item.id}
            >
              <summary>
                <span>
                  <strong>{item.name}</strong>
                  <span className="queue-sub mono">{item.code}</span>
                </span>
                <span className="service-type-summary-meta">
                  <StatusPill status={item.active ? "active" : "inactive"} />
                  <span>{item.sac_code ? `SAC ${item.sac_code}` : "No SAC"}</span>
                  <span>
                    {catalogueChargeInput(item.standard_charge_paise)} rupees
                  </span>
                  <span>
                    {catalogueGstInput(item.gst_rate_bp)}% GST
                  </span>
                  <a className="inline-link" href={`/audit?entity=service_catalogue&entity_id=${item.id}`}>
                    History
                  </a>
                </span>
              </summary>
              <div className="service-type-editor">
                <ServiceCatalogueEditForm service={item} />
              </div>
            </details>
          ))}
        </div>
      ) : null}
    </>
  );
}

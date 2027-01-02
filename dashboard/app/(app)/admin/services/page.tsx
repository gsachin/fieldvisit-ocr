import Link from "next/link";

import { ServiceCatalogueCreateForm } from "@/components/ServiceCatalogueCreateForm";
import { ServiceCatalogueEditForm } from "@/components/ServiceCatalogueEditForm";
import { ServiceCatalogueRowActions } from "@/components/ServiceCatalogueRowActions";
import { StatusPill } from "@/components/StatusPill";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import type { ServiceCatalogue } from "@/domain/types";
import { formatGstPercent, formatInrFromPaise } from "@/lib/format";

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

      <div className="banner banner-info">
        <strong>Services</strong> are the billable catalogue used on quotations
        (SAC/HSN, standard charge, GST).{" "}
        <Link className="inline-link" href="/admin/service-types">
          <strong>Service types</strong>
        </Link>{" "}
        are visit purposes on tickets — a different page.
      </div>

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="split-2 services-admin-layout">
        <div>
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
                body={items.length === 0 ? "Create a service so engineers can add it to a quotation." : "Adjust the filters or clear them to see all services."}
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
            <section className="service-type-table service-catalogue-table" aria-label="Services catalogue">
              <div className="service-type-table-head service-catalogue-head" aria-hidden="true">
                <div className="service-catalogue-head-main">
                  <span>Code</span>
                  <span>Service</span>
                  <span>SAC/HSN</span>
                  <span className="num">Standard charge</span>
                  <span className="num">GST %</span>
                  <span>Status</span>
                </div>
                <span>Actions</span>
              </div>
              <div className="service-type-summary-list">
                {visibleItems.map((item) => (
                  <div className="service-type-row" key={item.id}>
                    <details
                      className="service-type-summary"
                      id={`service-${item.id}`}
                    >
                      <summary>
                        <span className="service-type-cell mono" data-label="Code">
                          {item.code}
                        </span>
                        <span className="service-type-cell" data-label="Service">
                          <strong className="cell-main">{item.name}</strong>
                        </span>
                        <span className="service-type-cell mono" data-label="SAC/HSN">
                          {item.sac_code ?? "—"}
                        </span>
                        <span className="service-type-cell num money" data-label="Standard charge">
                          {formatInrFromPaise(item.standard_charge_paise)}
                        </span>
                        <span className="service-type-cell num mono" data-label="GST %">
                          {formatGstPercent(item.gst_rate_bp)}
                        </span>
                        <span className="service-type-cell" data-label="Status">
                          <StatusPill status={item.active ? "active" : "inactive"} />
                        </span>
                      </summary>
                      <div className="service-type-editor">
                        <ServiceCatalogueEditForm service={item} />
                      </div>
                    </details>
                    <div className="service-type-actions" aria-label={`Actions for ${item.name}`}>
                      <ServiceCatalogueRowActions serviceId={item.id} name={item.name} />
                    </div>
                  </div>
                ))}
              </div>
              <p className="field-hint service-type-table-note">
                Fixed column grid — long service names wrap inside the service cell; select a row to edit it.
              </p>
            </section>
          ) : null}
        </div>
        <aside className="case-side">
          <Panel
            id="create-service"
            title="New service"
            aside={<span className="panel-aside">Billable catalogue item</span>}
          >
            <ServiceCatalogueCreateForm />
          </Panel>
        </aside>
      </div>    </>
  );
}

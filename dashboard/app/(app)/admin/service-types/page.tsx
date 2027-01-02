import Link from "next/link";

import { ServiceTypeCreateForm } from "@/components/ServiceTypeCreateForm";
import { ServiceTypeEditForm } from "@/components/ServiceTypeEditForm";
import { ServiceTypeRowActions } from "@/components/ServiceTypeRowActions";
import { StatusPill } from "@/components/StatusPill";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import type { ServiceType } from "@/domain/types";
import { SERVICE_CODE_RULES } from "@/lib/service-types-admin";

export const metadata = { title: "Service types" };

export const dynamic = "force-dynamic";

export default async function ServiceTypesPage({
  searchParams,
}: {
  searchParams?: Promise<{ q?: string; status?: string; approval?: string }>;
}) {
  const session = await requireRole(MASTER_DATA_ROLES);
  const params = searchParams ? await searchParams : {};

  let items: ServiceType[] = [];
  let error: string | null = null;
  try {
    items = await apiGet<ServiceType[]>(
      "/v1/service-types?include_inactive=true",
      session.phone,
    );
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The service types could not load.";
  }

  const activeCount = items.filter((item) => item.active).length;
  const approvalCount = items.filter((item) => item.requires_approval).length;
  const query = (params.q ?? "").trim().toLowerCase();
  const status = ["all", "active", "inactive"].includes(params.status ?? "")
    ? (params.status as "all" | "active" | "inactive")
    : "all";
  const approval = ["all", "required", "not-required"].includes(params.approval ?? "")
    ? (params.approval as "all" | "required" | "not-required")
    : "all";
  const visibleItems = items.filter((item) => {
    const matchesQuery = !query || item.label.toLowerCase().includes(query) || item.code.toLowerCase().includes(query);
    const matchesStatus = status === "all" || (status === "active" ? item.active : !item.active);
    const matchesApproval = approval === "all" || (approval === "required" ? item.requires_approval : !item.requires_approval);
    return matchesQuery && matchesStatus && matchesApproval;
  });

  return (
    <>
      <PageHeader
        title="Service types"
        subtitle="The visit purposes a field user can choose, and whether they need approval."
        meta={
          <>
            <span>{activeCount}</span>
            <span className="meta-label">active</span>
            <span>{approvalCount}</span>
            <span className="meta-label">require approval</span>
            <span>{items.length}</span>
            <span className="meta-label">total</span>
          </>
        }
      />

      <div className="banner banner-info">
        <strong>Service types</strong> are visit purposes on tickets (approval
        + checklist, no price). Billable quotation items live in{" "}
        <Link className="inline-link" href="/admin/services">
          <strong>Services</strong>
        </Link>
        .
      </div>

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="split-2 service-type-create-layout">
        <div>
          <Panel
            id="create-service-type"
            title="New service type"
            aside={
              <span className="panel-aside">
                Used as visit purpose on tickets
              </span>
            }
          >
            <ServiceTypeCreateForm />
          </Panel>
        </div>
        <aside className="case-side">
          <Panel
            title="Code rules"
            aside={<span className="panel-aside">Permanent identifier</span>}
          >
            <ul className="plain-list service-code-rules">
              {SERVICE_CODE_RULES.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </Panel>
        </aside>
      </div>

      <form className="queue-toolbar admin-service-type-filters" action="/admin/service-types" method="get">
        <div className="field">
          <label htmlFor="service-type-search">Search</label>
          <input id="service-type-search" name="q" defaultValue={params.q ?? ""} placeholder="Label or code" />
        </div>
        <div className="field">
          <label htmlFor="service-type-status">Status</label>
          <select id="service-type-status" name="status" defaultValue={status}>
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="service-type-approval">Approval</label>
          <select id="service-type-approval" name="approval" defaultValue={approval}>
            <option value="all">All approval policies</option>
            <option value="required">Requires approval</option>
            <option value="not-required">Does not require approval</option>
          </select>
        </div>
        <div className="decision-actions">
          <button className="btn" type="submit">Apply filters</button>
          {query || status !== "all" || approval !== "all" ? (
            <a className="btn" href="/admin/service-types">Clear</a>
          ) : null}
        </div>
      </form>

      {!error && visibleItems.length === 0 ? (
        <div className="queue">
          <EmptyState
            title={items.length === 0 ? "No service types yet" : "No service types match the filters"}
            body={items.length === 0 ? "Create a service type above so engineers can choose it as a visit purpose." : "Adjust the filters or clear them to see all service types."}
            action={
              items.length === 0 ? (
                <a className="btn btn-primary" href="#create-service-type">Create service type</a>
              ) : (
                <Link className="btn" href="/admin/service-types">Clear filters</Link>
              )
            }
          />
        </div>
      ) : null}

      {!error && visibleItems.length > 0 ? (
        <section className="service-type-table" aria-label="Service types">
          <div className="service-type-table-head" aria-hidden="true">
            <div className="service-type-table-head-main">
              <span>Code</span>
              <span>Label</span>
              <span>Status</span>
              <span>Approval</span>
              <span>Checklist</span>
            </div>
            <span>Actions</span>
          </div>
          <div className="service-type-summary-list">
            {visibleItems.map((item) => (
              <div className="service-type-row" key={item.id}>
                <details
                  className="service-type-summary"
                  id={`service-type-${item.id}`}
                >
                  <summary>
                    <span className="service-type-cell mono" data-label="Code">
                      {item.code}
                    </span>
                    <span className="service-type-cell" data-label="Label">
                      <strong className="cell-main">{item.label}</strong>
                      <span className="queue-sub">
                        {item.ticket_count ?? 0} ticket
                        {(item.ticket_count ?? 0) === 1 ? "" : "s"} use this
                        type
                      </span>
                    </span>
                    <span className="service-type-cell" data-label="Status">
                      <StatusPill status={item.active ? "active" : "inactive"} />
                    </span>
                    <span className="service-type-cell" data-label="Approval">
                      {item.requires_approval ? (
                        <span className="pill pill-pending">
                          ◷ Approval required
                        </span>
                      ) : (
                        <span className="pill pill-neutral">– No approval</span>
                      )}
                    </span>
                    <span className="service-type-cell" data-label="Checklist">
                      {item.checklist.length} item
                      {item.checklist.length === 1 ? "" : "s"}
                    </span>
                  </summary>
                  <div className="service-type-editor">
                    <ServiceTypeEditForm serviceType={item} />
                  </div>
                </details>
                <div className="service-type-actions" aria-label={`Actions for ${item.label}`}>
                  <ServiceTypeRowActions
                    serviceTypeId={item.id}
                    label={item.label}
                    active={item.active}
                  />
                  <a
                    className="inline-link"
                    href={`/audit?entity=service_type&entity_id=${item.id}`}
                  >
                    History
                  </a>
                  <a className="inline-link" href="/reports">
                    View reports
                  </a>
                </div>
              </div>
            ))}
          </div>
          <p className="field-hint service-type-table-note">
            Fixed column grid — long labels wrap inside the label cell; select a
            row to edit, deactivate or activate it.
          </p>
        </section>
      ) : null}    </>
  );
}

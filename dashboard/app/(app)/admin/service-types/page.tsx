import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import type { ServiceType } from "@/domain/types";

import { createServiceTypeAction, updateServiceTypeAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function ServiceTypesPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string; updated?: string }>;
}) {
  const session = await requireRole(MASTER_DATA_ROLES);
  const params = await searchParams;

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

  return (
    <>
      <PageHeader
        title="Service types"
        subtitle="The visit purposes a field user can choose, and whether they need approval."
        meta={
          <>
            <span>{activeCount}</span>
            <span className="meta-label">active of {items.length}</span>
          </>
        }
      />

      {params.created ? (
        <div className="banner banner-ok" role="status">
          Service type created.
        </div>
      ) : null}
      {params.updated ? (
        <div className="banner banner-ok" role="status">
          Service type updated.
        </div>
      ) : null}
      {params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
        </div>
      ) : null}
      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}

      <Panel title="New service type">
        <form action={createServiceTypeAction} className="decision-form">
          <div className="field">
            <label htmlFor="new-code">Code</label>
            <input
              id="new-code"
              name="code"
              required
              maxLength={40}
              placeholder="e.g. calibration"
            />
            <span className="field-hint">
              Lower-case letters, digits or underscores; cannot be changed later.
            </span>
          </div>
          <div className="field">
            <label htmlFor="new-label">Label</label>
            <input id="new-label" name="label" required maxLength={120} />
          </div>
          <div className="field">
            <label htmlFor="new-checklist">Checklist</label>
            <textarea
              id="new-checklist"
              name="checklist"
              rows={3}
              placeholder="One item per line"
            />
          </div>
          <label className="field-check">
            <input type="checkbox" name="requires_approval" defaultChecked />
            Requires manager approval
          </label>
          <div className="decision-actions">
            <button type="submit" className="btn btn-primary">
              Create service type
            </button>
          </div>
        </form>
      </Panel>

      {items.map((item) => (
        <Panel
          key={item.id}
          title={item.label}
          aside={<StatusPill status={item.active ? "active" : "inactive"} />}
        >
          <form action={updateServiceTypeAction} className="decision-form">
            <input type="hidden" name="serviceTypeId" value={item.id} />
            <div className="field">
              <label htmlFor={`code-${item.id}`}>Code</label>
              <input id={`code-${item.id}`} value={item.code} disabled />
            </div>
            <div className="field">
              <label htmlFor={`label-${item.id}`}>Label</label>
              <input
                id={`label-${item.id}`}
                name="label"
                required
                maxLength={120}
                defaultValue={item.label}
              />
            </div>
            <div className="field">
              <label htmlFor={`active-${item.id}`}>Status</label>
              <select
                id={`active-${item.id}`}
                name="active"
                defaultValue={item.active ? "true" : "false"}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor={`checklist-${item.id}`}>Checklist</label>
              <textarea
                id={`checklist-${item.id}`}
                name="checklist"
                rows={3}
                defaultValue={item.checklist.join("\n")}
              />
              <span className="field-hint">One item per line.</span>
            </div>
            <label className="field-check">
              <input
                type="checkbox"
                name="requires_approval"
                defaultChecked={item.requires_approval}
              />
              Requires manager approval
            </label>
            <div className="decision-actions">
              <button type="submit" className="btn btn-primary">
                Save changes
              </button>
            </div>
          </form>
        </Panel>
      ))}
    </>
  );
}

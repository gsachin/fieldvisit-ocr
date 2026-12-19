import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { apiGet } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import type { Model } from "@/domain/types";

import { updateModelAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function ModelsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; updated?: string }>;
}) {
  const session = await requireRole(MASTER_DATA_ROLES);
  const params = await searchParams;

  let models: Model[] = [];
  let error: string | null = null;
  try {
    models = await apiGet<Model[]>(
      "/v1/models?limit=200&include_inactive=true",
      session.phone,
    );
  } catch (err) {
    error = err instanceof Error ? err.message : "The models could not load.";
  }

  const published = models.filter((model) => model.website_published).length;

  return (
    <>
      <PageHeader
        title="Models"
        subtitle="Catalogue names, descriptions and website publication."
        meta={
          <>
            <span>{published}</span>
            <span className="meta-label">published of {models.length}</span>
          </>
        }
      />

      {params.updated ? (
        <div className="banner banner-ok" role="status">
          Model updated.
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

      {models.map((model) => (
        <Panel
          key={model.id}
          title={model.name}
          aside={<StatusPill status={model.active ? "active" : "inactive"} />}
        >
          <form action={updateModelAction} className="decision-form">
            <input type="hidden" name="modelId" value={model.id} />
            <div className="field">
              <label htmlFor={`code-${model.id}`}>Product code</label>
              <input id={`code-${model.id}`} value={model.product_code} disabled />
              <span className="field-hint">The product code cannot change.</span>
            </div>
            <div className="field">
              <label htmlFor={`name-${model.id}`}>Name</label>
              <input
                id={`name-${model.id}`}
                name="name"
                required
                maxLength={200}
                defaultValue={model.name}
              />
            </div>
            <div className="field">
              <label htmlFor={`brand-${model.id}`}>Brand</label>
              <input
                id={`brand-${model.id}`}
                name="brand"
                maxLength={120}
                defaultValue={model.brand ?? ""}
              />
            </div>
            <div className="field">
              <label htmlFor={`family-${model.id}`}>Family</label>
              <input
                id={`family-${model.id}`}
                name="family"
                maxLength={120}
                defaultValue={model.family ?? ""}
              />
            </div>
            <div className="field">
              <label htmlFor={`description-${model.id}`}>Public description</label>
              <textarea
                id={`description-${model.id}`}
                name="public_description"
                rows={3}
                defaultValue={model.public_description ?? ""}
              />
              <span className="field-hint">
                Shown on the website only when the model is published.
              </span>
            </div>
            <div className="field">
              <label htmlFor={`active-${model.id}`}>Status</label>
              <select
                id={`active-${model.id}`}
                name="active"
                defaultValue={model.active ? "true" : "false"}
              >
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>
            <label className="field-check">
              <input
                type="checkbox"
                name="website_published"
                defaultChecked={model.website_published}
              />
              Publish to the website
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

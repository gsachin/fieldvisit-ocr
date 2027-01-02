import Link from "next/link";

import { ModelCreateForm } from "@/components/ModelCreateForm";
import { ModelEditForm } from "@/components/ModelEditForm";
import { StatusPill } from "@/components/StatusPill";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import {
  MODEL_LIST_TABS,
  buildModelEditorHref,
  buildModelListHref,
  modelUsageLabel,
  parseModelEditorId,
  parseModelListFilters,
} from "@/lib/model-admin";
import type { Model } from "@/domain/types";

export const metadata = { title: "Catalogue models" };

export const dynamic = "force-dynamic";

export default async function ModelsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tab?: string; name?: string; edit?: string }>;
}) {
  const session = await requireRole(MASTER_DATA_ROLES);
  const params = await searchParams;
  const parsed = parseModelListFilters({ q: params.q, tab: params.tab });
  const filters = parsed.filters;
  const initialName = (params.name ?? "").trim().slice(0, 200);
  const editId = parseModelEditorId(params.edit);

  let models: Model[] = [];
  let error: string | null = parsed.error;
  if (!parsed.error) {
    try {
      models = await apiGet<Model[]>(
        `/v1/models?${parsed.query}`,
        session.phone,
      );
    } catch (err) {
      error =
        err instanceof Error ? err.message : "The models could not load.";
    }
  }

  const activeTab =
    MODEL_LIST_TABS.find((tab) => tab.value === filters.tab)?.label ?? "All";

  return (
    <>
      <PageHeader
        title="Catalogue models"
        subtitle="Manage names, codes, brands and website publication used across equipment entry, model review and the public catalogue."
        meta={
          <>
            <span>{models.length}</span>
            <span className="meta-label">{activeTab.toLowerCase()} shown</span>
          </>
        }
      />

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}{" "}
          <Link className="inline-link" href="/admin/models">
            Reset filters
          </Link>
        </div>
      ) : null}

      <Panel id="create-model" title="New model">
        <ModelCreateForm initialName={initialName} />
      </Panel>

      <form
        className="queue-toolbar admin-models-filters"
        action="/admin/models"
        method="get"
      >
        <div className="field">
          <label htmlFor="model-search">Search models</label>
          <input
            id="model-search"
            name="q"
            defaultValue={filters.q}
            maxLength={200}
            placeholder="Name, code, brand or family"
          />
          {filters.tab !== "all" ? (
            <input type="hidden" name="tab" value={filters.tab} />
          ) : null}
        </div>
        <div className="decision-actions">
          <button type="submit" className="btn">
            Search
          </button>
          {filters.q ? (
            <Link
              className="btn"
              href={buildModelListHref(filters, { q: "" })}
            >
              Clear search
            </Link>
          ) : null}
        </div>
      </form>

      <nav className="filters admin-model-tabs" aria-label="Filter models">
        {MODEL_LIST_TABS.map((tab) => (
          <Link
            key={tab.value}
            href={buildModelListHref(filters, { tab: tab.value })}
            aria-current={filters.tab === tab.value ? "page" : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {!error && models.length >= 200 ? (
        <p className="field-hint" role="status">
          Showing the first 200 models — refine the search or filters to find
          more.
        </p>
      ) : null}

      {!error && models.length === 0 ? (
        <div className="queue">
          <EmptyState
            title={
              filters.q || filters.tab !== "all"
                ? "No models match these filters"
                : "No models yet"
            }
            body={
              filters.q || filters.tab !== "all"
                ? "Try another search term or tab, or clear the filters."
                : "Create the first catalogue model above; it will then be available in equipment pickers."
            }
            action={
              filters.q || filters.tab !== "all" ? (
                <Link className="btn" href="/admin/models">
                  Clear filters
                </Link>
              ) : undefined
            }
          />
        </div>
      ) : null}

      {!error && models.length > 0 ? (
        <div className="model-admin-layout">
          <div className="table model-admin-table" role="table" aria-label="Catalogue models">
            <div className="table-head" role="row">
              <span role="columnheader">Model</span>
              <span role="columnheader">Brand</span>
              <span role="columnheader">Family</span>
              <span role="columnheader">Status</span>
              <span role="columnheader">Usage</span>
              <span role="columnheader">Action</span>
            </div>
            {models.map((model) => (
              <div className="table-row model-admin-row" role="row" key={model.id}>
                <span role="cell" data-label="Model">
                  <span className="table-title">{model.name}</span>
                  <span className="queue-sub mono">{model.product_code}</span>
                </span>
                <span role="cell" data-label="Brand">
                  {model.brand || "—"}
                </span>
                <span role="cell" data-label="Family">
                  {model.family || "—"}
                </span>
                <span role="cell" data-label="Status">
                  <StatusPill status={model.active ? "active" : "inactive"} />
                  <span className="queue-sub">
                    {model.active
                      ? model.website_published
                        ? "Active · Website published"
                        : "Active · Not published"
                      : model.website_published
                        ? "Inactive · Publication flag set"
                        : "Inactive · Not published"}
                  </span>
                </span>
                <span role="cell" data-label="Usage">
                  {modelUsageLabel(model.equipment_usage_count)}
                  {(model.equipment_usage_count ?? 0) > 0 ? (
                    <span className="queue-sub">
                      <Link className="inline-link" href="/equipment/review">
                        Review equipment
                      </Link>
                    </span>
                  ) : null}
                </span>
                <span role="cell" data-label="Action">
                  <Link
                    className="btn"
                    href={buildModelEditorHref(filters, editId === model.id ? null : model.id)}
                    aria-current={editId === model.id ? "true" : undefined}
                  >
                    {editId === model.id ? "Close" : "Edit"}
                  </Link>
                  <Link
                    className="inline-link"
                    href={`/audit?entity=model&entity_id=${model.id}`}
                  >
                    History
                  </Link>
                </span>
              </div>
            ))}
          </div>

          {editId ? (
            (() => {
              const selected = models.find((model) => model.id === editId);
              return selected ? (
                <Panel
                  id={`model-${selected.id}`}
                  title={`Edit ${selected.name}`}
                  aside={<span className="panel-aside mono">{selected.product_code}</span>}
                >
                  <ModelEditForm model={selected} />
                </Panel>
              ) : (
                <p className="field-hint">The selected model is not in the current filtered results.</p>
              );
            })()
          ) : null}
        </div>
      ) : null}

      <div className="callout">
        <strong>Model import scope</strong>
        <p>
          Catalogue models are maintained here. Bulk master-data import currently
          covers materials and opening stock through the Import console; model
          and service-type bulk import is not available yet.
        </p>
        <Link className="inline-link" href="/admin/import">
          Open import console
        </Link>
      </div>
    </>
  );
}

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
  buildModelListHref,
  modelUsageLabel,
  parseModelListFilters,
} from "@/lib/model-admin";
import type { Model } from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function ModelsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tab?: string; name?: string }>;
}) {
  const session = await requireRole(MASTER_DATA_ROLES);
  const params = await searchParams;
  const parsed = parseModelListFilters({ q: params.q, tab: params.tab });
  const filters = parsed.filters;
  const initialName = (params.name ?? "").trim().slice(0, 200);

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
        title="Models"
        subtitle="Catalogue names, descriptions and website publication."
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

      <Panel id="create-model" title="Create model">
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

      {models.map((model) => (
        <Panel
          key={model.id}
          id={`model-${model.id}`}
          title={model.name}
          aside={
            <span className="header-pills">
              <span className="panel-aside">
                {modelUsageLabel(model.equipment_usage_count)}
              </span>
              <StatusPill status={model.active ? "active" : "inactive"} />
            </span>
          }
        >
          <ModelEditForm model={model} />
        </Panel>
      ))}
    </>
  );
}

import { ServiceTypeCreateForm } from "@/components/ServiceTypeCreateForm";
import { ServiceTypeEditForm } from "@/components/ServiceTypeEditForm";
import { StatusPill } from "@/components/StatusPill";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { MASTER_DATA_ROLES, requireRole } from "@/infrastructure/auth";
import type { ServiceType } from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function ServiceTypesPage() {
  const session = await requireRole(MASTER_DATA_ROLES);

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

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}

      <Panel id="create-service-type" title="New service type">
        <ServiceTypeCreateForm />
      </Panel>

      {!error && items.length === 0 ? (
        <div className="queue">
          <EmptyState
            title="No service types yet"
            body="Create a service type above so engineers can choose it as a visit purpose."
          />
        </div>
      ) : null}

      {items.map((item) => (
        <Panel
          key={item.id}
          id={`service-type-${item.id}`}
          title={item.label}
          aside={<StatusPill status={item.active ? "active" : "inactive"} />}
        >
          <ServiceTypeEditForm serviceType={item} />
        </Panel>
      ))}
    </>
  );
}

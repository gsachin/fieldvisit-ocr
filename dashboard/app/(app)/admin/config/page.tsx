import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { SYSTEM_ADMIN_ROLES, requireRole } from "@/infrastructure/auth";
import type { AdminConfig } from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function ConfigPage() {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);

  let config: AdminConfig | null = null;
  let error: string | null = null;
  try {
    config = await apiGet<AdminConfig>("/v1/admin/config", session.phone);
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The configuration could not load.";
  }

  return (
    <>
      <PageHeader
        title="Configuration"
        subtitle="Environment-backed settings that require a deployment to change."
      />

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="banner" role="status">
        Read-only: mandatory fields and notification templates come from the
        deployment environment and the reviewed template registry. Runtime
        editing is not enabled in this release.
      </div>

      {config ? (
        <>
          <Panel title="Mandatory centre fields">
            <ul className="plain-list">
              {config.mandatory_centre_fields.map((field) => (
                <li key={field}>
                  <code>{field}</code>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel title="Notification templates">
            <p className="muted">
              {config.notification_template_keys.length} reviewed template keys
              are registered for dispatch.
            </p>
            <ul className="plain-list">
              {config.notification_template_keys.map((key) => (
                <li key={key}>
                  <code>{key}</code>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      ) : null}
    </>
  );
}

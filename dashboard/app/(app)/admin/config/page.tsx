import { CompanyTaxProfileForm } from "@/components/CompanyTaxProfileForm";
import { ProjectionHealthPanel } from "@/components/ProjectionHealthPanel";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { SYSTEM_ADMIN_ROLES, requireRole } from "@/infrastructure/auth";
import {
  CONFIG_READ_ONLY_FOOTER,
  CONFIG_READ_ONLY_NOTICE,
  CONFIG_TAX_PROFILE_EXCEPTION,
  applicationConfigRows,
  featureSafetyConfigRows,
} from "@/lib/admin-config";
import type {
  AdminConfig,
  AvailabilityList,
  CompanyTaxProfile,
} from "@/domain/types";

export const metadata = { title: "Admin config" };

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

  // G1 / AND-05: the company tax profile is the only runtime-editable config.
  let taxProfile: CompanyTaxProfile | null = null;
  let taxProfileError: string | null = null;
  try {
    taxProfile = await apiGet<CompanyTaxProfile>(
      "/v1/admin/tax-profile",
      session.phone,
    );
  } catch (err) {
    taxProfileError =
      err instanceof Error
        ? err.message
        : "The company tax profile could not load.";
  }

  // MW-15: read-only status metadata from availability; no automatic drift
  // check on page load (the admin explicitly runs a check).
  let projectionMeta: {
    projection_status: "in_sync" | "stale" | "unknown";
    projection_checked_at: string | null;
  } = { projection_status: "unknown", projection_checked_at: null };
  try {
    const availability = await apiGet<AvailabilityList>(
      "/v1/inventory/availability?limit=1",
      session.phone,
    );
    projectionMeta = {
      projection_status: availability.projection_status ?? "unknown",
      projection_checked_at: availability.projection_checked_at ?? null,
    };
  } catch {
    projectionMeta = { projection_status: "unknown", projection_checked_at: null };
  }

  const sessionCookie =
    (process.env.SESSION_COOKIE ?? "").trim() || "anita_session";
  const apiBaseConfigured = Boolean((process.env.API_BASE_URL ?? "").trim());
  const applicationRows = config
    ? applicationConfigRows({
        source: config.source,
        runtimeEditable: config.runtime_editable,
        sessionCookie,
        apiBaseConfigured,
      })
    : [];
  const featureRows = featureSafetyConfigRows();

  return (
    <>
      <PageHeader
        title="Configuration"
        subtitle="Read-only view of environment configuration. Values are managed centrally by deployment and cannot be edited here."
        meta={
          <span className="pill pill-neutral">
            <span className="pill-icon" aria-hidden="true">🔒</span>
            Read-only
          </span>
        }
      />

      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="banner banner-info" role="note">
        <strong>Read-only by design (T14 Option B).</strong> Configuration is
        environment-authoritative; changing values requires a deployment change,
        not a console edit. Secrets and credentials are never displayed.{" "}
        {CONFIG_TAX_PROFILE_EXCEPTION}
      </div>
      <p className="field-hint admin-config-notice-full">
        {CONFIG_READ_ONLY_NOTICE}
      </p>

      <div className="split-2 admin-config-readonly">
        <Panel
          id="config-application"
          title="Application"
          aside={<span className="panel-aside">Environment</span>}
        >
          {config ? (
            <dl className="kv one-col kv-small">
              {applicationRows.map((row) => (
                <div key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="muted">
              Application settings are unavailable because the configuration
              could not load.
            </p>
          )}
        </Panel>
        <Panel
          id="config-feature-safety"
          title="Feature and safety settings"
          aside={<span className="panel-aside">Read-only</span>}
        >
          <dl className="kv one-col kv-small">
            {featureRows.map((row) => (
              <div key={row.label}>
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>

      <p className="field-hint admin-config-footer">{CONFIG_READ_ONLY_FOOTER}</p>

      <Panel title="Company tax profile">
        <p className="field-hint">
          Used to determine the seller GST state and seller identity on
          quotations. When no profile is saved, the deployment environment is
          used. This is the one runtime-editable configuration on this page.
        </p>
        {taxProfileError ? (
          <div className="banner banner-error" role="alert">
            {taxProfileError}
          </div>
        ) : (
          <CompanyTaxProfileForm profile={taxProfile} />
        )}
      </Panel>

      <ProjectionHealthPanel initial={projectionMeta} />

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

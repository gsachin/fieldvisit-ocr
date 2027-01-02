// Flow 08 rows 79-81: read-only configuration copy and truthful display rows.
// Only environment-backed values actually available to the dashboard/API are
// shown; unavailable deployment settings are labelled honestly rather than
// fabricated, and secrets/tokens are never rendered.

export const CONFIG_READ_ONLY_NOTICE =
  "Read-only by design (T14 Option B). Configuration is environment-authoritative; changing values requires a deployment change, not a console edit. Secrets and credentials are never displayed.";

export const CONFIG_READ_ONLY_FOOTER =
  "This page shows values only. To change configuration, contact the platform/deployment owner — no UI edit controls are offered for environment settings.";

export const CONFIG_TAX_PROFILE_EXCEPTION =
  "The company tax profile below is the only runtime-editable configuration (G1); all environment-backed settings are read-only.";

export const CONFIG_NOT_EXPOSED = "Not exposed by this deployment";

export interface ConfigRow {
  label: string;
  value: string;
}

export function applicationConfigRows(input: {
  source: string;
  runtimeEditable: boolean;
  sessionCookie: string;
  apiBaseConfigured: boolean;
}): ConfigRow[] {
  return [
    {
      label: "Environment label",
      value:
        input.source === "environment"
          ? "Environment-authoritative"
          : input.source || CONFIG_NOT_EXPOSED,
    },
    {
      label: "API base URL",
      value: input.apiBaseConfigured
        ? "Configured by deployment (not shown)"
        : CONFIG_NOT_EXPOSED,
    },
    {
      label: "Identity provider (OIDC)",
      value: CONFIG_NOT_EXPOSED,
    },
    {
      label: "Session cookie name",
      value: input.sessionCookie || "anita_session",
    },
    {
      label: "Upload size limit",
      value: CONFIG_NOT_EXPOSED,
    },
    {
      label: "Supported languages",
      value: "English",
    },
    {
      label: "Runtime editable",
      value: input.runtimeEditable ? "Yes" : "No",
    },
  ];
}

export function featureSafetyConfigRows(): ConfigRow[] {
  return [
    {
      label: "Negative stock override",
      value:
        "Allowed for Inventory user and System admin; a non-blank reason is required and the movement still needs second-person approval.",
    },
    {
      label: "Second-person approval",
      value:
        "Required for material movements; a submitter can never approve their own movement. Active approver coverage keeps at least two approvers per group.",
    },
    {
      label: "Audit retention",
      value:
        "Append-only audit trail; documented 7-year retention policy. Automated purge/archival is not yet implemented.",
    },
    {
      label: "Notification delivery",
      value:
        "In-app per-user inbox plus System-admin delivery monitor/outbox; external channels are deployment-configured and no push delivery is implied.",
    },
    {
      label: "Commercial finance export",
      value:
        "Manual finance hand-off export from the commercial workspace; response is private, non-cacheable and role-gated.",
    },
    {
      label: "Maintenance mode",
      value: CONFIG_NOT_EXPOSED,
    },
  ];
}

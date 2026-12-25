import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { roleLabel } from "@/domain/access";
import { apiGet } from "@/infrastructure/api";
import { SYSTEM_ADMIN_ROLES, requireRole } from "@/infrastructure/auth";
import {
  coverageNormalDetail,
  coverageOverrideDetail,
  coverageStatusLabel,
  coverageStatusTone,
  coverageSummaryMessage,
} from "@/lib/approver-coverage";
import type {
  ApprovalCoverage,
  TeamAdmin,
  UserAdmin,
} from "@/domain/types";

import { createUserAction, updateUserAction } from "./actions";

const ROLE_OPTIONS: { code: string; label: string }[] = [
  { code: "field_visitor", label: "Field visitor / service engineer" },
  { code: "reporting_manager", label: "Reporting manager" },
  { code: "master_data_admin", label: "Master-data administrator" },
  { code: "inventory_user", label: "Inventory / store user" },
  { code: "website_admin", label: "Website / content administrator" },
  { code: "system_admin", label: "System administrator" },
];

const STATUSES = ["active", "suspended", "pending_verification"];

export const metadata = { title: "Users" };

export const dynamic = "force-dynamic";

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string; updated?: string }>;
}) {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);
  const params = await searchParams;

  let users: UserAdmin[] = [];
  let teams: TeamAdmin[] = [];
  let coverage: ApprovalCoverage | null = null;
  let error: string | null = null;
  try {
    [users, teams, coverage] = await Promise.all([
      apiGet<UserAdmin[]>("/v1/users?limit=200", session.phone),
      apiGet<TeamAdmin[]>("/v1/teams", session.phone),
      apiGet<ApprovalCoverage>("/v1/admin/approval-coverage", session.phone),
    ]);
  } catch (err) {
    error = err instanceof Error ? err.message : "The users could not load.";
  }

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Staff accounts, roles and team membership. Role changes apply to the next request."
        meta={
          <>
            <span>{users.length}</span>
            <span className="meta-label">accounts</span>
          </>
        }
      />

      {params.created ? (
        <div className="banner banner-ok" role="status">
          User created.
        </div>
      ) : null}
      {params.updated ? (
        <div className="banner banner-ok" role="status">
          User updated.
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

      {coverage ? (
        <Panel
          id="approval-coverage"
          title="Approval coverage"
          aside={
            <StatusPill
              status={coverageStatusTone(coverage)}
              label={coverageStatusLabel(coverage)}
            />
          }
        >
          <p className="field-hint">
            Inventory approval roles are global. At least two active approvers
            are required in each group because a submitter can never approve
            their own movement.
          </p>
          <dl className="kv two-col">
            <div>
              <dt>Normal movements</dt>
              <dd>{coverageNormalDetail(coverage)}</dd>
            </div>
            <div>
              <dt>Negative-stock overrides</dt>
              <dd>{coverageOverrideDetail(coverage)}</dd>
            </div>
          </dl>
          {coverage.needs_attention ? (
            <div className="banner banner-warn" role="status">
              <strong>{coverageSummaryMessage(coverage)}</strong>{" "}
              <a className="inline-link" href="#new-staff-account">
                Add another approver
              </a>
            </div>
          ) : (
            <p className="field-hint">{coverageSummaryMessage(coverage)}</p>
          )}
          {coverage.active_approvers.length > 0 ? (
            <>
              <p className="field-hint">
                Active inventory approvers eligible to decide movements:
              </p>
              <ul className="plain-list approval-coverage-list">
                {coverage.active_approvers.map((approver) => (
                  <li key={approver.id}>
                    <strong>{approver.name}</strong>{" "}
                    <span className="queue-sub">
                      {approver.roles.map((role) => roleLabel(role)).join(", ")}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="muted">No active inventory approvers.</p>
          )}
        </Panel>
      ) : null}

      <Panel id="new-staff-account" title="New staff account">
        <form action={createUserAction} className="decision-form">
          <div className="field">
            <label htmlFor="new-user-phone">Phone</label>
            <input
              id="new-user-phone"
              name="phone"
              required
              maxLength={24}
              placeholder="+9198..."
            />
          </div>
          <div className="field">
            <label htmlFor="new-user-name">Name</label>
            <input id="new-user-name" name="name" required maxLength={200} />
          </div>
          <div className="field">
            <label htmlFor="new-user-email">Email</label>
            <input id="new-user-email" name="email" type="email" maxLength={320} />
          </div>
          <div className="field">
            <label htmlFor="new-user-code">Employee code</label>
            <input id="new-user-code" name="employee_code" maxLength={50} />
          </div>
          <div className="field">
            <label htmlFor="new-user-team">Team</label>
            <select id="new-user-team" name="team_id" defaultValue="">
              <option value="">No team</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="field-group">
            <legend>Roles</legend>
            {ROLE_OPTIONS.map((role) => (
              <label key={role.code} className="field-check">
                <input type="checkbox" name="roles" value={role.code} />
                {role.label}
              </label>
            ))}
          </fieldset>
          <div className="decision-actions">
            <button type="submit" className="btn btn-primary">
              Create user
            </button>
          </div>
        </form>
      </Panel>

      {users.map((user) => (
        <Panel
          key={user.id}
          title={user.name}
          aside={<StatusPill status={user.status} />}
        >
          <p className="muted">
            {user.phone}
            {user.email ? ` · ${user.email}` : ""}
            {user.employee_code ? ` · ${user.employee_code}` : ""}
            {user.is_break_glass ? " · break-glass" : ""}
          </p>
          <form action={updateUserAction} className="decision-form">
            <input type="hidden" name="userId" value={user.id} />
            <div className="field">
              <label htmlFor={`name-${user.id}`}>Name</label>
              <input
                id={`name-${user.id}`}
                name="name"
                required
                maxLength={200}
                defaultValue={user.name}
              />
            </div>
            <div className="field">
              <label htmlFor={`status-${user.id}`}>Status</label>
              <select
                id={`status-${user.id}`}
                name="status"
                defaultValue={user.status}
              >
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor={`team-${user.id}`}>Team</label>
              <select
                id={`team-${user.id}`}
                name="team_id"
                defaultValue={user.team?.id ?? ""}
              >
                <option value="">No team</option>
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </div>
            <fieldset className="field-group">
              <legend>Roles</legend>
              {ROLE_OPTIONS.map((role) => (
                <label key={role.code} className="field-check">
                  <input
                    type="checkbox"
                    name="roles"
                    value={role.code}
                    defaultChecked={user.roles.includes(role.code)}
                  />
                  {role.label}
                </label>
              ))}
            </fieldset>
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

import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { StatusPill } from "@/components/StatusPill";
import { ROLE_LABELS, roleLabel } from "@/domain/access";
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
import {
  canonicalRoleDisplayNames,
  ROLE_DISPLAY_NOTE,
} from "@/lib/users-admin";

import {
  UserCreateForm,
  UserEditForm,
} from "@/components/AdminUserForms";

export const metadata = { title: "Users" };

export const dynamic = "force-dynamic";

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    created?: string;
    updated?: string;
    edit?: string;
    q?: string;
    role?: string;
    status?: string;
    team?: string;
    deactivate?: string;
    activate?: string;
  }>;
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
  const query = (params.q ?? "").trim().toLowerCase();
  const roleFilter = (params.role ?? "").trim();
  const statusFilter = (params.status ?? "").trim();
  const teamFilter = (params.team ?? "").trim();
  const filteredUsers = users.filter((user) => {
    const matchesQuery =
      !query ||
      user.name.toLowerCase().includes(query) ||
      user.phone.toLowerCase().includes(query) ||
      (user.email ?? "").toLowerCase().includes(query) ||
      (user.employee_code ?? "").toLowerCase().includes(query);
    const matchesRole = !roleFilter || user.roles.includes(roleFilter);
    const matchesStatus = !statusFilter || user.status === statusFilter;
    const matchesTeam = !teamFilter || user.team?.id === teamFilter;
    return matchesQuery && matchesRole && matchesStatus && matchesTeam;
  });
  const selectedTeam = teamFilter
    ? (teams.find((team) => team.id === teamFilter) ?? null)
    : null;
  const hasFilters = Boolean(query || roleFilter || statusFilter || teamFilter);
  const validEditId =
    params.edit && /^[A-Za-z0-9_-]{1,64}$/.test(params.edit)
      ? params.edit
      : null;
  const selectedUser = validEditId
    ? (users.find((user) => user.id === validEditId) ?? null)
    : null;
  const editNotFound = Boolean(params.edit) && !error && !selectedUser;
  const editFormKey = selectedUser
    ? [
        selectedUser.id,
        selectedUser.name,
        selectedUser.status,
        selectedUser.roles.join(","),
        selectedUser.team?.id ?? "",
      ].join(":")
    : "";

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Console and field accounts, assigned roles and active status. Role changes apply to the next request."
        meta={
          <>
            <span>
              {hasFilters
                ? `${filteredUsers.length} of ${users.length}`
                : users.length}
            </span>
            <span className="meta-label">accounts</span>
            <a className="btn btn-primary add-user-cta" href="#new-staff-account">
              Add user
            </a>
          </>
        }
      />

      {params.created ? (
        <div className="banner banner-ok" role="status">
          <strong>User created.</strong>
        </div>
      ) : null}
      {params.updated ? (
        <div className="banner banner-ok" role="status">
          <strong>User updated.</strong>
        </div>
      ) : null}
      {params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
        </div>
      ) : null}
      {editNotFound ? (
        <div className="banner banner-warn" role="status">
          That account could not be found. Choose Edit from the accounts list.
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
            <p className="field-hint approval-coverage-approvers">
              Active inventory approvers eligible to decide movements:{" "}
              {coverage.active_approvers.map((approver, index) => (
                <span key={approver.id}>
                  {index > 0 ? " · " : null}
                  <strong>{approver.name}</strong>{" "}
                  <span className="queue-sub">
                    {approver.roles.map((role) => roleLabel(role)).join(", ")}
                  </span>
                </span>
              ))}
            </p>
          ) : (
            <p className="muted">No active inventory approvers.</p>
          )}
        </Panel>
      ) : null}

      <form
        className="queue-toolbar admin-users-filters"
        action="/admin/users"
        method="get"
      >
        <div className="field">
          <label htmlFor="users-search">Search</label>
          <input
            id="users-search"
            name="q"
            defaultValue={params.q ?? ""}
            maxLength={200}
            placeholder="Name or phone"
          />
        </div>
        <div className="field">
          <label htmlFor="users-role">Role</label>
          <select id="users-role" name="role" defaultValue={roleFilter}>
            <option value="">All roles</option>
            {Object.entries(ROLE_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="users-status">Status</label>
          <select id="users-status" name="status" defaultValue={statusFilter}>
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="pending_verification">Pending verification</option>
          </select>
        </div>
        {teamFilter ? <input type="hidden" name="team" value={teamFilter} /> : null}
        <div className="decision-actions">
          <button className="btn" type="submit">
            Apply filters
          </button>
          {hasFilters ? (
            <a className="btn" href="/admin/users">
              Clear
            </a>
          ) : null}
        </div>
      </form>
      {selectedTeam ? (
        <p className="field-hint admin-users-team-filter" role="status">
          Showing members of <strong>{selectedTeam.name}</strong> ·{" "}
          {selectedTeam.member_count} member
          {selectedTeam.member_count === 1 ? "" : "s"}. To change a member’s
          team, open the account’s Edit card and choose a Team.{" "}
          <a className="inline-link" href="/admin/users">
            Clear team filter
          </a>
        </p>
      ) : null}

      <div className="split-2">
        <div>
          {selectedUser ? (
            <Panel
              key={editFormKey}
              id={`user-${selectedUser.id}`}
              title={selectedUser.name}
              aside={<StatusPill status={selectedUser.status} />}
            >
              <UserEditForm
                key={editFormKey}
                user={selectedUser}
                teams={teams}
                initialStatus={
                  params.deactivate && selectedUser.status === "active"
                    ? "suspended"
                    : params.activate && selectedUser.status !== "active"
                      ? "active"
                      : undefined
                }
                focusStatus={Boolean(params.deactivate || params.activate)}
              />
            </Panel>
          ) : (
            <Panel
              id="new-staff-account"
              title="New staff account"
              aside={
                <span className="meta-label">Creates an active account</span>
              }
            >
              <UserCreateForm teams={teams} />
            </Panel>
          )}
        </div>
        {selectedUser ? (
          <aside className="case-side">
            <Panel title="What saving does">
              <dl className="kv one-col kv-small">
                <div>
                  <dt>Applies from</dt>
                  <dd>The user&apos;s next request</dd>
                </div>
                <div>
                  <dt>Recorded in</dt>
                  <dd>Audit trail — actor, before → after</dd>
                </div>
                <div>
                  <dt>Your own account</dt>
                  <dd>You cannot change your own roles or status</dd>
                </div>
                <div>
                  <dt>Coverage guard</dt>
                  <dd>
                    Blocked if fewer than two active approvers would remain
                  </dd>
                </div>
              </dl>
            </Panel>
            <Panel
              title="After an edit"
              aside={<span className="panel-aside">Saved message</span>}
            >
              <div className="banner banner-ok panel-example">
                <strong>User updated.</strong>
              </div>
              <p className="panel-note">
                The page reloads with the same banner pattern and the account
                card shows the new values. Status &ldquo;suspended&rdquo; is how
                an account is deactivated.
              </p>
            </Panel>
            <Panel title="Deactivate vs delete">
              <p className="panel-note">
                There is no delete on this page. Suspending the account keeps
                its history, tickets and audit references intact while blocking
                new sign-ins.
              </p>
            </Panel>
          </aside>
        ) : (
        <aside className="case-side">
          <Panel
            title="Accounts"
            aside={
              <span className="panel-aside">
                {filteredUsers.length}{" "}
                {filteredUsers.length === 1 ? "account" : "accounts"} · excerpt
                · each row opens its edit card
              </span>
            }
          >
            {users.length > 0 && filteredUsers.length > 0 ? (
              <div className="accounts-table-wrap" id="accounts-table">
                <table className="accounts-table">
                  <thead>
                    <tr>
                      <th>Name / phone</th>
                      <th>Role</th>
                      <th>Status</th>
                      <th>Team</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((user) => (
                      <tr key={user.id}>
                        <td data-label="Name / phone">
                          <a
                            className="accounts-edit-link"
                            href={`?edit=${user.id}#user-${user.id}`}
                          >
                            <span className="cell-main">{user.name}</span>
                            <span className="cell-sub mono">{user.phone}</span>
                          </a>
                        </td>
                        <td data-label="Role">
                          <span className="accounts-roles">
                            {user.roles.length > 0
                              ? user.roles.map((role) => (
                                  <span className="role-tag" key={role}>
                                    {roleLabel(role)}
                                  </span>
                                ))
                              : roleLabel("field_visitor")}
                          </span>
                        </td>
                        <td data-label="Status">
                          <StatusPill status={user.status} />
                        </td>
                        <td data-label="Team">{user.team?.name ?? "—"}</td>
                        <td data-label="Actions">
                          <span className="accounts-actions">
                            <a
                              className="inline-link row-action-link"
                              href={`?edit=${user.id}#user-${user.id}`}
                            >
                              Edit
                            </a>
                            <a
                              className="inline-link row-action-link"
                              href={`?edit=${user.id}&${
                                user.status === "active"
                                  ? "deactivate=1"
                                  : "activate=1"
                              }#user-${user.id}`}
                            >
                              {user.status === "active"
                                ? "Deactivate"
                                : "Reactivate"}
                            </a>
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : users.length === 0 ? (
              <p className="muted">No accounts yet.</p>
            ) : (
              <div className="empty" role="status">
                <strong>No accounts match these filters.</strong>
                <span>Adjust the search, role, status or team filter.</span>
                <a className="btn" href="/admin/users">
                  Clear filters
                </a>
              </div>
            )}
          </Panel>
          <Panel title="Before you create">
            <div className="accounts-callouts">
              <div className="callout">
                <strong>Role changes apply from the next request</strong>
                <p>
                  The dashboard reads role claims from the session; the API
                  re-reads the user&apos;s roles from the database on each
                  call. Changes are recorded in the audit trail.
                </p>
              </div>
              <div className="callout">
                <strong>Keep coverage covered</strong>
                <p>
                  At least two active inventory approvers and two active
                  override approvers must stay active. Check Approval coverage
                  before you suspend an account or remove an inventory role.
                </p>
              </div>
            </div>
          </Panel>
        </aside>
        )}
      </div>

      <Panel id="role-display" title="Role display">
        <p className="panel-note">{ROLE_DISPLAY_NOTE.intro}</p>
        <ul className="role-display-list">
          {canonicalRoleDisplayNames().map((name) => (
            <li key={name}>
              <span className="role-tag">{name}</span>
            </li>
          ))}
        </ul>
        <p className="panel-note">{ROLE_DISPLAY_NOTE.implicitFieldVisitor}</p>
        <p className="panel-note">{ROLE_DISPLAY_NOTE.accountsRole}</p>
      </Panel>
    </>
  );
}

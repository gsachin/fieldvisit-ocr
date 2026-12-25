import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { SYSTEM_ADMIN_ROLES, requireRole } from "@/infrastructure/auth";
import type { TeamAdmin, UserAdmin } from "@/domain/types";

import { createTeamAction, updateTeamAction } from "./actions";

export const metadata = { title: "Teams" };

export const dynamic = "force-dynamic";

export default async function TeamsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; created?: string; updated?: string }>;
}) {
  const session = await requireRole(SYSTEM_ADMIN_ROLES);
  const params = await searchParams;

  let teams: TeamAdmin[] = [];
  let users: UserAdmin[] = [];
  let error: string | null = null;
  try {
    [teams, users] = await Promise.all([
      apiGet<TeamAdmin[]>("/v1/teams", session.phone),
      apiGet<UserAdmin[]>("/v1/users?limit=200", session.phone),
    ]);
  } catch (err) {
    error = err instanceof Error ? err.message : "The teams could not load.";
  }

  const managers = users.filter((user) => user.status === "active");

  return (
    <>
      <PageHeader
        title="Teams"
        subtitle="Teams and the manager whose approvals and scope apply to their members."
        meta={
          <>
            <span>{teams.length}</span>
            <span className="meta-label">teams</span>
          </>
        }
      />

      {params.created ? (
        <div className="banner banner-ok" role="status">
          Team created.
        </div>
      ) : null}
      {params.updated ? (
        <div className="banner banner-ok" role="status">
          Team updated.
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

      <Panel title="New team">
        <form action={createTeamAction} className="decision-form">
          <div className="field">
            <label htmlFor="new-team-name">Name</label>
            <input id="new-team-name" name="name" required maxLength={120} />
          </div>
          <div className="field">
            <label htmlFor="new-team-manager">Manager</label>
            <select id="new-team-manager" name="manager_user_id" defaultValue="">
              <option value="">No manager</option>
              {managers.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.name}
                </option>
              ))}
            </select>
          </div>
          <div className="decision-actions">
            <button type="submit" className="btn btn-primary">
              Create team
            </button>
          </div>
        </form>
      </Panel>

      {teams.map((team) => (
        <Panel
          key={team.id}
          title={team.name}
          aside={
            <span className="meta-label">
              {team.member_count} member{team.member_count === 1 ? "" : "s"}
            </span>
          }
        >
          <form action={updateTeamAction} className="decision-form">
            <input type="hidden" name="teamId" value={team.id} />
            <div className="field">
              <label htmlFor={`team-name-${team.id}`}>Name</label>
              <input
                id={`team-name-${team.id}`}
                name="name"
                required
                maxLength={120}
                defaultValue={team.name}
              />
            </div>
            <div className="field">
              <label htmlFor={`team-manager-${team.id}`}>Manager</label>
              <select
                id={`team-manager-${team.id}`}
                name="manager_user_id"
                defaultValue={team.manager_user_id ?? ""}
              >
                <option value="">No manager</option>
                {managers.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.name}
                  </option>
                ))}
              </select>
            </div>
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

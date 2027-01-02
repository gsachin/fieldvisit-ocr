import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { SYSTEM_ADMIN_ROLES, requireRole } from "@/infrastructure/auth";
import type { TeamAdmin, UserAdmin } from "@/domain/types";

import {
  TeamCreateForm,
  TeamEditForm,
} from "@/components/AdminTeamForms";
import {
  activeManagerOptions,
  teamCardSummary,
  teamMembersHref,
} from "@/lib/teams-admin";

export const metadata = { title: "Teams" };

export const dynamic = "force-dynamic";

export default async function TeamsPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    created?: string;
    updated?: string;
    edit?: string;
  }>;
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

  const managers = activeManagerOptions(users);
  const validEditId =
    params.edit && /^[A-Za-z0-9_-]{1,64}$/.test(params.edit)
      ? params.edit
      : null;
  const selectedTeam = validEditId
    ? (teams.find((team) => team.id === validEditId) ?? null)
    : null;
  const editNotFound = Boolean(params.edit) && !error && !selectedTeam;
  const editFormKey = selectedTeam
    ? [
        selectedTeam.id,
        selectedTeam.name,
        selectedTeam.manager_user_id ?? "",
        selectedTeam.member_count,
      ].join(":")
    : "";

  return (
    <>
      <PageHeader
        title="Teams"
        subtitle="Service teams and who manages them. Team scope controls which tickets a manager sees."
        meta={
          <>
            <span>{teams.length}</span>
            <span className="meta-label">teams</span>
          </>
        }
      />

      {params.created ? (
        <div className="banner banner-ok" role="status">
          <strong>Team created.</strong>
        </div>
      ) : null}
      {params.updated ? (
        <div className="banner banner-ok" role="status">
          <strong>Team updated.</strong>
        </div>
      ) : null}
      {params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
        </div>
      ) : null}
      {editNotFound ? (
        <div className="banner banner-warn" role="status">
          That team could not be found. Choose Edit team from the list.
        </div>
      ) : null}
      {error ? (
        <div className="banner banner-error" role="alert">
          {error}
        </div>
      ) : null}

      <div className="split-2">
        <div>
          {selectedTeam ? (
            <Panel
              key={editFormKey}
              id={`team-${selectedTeam.id}`}
              title={selectedTeam.name}
              aside={
                <span className="panel-aside">
                  {selectedTeam.member_count}{" "}
                  {selectedTeam.member_count === 1 ? "member" : "members"} · edit
                </span>
              }
            >
              <TeamEditForm
                key={editFormKey}
                team={selectedTeam}
                managers={managers}
              />
            </Panel>
          ) : null}
          <Panel
            id="new-team"
            title="New team"
            aside={<span className="panel-aside">Creates an empty team</span>}
          >
            <TeamCreateForm managers={managers} />
          </Panel>
        </div>
        <aside className="case-side">
          <Panel
            title="Teams"
            aside={
              <span className="panel-aside">
                {teams.length} {teams.length === 1 ? "team" : "teams"}
              </span>
            }
          >
            {teams.length > 0 ? (
              <div className="team-card-list">
                {teams.map((team) => (
                  <div
                    className={`team-list-card${
                      selectedTeam?.id === team.id ? " team-list-card-selected" : ""
                    }`}
                    key={team.id}
                  >
                    <div className="team-list-main">
                      <div className="team-list-title">{team.name}</div>
                      <div className="team-list-sub">
                        {teamCardSummary(team)}
                      </div>
                    </div>
                    <span className="team-card-actions">
                      <a
                        className="inline-link team-edit-link"
                        href={`?edit=${team.id}#team-${team.id}`}
                      >
                        Edit team
                      </a>
                      <a
                        className="inline-link team-members-link"
                        href={teamMembersHref(team.id)}
                      >
                        Manage members
                      </a>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted">No teams yet.</p>
            )}
          </Panel>
          <Panel title="Members are not added here">
            <p className="panel-note">
              Team membership is set on each person: open <strong>Users</strong>,
              edit the account and choose the <strong>Team</strong>. The member
              count on each team card updates from those assignments — creating
              a team does not add members.
            </p>
          </Panel>
        </aside>
      </div>
    </>
  );
}

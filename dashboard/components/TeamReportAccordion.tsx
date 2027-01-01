"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { roleLabel } from "@/domain/access";
import type { TeamReportRow } from "@/domain/types";
import { statusLabel } from "@/lib/format";
import {
  TEAM_ORDER_OPTIONS,
  TEAM_SORT_OPTIONS,
  teamSortHref,
  teamWarningLabel,
  withTeamOpenStateQuery,
  type TeamOpenState,
} from "@/lib/reports";

export interface TeamReportAccordionProps {
  items: TeamReportRow[];
  filters: Record<string, string>;
  sort: string;
  order: string;
  initialOpen: string[] | "all" | null;
}

function resolveInitialOpen(
  items: TeamReportRow[],
  initialOpen: string[] | "all" | null,
): Set<string> {
  const known = new Set(items.map((item) => item.team_id));
  if (initialOpen === "all") return new Set(known);
  if (initialOpen) {
    return new Set(initialOpen.filter((teamId) => known.has(teamId)));
  }
  if (items.length <= 3) return new Set(known);
  return new Set();
}

export function TeamReportAccordion({
  items,
  filters,
  sort,
  order,
  initialOpen,
}: TeamReportAccordionProps) {
  const router = useRouter();
  const [openIds, setOpenIds] = useState<Set<string>>(() =>
    resolveInitialOpen(items, initialOpen),
  );
  const [expandedAll, setExpandedAll] = useState(initialOpen === "all");

  function currentOpenState(): TeamOpenState {
    return expandedAll ? "all" : [...openIds].sort();
  }

  function persistOpen(next: Set<string>, all: boolean) {
    if (typeof window === "undefined") return;
    const state: TeamOpenState = all ? "all" : [...next].sort();
    const query = withTeamOpenStateQuery(window.location.search, state);
    window.history.replaceState(
      null,
      "",
      query ? `${window.location.pathname}?${query}` : window.location.pathname,
    );
  }

  function toggleTeam(teamId: string) {
    const next = new Set(openIds);
    if (next.has(teamId)) next.delete(teamId);
    else next.add(teamId);
    setOpenIds(next);
    setExpandedAll(false);
    persistOpen(next, false);
  }

  function expandAll() {
    const next = new Set(items.map((item) => item.team_id));
    setOpenIds(next);
    setExpandedAll(true);
    persistOpen(next, true);
  }

  function collapseAll() {
    const next = new Set<string>();
    setOpenIds(next);
    setExpandedAll(false);
    persistOpen(next, false);
  }

  function changeSort(nextSort: string, nextOrder: string) {
    router.push(
      teamSortHref(filters, nextSort, nextOrder, currentOpenState()),
    );
  }

  return (
    <section className="team-report" aria-label="Teams report">
      <div className="team-report-toolbar">
        <div className="decision-actions">
          <button type="button" className="btn" onClick={expandAll}>
            Expand all
          </button>
          <button type="button" className="btn" onClick={collapseAll}>
            Collapse all
          </button>
        </div>
        <div className="team-report-sort">
          <label htmlFor="team-report-sort">Sort teams by</label>
          <select
            id="team-report-sort"
            value={sort}
            onChange={(event) => changeSort(event.target.value, order)}
          >
            {TEAM_SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <label htmlFor="team-report-order">Order</label>
          <select
            id="team-report-order"
            value={order}
            onChange={(event) => changeSort(sort, event.target.value)}
          >
            {TEAM_ORDER_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="team-accordion-list">
        {items.map((team) => {
          const isOpen = expandedAll || openIds.has(team.team_id);
          const panelId = `team-panel-${team.team_id}`;
          return (
            <article key={team.team_id} className="team-accordion-item">
              <h2 className="team-accordion-heading">
                <button
                  type="button"
                  className="team-accordion-toggle"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  onClick={() => toggleTeam(team.team_id)}
                >
                  <span className="team-accordion-chevron" aria-hidden="true">
                    {isOpen ? "▾" : "▸"}
                  </span>
                  <span className="team-accordion-title">
                    <strong>{team.team_name}</strong>
                    <span className="team-accordion-manager">
                      {team.manager ? (
                        <>
                          <span>Manager: {team.manager.name}</span>
                          {team.manager.roles.length > 0 ? (
                            <span className="team-role-badges">
                              {team.manager.roles.map((role) => (
                                <span key={role} className="role-badge">
                                  {roleLabel(role)}
                                </span>
                              ))}
                            </span>
                          ) : null}
                        </>
                      ) : (
                        "Manager: — (no manager assigned)"
                      )}
                    </span>
                    {team.warnings.length > 0 ? (
                      <span className="team-warning-list">
                        {team.warnings.map((warning) => (
                          <span
                            key={warning}
                            className="team-warning-chip"
                            title={teamWarningLabel(warning)}
                          >
                            {teamWarningLabel(warning)}
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </span>
                  <span className="team-accordion-count">
                    {team.reportee_count}{" "}
                    {team.reportee_count === 1 ? "reportee" : "reportees"}
                  </span>
                </button>
              </h2>

              {isOpen ? (
                <div id={panelId} className="team-accordion-panel">
                  {team.manager ? (
                    <div className="team-manager-block">
                      <h3>Manager</h3>
                      <p>
                        <strong>{team.manager.name}</strong>{" "}
                        <span className="muted">
                          {statusLabel(team.manager.status)}
                        </span>
                      </p>
                      <div className="team-role-badges">
                        {team.manager.roles.length > 0 ? (
                          team.manager.roles.map((role) => (
                            <span key={role} className="role-badge">
                              {roleLabel(role)}
                            </span>
                          ))
                        ) : (
                          <span className="muted">No roles assigned</span>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="field-hint">
                      No manager assigned. Assign one from Users &amp; Teams
                      administration to route approvals and team scope.
                    </p>
                  )}

                  <h3>Reportees</h3>
                  {team.reportees.length === 0 ? (
                    <p className="muted">No reportees in this team.</p>
                  ) : (
                    <div
                      className="report-table-wrap team-reportee-wrap"
                      tabIndex={0}
                      role="region"
                      aria-label={`${team.team_name} reportees, horizontally scrollable`}
                    >
                      <table className="report-table team-reportee-table">
                        <thead>
                          <tr>
                            <th scope="col">Reportee</th>
                            <th scope="col">Roles</th>
                            <th scope="col">Status</th>
                            <th scope="col">Other teams</th>
                          </tr>
                        </thead>
                        <tbody>
                          {team.reportees.map((reportee) => (
                            <tr key={reportee.user_id}>
                              <td data-label="Reportee">
                                <strong>{reportee.name}</strong>
                              </td>
                              <td data-label="Roles">
                                {reportee.roles.length > 0 ? (
                                  <span className="team-role-badges">
                                    {reportee.roles.map((role) => (
                                      <span key={role} className="role-badge">
                                        {roleLabel(role)}
                                      </span>
                                    ))}
                                  </span>
                                ) : (
                                  <span className="muted">—</span>
                                )}
                              </td>
                              <td data-label="Status">
                                {statusLabel(reportee.status)}
                              </td>
                              <td data-label="Other teams">
                                {reportee.other_team_names.length > 0
                                  ? reportee.other_team_names.join(", ")
                                  : "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}

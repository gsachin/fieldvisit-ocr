"use client";

import {
  startTransition,
  useActionState,
  useState,
  type FormEvent,
} from "react";

import {
  createTeamAction,
  updateTeamAction,
} from "@/app/(app)/admin/teams/actions";
import type { TeamAdmin } from "@/domain/types";
import {
  emptyTeamFormValues,
  initialTeamFormState,
  TEAM_FIELD_HINTS,
  teamFormValuesFromTeam,
  type TeamFormState,
  type TeamFormValues,
  type TeamManagerOption,
} from "@/lib/teams-admin";

function TeamErrorPanel({ state }: { state: TeamFormState | null }) {
  if (!state?.error) return null;
  return (
    <div className="banner banner-error" role="alert">
      <strong>{state.error}</strong>
      {state.bannerNote ? <> {state.bannerNote}</> : null}
    </div>
  );
}

function FieldError({
  id,
  message,
}: {
  id: string;
  message: string | undefined;
}) {
  if (!message) return null;
  return (
    <p className="field-error" id={id} role="alert">
      {message}
    </p>
  );
}

export function TeamCreateForm({
  managers,
}: {
  managers: TeamManagerOption[];
}) {
  const [state, formAction, pending] = useActionState<TeamFormState, FormData>(
    createTeamAction,
    initialTeamFormState(),
  );
  const [values, setValues] = useState<TeamFormValues>(emptyTeamFormValues);
  const [dismissedState, setDismissedState] = useState<TeamFormState | null>(
    null,
  );
  const visibleState = state.error && state !== dismissedState ? state : null;
  const fieldErrors = visibleState?.fieldErrors ?? {};

  function update<K extends keyof TeamFormValues>(
    key: K,
    value: TeamFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
    setDismissedState(state);
  }

  function handleCancel() {
    setValues(emptyTeamFormValues());
    setDismissedState(state);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => {
      formAction(data);
    });
  }

  return (
    <form
      className="decision-form"
      onSubmit={handleSubmit}
      noValidate
      aria-busy={pending}
    >
      <TeamErrorPanel state={visibleState} />
      <div className="field">
        <label htmlFor="new-team-name">
          Name <span className="req" aria-hidden="true">*</span>
        </label>
        <input
          id="new-team-name"
          name="name"
          required
          maxLength={120}
          placeholder="Team name"
          value={values.name}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.name)}
          aria-describedby={
            fieldErrors.name ? "new-team-name-error" : undefined
          }
          onChange={(event) => update("name", event.target.value)}
        />
        <FieldError id="new-team-name-error" message={fieldErrors.name} />
      </div>
      <div className="field">
        <label htmlFor="new-team-manager">Manager</label>
        <select
          id="new-team-manager"
          name="manager_user_id"
          value={values.manager_user_id}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.manager_user_id)}
          aria-describedby={`new-team-manager-hint${
            fieldErrors.manager_user_id ? " new-team-manager-error" : ""
          }`}
          onChange={(event) => update("manager_user_id", event.target.value)}
        >
          <option value="">No manager</option>
          {managers.map((manager) => (
            <option key={manager.id} value={manager.id}>
              {manager.label}
            </option>
          ))}
        </select>
        <span className="field-hint" id="new-team-manager-hint">
          {TEAM_FIELD_HINTS.createManager}
        </span>
        <FieldError
          id="new-team-manager-error"
          message={fieldErrors.manager_user_id}
        />
      </div>
      <div className="decision-actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          Create team
        </button>
        <button
          type="button"
          className="btn"
          disabled={pending}
          onClick={handleCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function TeamEditForm({
  team,
  managers,
}: {
  team: TeamAdmin;
  managers: TeamManagerOption[];
}) {
  const initialValues = teamFormValuesFromTeam(team, managers);
  const [state, formAction, pending] = useActionState<TeamFormState, FormData>(
    updateTeamAction,
    initialTeamFormState(initialValues),
  );
  const [values, setValues] = useState<TeamFormValues>(initialValues);
  const [dismissedState, setDismissedState] = useState<TeamFormState | null>(
    null,
  );
  const visibleState = state.error && state !== dismissedState ? state : null;
  const fieldErrors = visibleState?.fieldErrors ?? {};
  const managerHintId = `team-manager-hint-${team.id}`;

  function update<K extends keyof TeamFormValues>(
    key: K,
    value: TeamFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
    setDismissedState(state);
  }

  function handleCancel() {
    setValues(teamFormValuesFromTeam(team, managers));
    setDismissedState(state);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => {
      formAction(data);
    });
  }

  return (
    <form
      className="decision-form"
      onSubmit={handleSubmit}
      noValidate
      aria-busy={pending}
    >
      <TeamErrorPanel state={visibleState} />
      <input type="hidden" name="teamId" value={team.id} />
      <div className="field">
        <label htmlFor={`team-name-${team.id}`}>
          Team name <span className="req" aria-hidden="true">*</span>
        </label>
        <input
          id={`team-name-${team.id}`}
          name="name"
          required
          maxLength={120}
          value={values.name}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.name)}
          aria-describedby={
            fieldErrors.name ? `team-name-error-${team.id}` : undefined
          }
          onChange={(event) => update("name", event.target.value)}
        />
        <FieldError
          id={`team-name-error-${team.id}`}
          message={fieldErrors.name}
        />
      </div>
      <div className="field">
        <label htmlFor={`team-manager-${team.id}`}>Manager</label>
        <select
          id={`team-manager-${team.id}`}
          name="manager_user_id"
          value={values.manager_user_id}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.manager_user_id)}
          aria-describedby={`${managerHintId}${
            fieldErrors.manager_user_id
              ? ` team-manager-error-${team.id}`
              : ""
          }`}
          onChange={(event) => update("manager_user_id", event.target.value)}
        >
          <option value="">No manager</option>
          {managers.map((manager) => (
            <option key={manager.id} value={manager.id}>
              {manager.label}
            </option>
          ))}
        </select>
        <span className="field-hint" id={managerHintId}>
          {TEAM_FIELD_HINTS.editManager}
        </span>
        <FieldError
          id={`team-manager-error-${team.id}`}
          message={fieldErrors.manager_user_id}
        />
      </div>
      <div className="decision-actions">
        <button type="submit" className="btn btn-primary" disabled={pending}>
          Save changes
        </button>
        <button
          type="button"
          className="btn"
          disabled={pending}
          onClick={handleCancel}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

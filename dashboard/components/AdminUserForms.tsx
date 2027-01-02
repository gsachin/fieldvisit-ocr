"use client";

import {
  startTransition,
  useActionState,
  useEffect,
  useState,
  type FormEvent,
} from "react";

import {
  createUserAction,
  updateUserAction,
} from "@/app/(app)/admin/users/actions";
import type { TeamAdmin, UserAdmin } from "@/domain/types";
import {
  emptyUserFormValues,
  initialUserFormState,
  ROLE_OPTIONS,
  USER_FIELD_HINTS,
  USER_STATUSES,
  userFormValuesFromUser,
  userStatusLabel,
  type UserFormState,
  type UserFormValues,
} from "@/lib/users-admin";

function UserErrorPanel({ state }: { state: UserFormState | null }) {
  if (!state?.error) return null;
  return (
    <div className="user-error-panel">
      <div className="banner banner-error" role="alert">
        <strong>{state.error}</strong>
        {state.bannerNote ? <> {state.bannerNote}</> : null}
      </div>
      {state.anatomy ? (
        <dl className="kv one-col kv-small user-error-anatomy">
          <div>
            <dt>What happened</dt>
            <dd>{state.anatomy.whatHappened}</dd>
          </div>
          <div>
            <dt>Why</dt>
            <dd>{state.anatomy.why}</dd>
          </div>
          <div>
            <dt>What to do</dt>
            <dd>{state.anatomy.whatToDo}</dd>
          </div>
          {state.anatomy.extra?.map((row) => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {state.errorCode === "APPROVER_COVERAGE_REQUIRED" ? (
        <p className="field-hint user-error-link">
          <a className="inline-link" href="#approval-coverage">
            View approval coverage
          </a>
        </p>
      ) : null}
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

export function UserCreateForm({ teams }: { teams: TeamAdmin[] }) {
  const [state, formAction, pending] = useActionState<UserFormState, FormData>(
    createUserAction,
    initialUserFormState(),
  );
  const [values, setValues] = useState<UserFormValues>(emptyUserFormValues);
  const [dismissedState, setDismissedState] = useState<UserFormState | null>(
    null,
  );
  const visibleState = state.error && state !== dismissedState ? state : null;
  const fieldErrors = visibleState?.fieldErrors ?? {};

  function update<K extends keyof UserFormValues>(
    key: K,
    value: UserFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
    setDismissedState(state);
  }

  function toggleRole(code: string, checked: boolean) {
    setValues((current) => ({
      ...current,
      roles: checked
        ? Array.from(new Set([...current.roles, code]))
        : current.roles.filter((role) => role !== code),
    }));
    setDismissedState(state);
  }

  function handleCancel() {
    setValues(emptyUserFormValues());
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
      <UserErrorPanel state={visibleState} />
      <div className="field-row">
        <div className="field">
          <label htmlFor="new-user-phone">
            Phone <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="new-user-phone"
            name="phone"
            required
            maxLength={24}
            placeholder="+9198..."
            value={values.phone}
            disabled={pending}
            aria-invalid={Boolean(fieldErrors.phone)}
            aria-describedby={`new-user-phone-hint${
              fieldErrors.phone ? " new-user-phone-error" : ""
            }`}
            onChange={(event) => update("phone", event.target.value)}
          />
          <span className="field-hint" id="new-user-phone-hint">
            {USER_FIELD_HINTS.phone}
          </span>
          <FieldError
            id="new-user-phone-error"
            message={fieldErrors.phone}
          />
        </div>
        <div className="field">
          <label htmlFor="new-user-name">
            Name <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="new-user-name"
            name="name"
            required
            maxLength={200}
            value={values.name}
            disabled={pending}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={
              fieldErrors.name ? "new-user-name-error" : undefined
            }
            onChange={(event) => update("name", event.target.value)}
          />
          <FieldError id="new-user-name-error" message={fieldErrors.name} />
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="new-user-email">Email</label>
          <input
            id="new-user-email"
            name="email"
            type="email"
            maxLength={320}
            value={values.email}
            disabled={pending}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={`new-user-email-hint${
              fieldErrors.email ? " new-user-email-error" : ""
            }`}
            onChange={(event) => update("email", event.target.value)}
          />
          <span className="field-hint" id="new-user-email-hint">
            {USER_FIELD_HINTS.email}
          </span>
          <FieldError id="new-user-email-error" message={fieldErrors.email} />
        </div>
        <div className="field">
          <label htmlFor="new-user-code">Employee code</label>
          <input
            id="new-user-code"
            name="employee_code"
            maxLength={50}
            value={values.employee_code}
            disabled={pending}
            aria-invalid={Boolean(fieldErrors.employee_code)}
            aria-describedby={`new-user-code-hint${
              fieldErrors.employee_code ? " new-user-code-error" : ""
            }`}
            onChange={(event) =>
              update("employee_code", event.target.value)
            }
          />
          <span className="field-hint" id="new-user-code-hint">
            {USER_FIELD_HINTS.employee_code}
          </span>
          <FieldError
            id="new-user-code-error"
            message={fieldErrors.employee_code}
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor="new-user-team">Team</label>
        <select
          id="new-user-team"
          name="team_id"
          value={values.team_id}
          disabled={pending}
          aria-invalid={Boolean(fieldErrors.team_id)}
          aria-describedby={`new-user-team-hint${
            fieldErrors.team_id ? " new-user-team-error" : ""
          }`}
          onChange={(event) => update("team_id", event.target.value)}
        >
          <option value="">No team</option>
          {teams.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
        <span className="field-hint" id="new-user-team-hint">
          {USER_FIELD_HINTS.team}
        </span>
        <FieldError id="new-user-team-error" message={fieldErrors.team_id} />
      </div>
      <fieldset className="field-group">
        <legend>Roles</legend>
        {ROLE_OPTIONS.map((role) => (
          <label key={role.code} className="field-check">
            <input
              type="checkbox"
              name="roles"
              value={role.code}
              checked={values.roles.includes(role.code)}
              disabled={pending}
              onChange={(event) => toggleRole(role.code, event.target.checked)}
            />
            {role.label}
          </label>
        ))}
        <span className="field-hint">{USER_FIELD_HINTS.roles}</span>
        <FieldError id="new-user-roles-error" message={fieldErrors.roles} />
      </fieldset>
      <div className="decision-actions">
        <button
          type="submit"
          className="btn btn-primary"
          disabled={pending}
        >
          Create user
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

export function UserEditForm({
  user,
  teams,
  initialStatus,
  focusStatus = false,
}: {
  user: UserAdmin;
  teams: TeamAdmin[];
  initialStatus?: string;
  focusStatus?: boolean;
}) {
  const initialValues: UserFormValues = {
    ...userFormValuesFromUser(user),
    status: initialStatus ?? user.status,
  };
  const [state, formAction, pending] = useActionState<UserFormState, FormData>(
    updateUserAction,
    initialUserFormState(initialValues),
  );
  const [values, setValues] = useState<UserFormValues>(initialValues);

  useEffect(() => {
    if (!focusStatus) return;
    window.requestAnimationFrame(() => {
      document.getElementById(`status-${user.id}`)?.focus();
    });
  }, [focusStatus, user.id]);
  const [dismissedState, setDismissedState] = useState<UserFormState | null>(
    null,
  );
  const visibleState = state.error && state !== dismissedState ? state : null;
  const fieldErrors = visibleState?.fieldErrors ?? {};
  const statusHintId = `edit-status-hint-${user.id}`;

  function update<K extends keyof UserFormValues>(
    key: K,
    value: UserFormValues[K],
  ) {
    setValues((current) => ({ ...current, [key]: value }));
    setDismissedState(state);
  }

  function toggleRole(code: string, checked: boolean) {
    setValues((current) => ({
      ...current,
      roles: checked
        ? Array.from(new Set([...current.roles, code]))
        : current.roles.filter((role) => role !== code),
    }));
    setDismissedState(state);
  }

  function handleCancel() {
    setValues(userFormValuesFromUser(user));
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
    <>
      <p className="muted user-contact">
        {user.phone}
        {user.email ? ` · ${user.email}` : ""}
        {user.employee_code ? ` · ${user.employee_code}` : ""}
        {user.is_break_glass ? " · break-glass" : ""}
      </p>
      <form
        className="decision-form"
        onSubmit={handleSubmit}
        noValidate
        aria-busy={pending}
      >
        <UserErrorPanel state={visibleState} />
        <input type="hidden" name="userId" value={user.id} />
        <input type="hidden" name="phone" value={user.phone} />
        <input type="hidden" name="email" value={user.email ?? ""} />
        <input
          type="hidden"
          name="employee_code"
          value={user.employee_code ?? ""}
        />
        <div className="field">
          <label htmlFor={`name-${user.id}`}>
            Name <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id={`name-${user.id}`}
            name="name"
            required
            maxLength={200}
            value={values.name}
            disabled={pending}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={
              fieldErrors.name ? `edit-name-error-${user.id}` : undefined
            }
            onChange={(event) => update("name", event.target.value)}
          />
          <FieldError
            id={`edit-name-error-${user.id}`}
            message={fieldErrors.name}
          />
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor={`status-${user.id}`}>Status</label>
            <select
              id={`status-${user.id}`}
              name="status"
              value={values.status}
              disabled={pending}
              aria-invalid={Boolean(fieldErrors.status)}
              aria-describedby={`${statusHintId}${
                fieldErrors.status ? ` edit-status-error-${user.id}` : ""
              }`}
              onChange={(event) => update("status", event.target.value)}
            >
              {USER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {userStatusLabel(status)}
                </option>
              ))}
            </select>
            <span className="field-hint" id={statusHintId}>
              {USER_FIELD_HINTS.status}
            </span>
            <FieldError
              id={`edit-status-error-${user.id}`}
              message={fieldErrors.status}
            />
          </div>
          <div className="field">
            <label htmlFor={`team-${user.id}`}>Team</label>
            <select
              id={`team-${user.id}`}
              name="team_id"
              value={values.team_id}
              disabled={pending}
              aria-invalid={Boolean(fieldErrors.team_id)}
              aria-describedby={
                fieldErrors.team_id ? `edit-team-error-${user.id}` : undefined
              }
              onChange={(event) => update("team_id", event.target.value)}
            >
              <option value="">No team</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </select>
            <FieldError
              id={`edit-team-error-${user.id}`}
              message={fieldErrors.team_id}
            />
          </div>
        </div>
        <fieldset className="field-group">
          <legend>Roles</legend>
          {ROLE_OPTIONS.map((role) => (
            <label key={role.code} className="field-check">
              <input
                type="checkbox"
                name="roles"
                value={role.code}
                checked={values.roles.includes(role.code)}
                disabled={pending}
                onChange={(event) => toggleRole(role.code, event.target.checked)}
              />
              {role.label}
            </label>
          ))}
          <FieldError
            id={`edit-roles-error-${user.id}`}
            message={fieldErrors.roles}
          />
        </fieldset>
        <div className="decision-actions">
          <button
            type="submit"
            className="btn btn-primary"
            disabled={pending}
          >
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
    </>
  );
}

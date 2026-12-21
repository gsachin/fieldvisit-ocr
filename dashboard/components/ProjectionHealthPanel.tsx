"use client";

import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useFormStatus } from "react-dom";

import { projectionAction } from "@/app/(app)/inventory/projection-actions";
import { StatusPill } from "@/components/StatusPill";
import { Panel } from "@/components/ui/Panel";
import { formatDateTime } from "@/lib/format";
import {
  INITIAL_PROJECTION_PANEL_STATE,
  PROJECTION_CONSEQUENCE_COPY,
  PROJECTION_REASON_MAX,
  PROJECTION_REASON_MIN,
  formatProjectionDifference,
  formatProjectionQuantity,
  initialProjectionStatus,
  projectionCheckAnnouncement,
  projectionOtherFields,
  projectionRepairedAnnouncement,
  projectionStatusDescription,
  projectionStatusTitle,
  validateProjectionRepairReason,
  type ProjectionPanelStatus,
  type ProjectionState,
} from "@/lib/projection-health";

function CheckSubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-primary" disabled={pending}>
      {pending ? "Checking…" : label}
    </button>
  );
}

function RepairSubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn btn-danger" disabled={pending}>
      {pending ? "Repairing…" : "Confirm repair"}
    </button>
  );
}

export function ProjectionHealthPanel({
  initial,
}: {
  initial: {
    projection_status?: ProjectionState;
    projection_checked_at?: string | null;
  };
}) {
  const [state, formAction, isPending] = useActionState(
    projectionAction,
    INITIAL_PROJECTION_PANEL_STATE,
  );
  const initialStatus: ProjectionPanelStatus = initialProjectionStatus(
    initial.projection_status,
    initial.projection_checked_at,
  );
  const status = state.status ?? initialStatus;
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const reasonId = useId();
  const reasonHintId = useId();

  const canRepair =
    status.state === "stale" &&
    status.items.length > 0 &&
    Boolean(status.driftVersion);
  const error = reasonError ?? state.error;
  const announcement = state.repaired
    ? projectionRepairedAnnouncement(state.repaired)
    : state.status && !state.error
      ? projectionCheckAnnouncement(state.status)
      : "";

  useEffect(() => {
    if (state.repaired) {
      setReason("");
      setReasonError(null);
      dialogRef.current?.close();
      requestAnimationFrame(() => headingRef.current?.focus());
    }
  }, [state.repaired]);

  useEffect(() => {
    if (
      state.errorCode === "DRIFT_CHANGED" ||
      state.errorCode === "NO_DRIFT_DETECTED"
    ) {
      dialogRef.current?.close();
      setReasonError(null);
      requestAnimationFrame(() => headingRef.current?.focus());
    }
  }, [state.errorCode]);

  function handleRepairSubmit(event: FormEvent<HTMLFormElement>) {
    const validation = validateProjectionRepairReason(reason);
    if (!validation.ok) {
      event.preventDefault();
      setReasonError(
        validation.error ?? "Add a repair reason of 10–500 characters.",
      );
      reasonRef.current?.focus();
      return;
    }
    setReasonError(null);
  }

  const lastChecked = status.checkedAt
    ? `Last checked ${formatDateTime(status.checkedAt)}`
    : "Never checked";

  return (
    <Panel
      id="projection-health"
      title="Balance projection health"
      aside={
        <span className="panel-aside">
          System admin only · projection is derived from the immutable ledger
        </span>
      }
    >
      <div className="projection-health">
        <p className="sr-only" role="status" aria-live="polite">
          {announcement}
        </p>

        {state.repaired ? (
          <div className="banner banner-ok" role="status">
            <strong>{projectionRepairedAnnouncement(state.repaired)}</strong>{" "}
            Only projected balances were rebuilt; ledger movements were not
            changed. Reason recorded: {state.repaired.reason}.
          </div>
        ) : null}
        {error ? (
          <div className="banner banner-error" role="alert">
            {error}
          </div>
        ) : null}

        <div className="projection-status-card">
          <div>
            <h3
              ref={headingRef}
              tabIndex={-1}
              className="projection-status-title"
            >
              <StatusPill
                status={status.state}
                label={projectionStatusTitle(status)}
              />
            </h3>
            <p className="muted">{projectionStatusDescription(status)}</p>
            <p className="field-hint">
              {lastChecked}
              {status.checkedMaterials !== null
                ? ` · ${status.checkedMaterials} material${
                    status.checkedMaterials === 1 ? "" : "s"
                  } checked`
                : ""}
              {status.checkedPairs !== null
                ? ` · ${status.checkedPairs} material-location pair${
                    status.checkedPairs === 1 ? "" : "s"
                  }`
                : ""}
            </p>
          </div>
          <form action={formAction}>
            <input type="hidden" name="intent" value="check" />
            <input type="hidden" name="offset" value="0" />
            <CheckSubmitButton label="Run check" />
          </form>
        </div>

        {status.state === "stale" && status.items.length === 0 ? (
          <p className="muted">
            Drift was detected at the last check. Run a check to load the
            current difference table and enable repair.
          </p>
        ) : null}

        {status.items.length > 0 ? (
          <>
            <div className="audit-table-wrap">
              <table className="audit-table projection-table">
                <caption className="sr-only">
                  Projection drift differences between projected balances and
                  the immutable ledger
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Material</th>
                    <th scope="col">Location</th>
                    <th scope="col">Projected on hand</th>
                    <th scope="col">Ledger on hand</th>
                    <th scope="col">Difference (ledger − projected)</th>
                    <th scope="col">Other differing fields</th>
                  </tr>
                </thead>
                <tbody>
                  {status.items.map((item) => (
                    <tr
                      key={`${item.material_id}-${item.location_id ?? "unassigned"}`}
                    >
                      <td>
                        <span className="table-title">
                          {item.material_code ?? "Unknown material"}
                        </span>
                        <span className="queue-sub mono">
                          {item.material_id}
                        </span>
                      </td>
                      <td>
                        <span>
                          {item.location_code ?? "Unassigned"}
                        </span>
                        {item.location_id ? (
                          <span className="queue-sub mono">
                            {item.location_id}
                          </span>
                        ) : null}
                      </td>
                      <td className="mono">
                        {formatProjectionQuantity(item.balance_on_hand)}
                      </td>
                      <td className="mono">
                        {formatProjectionQuantity(item.ledger_on_hand)}
                      </td>
                      <td className="mono">
                        {formatProjectionDifference(item.difference)}
                      </td>
                      <td>{projectionOtherFields(item)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="ledger-pager">
              <span className="muted">
                Showing {status.items.length} of {status.driftCount ?? status.items.length}{" "}
                drift item
                {(status.driftCount ?? status.items.length) === 1 ? "" : "s"}
                {status.driftCount !== null &&
                status.items.length < status.driftCount
                  ? " · repair rebuilds the full checked scope"
                  : ""}
              </span>
              {status.nextOffset !== null ? (
                <form action={formAction}>
                  <input type="hidden" name="intent" value="check" />
                  <input
                    type="hidden"
                    name="offset"
                    value={String(status.nextOffset)}
                  />
                  <CheckSubmitButton label="Next drift page" />
                </form>
              ) : null}
            </div>
          </>
        ) : null}

        {canRepair ? (
          <div className="projection-repair">
            <button
              type="button"
              className="btn btn-danger"
              disabled={isPending}
              onClick={() => {
                setReasonError(null);
                dialogRef.current?.showModal();
              }}
            >
              Repair
            </button>
            <span className="field-hint">
              Manual repair only — checks never rewrite balances automatically.
            </span>
          </div>
        ) : null}

        {canRepair ? (
          <dialog
            ref={dialogRef}
            className="confirm-dialog projection-dialog"
            aria-labelledby={titleId}
          >
            <form action={formAction} onSubmit={handleRepairSubmit}>
              <input type="hidden" name="intent" value="repair" />
              <input
                type="hidden"
                name="expected_drift_version"
                value={status.driftVersion ?? ""}
              />
              <h2 id={titleId} className="confirm-dialog-title">
                Repair balance projection
              </h2>
              <div className="confirm-dialog-body">
                <p>
                  <strong>Scope:</strong> all materials and locations ·{" "}
                  {status.driftCount ?? status.items.length} drifted item
                  {(status.driftCount ?? status.items.length) === 1 ? "" : "s"}{" "}
                  from the latest check.
                </p>
                <p>{PROJECTION_CONSEQUENCE_COPY}</p>
                <div className="field">
                  <label htmlFor={reasonId}>
                    Repair reason (required, {PROJECTION_REASON_MIN}–
                    {PROJECTION_REASON_MAX} characters)
                  </label>
                  <textarea
                    ref={reasonRef}
                    id={reasonId}
                    name="reason"
                    rows={3}
                    maxLength={PROJECTION_REASON_MAX}
                    value={reason}
                    onChange={(event) => {
                      setReason(event.target.value);
                      setReasonError(null);
                    }}
                    aria-invalid={Boolean(error)}
                    aria-describedby={reasonHintId}
                  />
                  <span id={reasonHintId} className="field-hint">
                    {reason.trim().length} of {PROJECTION_REASON_MAX} characters
                    (minimum {PROJECTION_REASON_MIN}) · recorded in the audit
                    trail.
                  </span>
                </div>
                {error ? (
                  <div className="banner banner-error" role="alert">
                    {error}
                  </div>
                ) : null}
              </div>
              <div className="decision-actions confirm-dialog-actions">
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    dialogRef.current?.close();
                    setReasonError(null);
                  }}
                >
                  Cancel
                </button>
                <RepairSubmitButton />
              </div>
            </form>
          </dialog>
        ) : null}
      </div>
    </Panel>
  );
}

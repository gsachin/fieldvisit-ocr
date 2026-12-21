"use client";

import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";

import {
  cancelCountAction,
  refreshCountAction,
  saveCountLineAction,
  startCountAction,
  submitCountAction,
} from "@/app/(app)/inventory/cycle-counts/actions";
import { StatusPill } from "@/components/StatusPill";
import { EmptyState } from "@/components/ui/EmptyState";
import type { StockCountLine, StockCountSession } from "@/domain/types";
import { formatDateTime } from "@/lib/format";
import {
  conditionLabel,
  countCanCancel,
  countCanRecount,
  countCanSubmit,
  countIsEditable,
  countLineMatchesSearch,
  countProgressLabel,
  countStatusLabel,
  countVisibleVarianceCount,
  formatCountQuantity,
  formatCountVariance,
  lineStatusLabel,
  parseCountedInput,
  validateCancelReason,
  type CountErrorMapping,
} from "@/lib/cycle-counts";

function valuesFromSession(session: StockCountSession): Record<string, string> {
  const values: Record<string, string> = {};
  for (const line of session.lines) {
    values[line.id] =
      line.counted_quantity === null
        ? ""
        : formatCountQuantity(line.counted_quantity);
  }
  return values;
}

function errorState(error: string, details: string[] = [], code = "UNKNOWN", stale = false): CountErrorMapping {
  return { message: error, details, code, stale };
}

export function CycleCountSheet({ initial }: { initial: StockCountSession }) {
  const [session, setSession] = useState<StockCountSession>(initial);
  const [lineValues, setLineValues] = useState<Record<string, string>>(() =>
    valuesFromSession(initial),
  );
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [savingLineId, setSavingLineId] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<CountErrorMapping | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [submitPending, setSubmitPending] = useState(false);
  const [cancelPending, setCancelPending] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const lineInputRefs = useRef<Map<string, HTMLInputElement | null>>(new Map());
  const submitDialogRef = useRef<HTMLDialogElement>(null);
  const cancelDialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const editable = countIsEditable(session);
  const visibleLines = session.lines.filter((line) =>
    countLineMatchesSearch(line, search),
  );
  const liveVarianceCount = countVisibleVarianceCount(session);
  const canSubmit = countCanSubmit(session);
  const canCancel = countCanCancel(session);

  function applySession(
    next: StockCountSession,
    options: { keepLineValues?: boolean } = {},
  ) {
    setSession(next);
    if (!options.keepLineValues) {
      setLineValues(valuesFromSession(next));
    }
  }

  function showFailure(result: {
    error: string | null;
    details?: string[];
    code?: string | null;
    stale?: boolean;
  }) {
    setError(
      errorState(
        result.error ?? "The cycle count request could not be completed.",
        result.details ?? [],
        result.code ?? "UNKNOWN",
        Boolean(result.stale),
      ),
    );
  }

  async function persistLine(lineId: string, rawValue: string): Promise<boolean> {
    if (!editable || busy || savingLineId !== null) return false;
    const parsed = parseCountedInput(rawValue);
    if (!parsed.ok) {
      setError(errorState(parsed.error ?? "Check the counted quantity."));
      return false;
    }
    const line = session.lines.find((item) => item.id === lineId);
    const current = line?.counted_quantity ?? null;
    if (current === parsed.value) {
      return true;
    }
    setSavingLineId(lineId);
    setError(null);
    setNotice(null);
    const result = await saveCountLineAction(
      session.id,
      lineId,
      parsed.value,
    );
    setSavingLineId(null);
    if (result.error || !result.session) {
      showFailure(result);
      return false;
    }
    applySession(result.session, { keepLineValues: true });
    setLineValues((values) => ({
      ...values,
      [lineId]:
        parsed.value === null ? "" : formatCountQuantity(parsed.value),
    }));
    setSavedAt(new Date().toLocaleTimeString());
    return true;
  }

  function focusNextLine(lineId: string) {
    const ordered = session.lines;
    const index = ordered.findIndex((line) => line.id === lineId);
    for (let cursor = index + 1; cursor < ordered.length; cursor += 1) {
      const next = ordered[cursor];
      if (search.trim() && !countLineMatchesSearch(next, search)) continue;
      const input = lineInputRefs.current.get(next.id);
      if (input) {
        input.focus();
        input.select();
        return;
      }
    }
    searchInputRef.current?.focus();
  }

  async function handleLineKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
    line: StockCountLine,
  ) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const saved = await persistLine(
      line.id,
      lineValues[line.id] ?? "",
    );
    if (saved) focusNextLine(line.id);
  }

  function handleScan() {
    const term = search.trim();
    if (!term) return;
    const lower = term.toLowerCase();
    const matches = session.lines.filter((line) =>
      countLineMatchesSearch(line, term),
    );
    const exact = matches.find(
      (line) =>
        (line.material_barcode ?? "").toLowerCase() === lower ||
        (line.material_part_number ?? "").toLowerCase() === lower ||
        (line.material_code ?? "").toLowerCase() === lower,
    );
    const target = exact ?? matches[0];
    if (!target) {
      setError(
        errorState(
          `No count line matches “${term}”. Check the barcode or search an active material in this scope.`,
        ),
      );
      return;
    }
    setError(null);
    setSearch("");
    requestAnimationFrame(() => {
      const input = lineInputRefs.current.get(target.id);
      input?.focus();
      input?.select();
    });
  }

  async function handleStart() {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await startCountAction(session.id);
    setBusy(false);
    if (result.error || !result.session) {
      showFailure(result);
      return;
    }
    applySession(result.session);
    setNotice("Count started — expected stock snapshot captured.");
  }

  async function handleRefresh() {
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await refreshCountAction(session.id);
    setBusy(false);
    if (result.error || !result.session) {
      showFailure(result);
      return;
    }
    applySession(result.session);
    setNotice(
      "Snapshot refreshed. Re-count the cleared affected lines before submitting.",
    );
  }

  async function handleSubmit() {
    if (!canSubmit || submitPending) return;
    setSubmitPending(true);
    setError(null);
    setNotice(null);
    const result = await submitCountAction(session.id);
    setSubmitPending(false);
    submitDialogRef.current?.close();
    if (result.error || !result.session) {
      showFailure(result);
      requestAnimationFrame(() => headingRef.current?.focus());
      return;
    }
    applySession(result.session);
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  async function handleCancel() {
    const validation = validateCancelReason(cancelReason);
    if (validation) {
      setCancelError(validation);
      return;
    }
    setCancelPending(true);
    setCancelError(null);
    const result = await cancelCountAction(session.id, cancelReason);
    setCancelPending(false);
    if (result.error || !result.session) {
      setCancelError(result.error ?? "The count could not be cancelled.");
      return;
    }
    cancelDialogRef.current?.close();
    applySession(result.session);
    setNotice("Count cancelled — no adjustments were created.");
    requestAnimationFrame(() => headingRef.current?.focus());
  }

  return (
    <div className="cycle-count-sheet">
      <h2 ref={headingRef} tabIndex={-1} className="sr-only">
        Cycle count {session.code}
      </h2>
      {error ? (
        <div className="banner banner-error" role="alert">
          <strong>{error.message}</strong>
          {error.details.length > 0 ? (
            <ul className="plain-list">
              {error.details.map((detail, index) => (
                <li key={`${index}-${detail}`}>{detail}</li>
              ))}
            </ul>
          ) : null}
          {error.stale ? (
            <div className="decision-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleRefresh()}
                disabled={busy}
              >
                {busy ? "Refreshing…" : "Refresh snapshot & recount affected lines"}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      {notice ? (
        <div className="banner banner-ok" role="status">
          {notice}
        </div>
      ) : null}

      {session.status === "draft" ? (
        <section className="panel">
          <div className="panel-head">
            <h3 className="panel-title">Draft count</h3>
            <span className="panel-aside">{countStatusLabel(session.status)}</span>
          </div>
          <div className="panel-body">
            <p>
              Start the count to snapshot expected on-hand stock and build the
              count sheet.{" "}
              {session.blind_count
                ? "Blind count is on: expected quantities stay hidden until submit."
                : "Blind count is off: expected quantities and live variances are visible while counting."}
            </p>
            <div className="decision-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleStart()}
                disabled={busy}
              >
                {busy ? "Starting…" : "Start count"}
              </button>
              {canCancel ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setCancelError(null);
                    cancelDialogRef.current?.showModal();
                  }}
                >
                  Cancel count
                </button>
              ) : null}
              <Link className="btn" href="/inventory/cycle-counts">
                Back to counts
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {session.status === "in_progress" ? (
        <>
          <div className="count-sheet-toolbar">
            <div className="count-progress" aria-live="polite">
              <strong>{countProgressLabel(session)}</strong>
              <span className="field-hint">
                {session.blind_count
                  ? "Blind count — expected quantities and variances stay hidden until submit."
                  : `Blind count off — ${liveVarianceCount} live variance${
                      liveVarianceCount === 1 ? "" : "s"
                    } visible.`}
              </span>
            </div>
            <form
              className="search count-scan"
              onSubmit={(event) => {
                event.preventDefault();
                handleScan();
              }}
            >
              <label className="sr-only" htmlFor="count-scan-input">
                Scan barcode or search count lines
              </label>
              <input
                ref={searchInputRef}
                id="count-scan-input"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Scan barcode or search code/name, press Enter"
                autoComplete="off"
              />
              <button type="submit" className="btn">
                Find line
              </button>
            </form>
            <div className="count-sheet-actions">
              {savingLineId ? (
                <span className="field-hint" role="status">
                  Saving…
                </span>
              ) : savedAt ? (
                <span className="field-hint" role="status">
                  Saved {savedAt}
                </span>
              ) : (
                <span className="field-hint">Autosaves on blur or Enter</span>
              )}
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => submitDialogRef.current?.showModal()}
                disabled={!canSubmit || submitPending || savingLineId !== null}
              >
                Submit count
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setCancelError(null);
                  cancelDialogRef.current?.showModal();
                }}
              >
                Cancel count
              </button>
            </div>
          </div>
          {!canSubmit ? (
            <p className="field-hint">
              Count at least one line (enter 0 or use Counted zero) to submit.
              Uncounted lines are excluded.
            </p>
          ) : null}

          {visibleLines.length === 0 ? (
            <EmptyState
              title={
                search.trim()
                  ? "No count lines match"
                  : "No materials in this count scope"
              }
              body={
                search.trim()
                  ? "Clear the search or scan a barcode from this session’s scope."
                  : "Cancel this session and choose another location or scope."
              }
            />
          ) : (
            <ul className="count-line-list">
              {visibleLines.map((line) => {
                const saving = savingLineId === line.id;
                const value = lineValues[line.id] ?? "";
                return (
                  <li
                    key={line.id}
                    className={`count-line-card ${
                      line.counted ? "count-line-counted" : ""
                    }`}
                  >
                    <div className="count-line-main">
                      <div className="count-line-head">
                        <h3 className="count-line-title">
                          {line.material_code ?? "Material"} · {line.material_name ?? ""}
                        </h3>
                        <StatusPill
                          status={line.status}
                          label={lineStatusLabel(line.status)}
                        />
                      </div>
                      <div className="count-line-meta">
                        <span>{conditionLabel(line.condition)}</span>
                        <span>Unit: {line.unit}</span>
                        {line.material_barcode ? (
                          <span>Barcode: {line.material_barcode}</span>
                        ) : null}
                        {line.material_part_number ? (
                          <span>Part: {line.material_part_number}</span>
                        ) : null}
                      </div>
                      {line.expected_quantity !== null ? (
                        <div className="count-line-values">
                          <span>
                            Expected:{" "}
                            <strong>
                              {formatCountQuantity(line.expected_quantity)}{" "}
                              {line.unit}
                            </strong>
                          </span>
                          {line.counted_quantity !== null ? (
                            <span>
                              Variance:{" "}
                              <strong>
                                {formatCountVariance(
                                  line.variance_quantity ??
                                    Number(line.counted_quantity) -
                                      Number(line.expected_quantity),
                                )}
                              </strong>
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    <div className="count-line-entry">
                      <label htmlFor={`count-qty-${line.id}`}>
                        Counted quantity ({line.unit})
                      </label>
                      <div className="count-qty-row">
                        <input
                          ref={(element) => {
                            lineInputRefs.current.set(line.id, element);
                          }}
                          id={`count-qty-${line.id}`}
                          type="text"
                          inputMode="decimal"
                          autoComplete="off"
                          className="count-qty-input"
                          value={value}
                          disabled={!editable || saving || submitPending}
                          onChange={(event) =>
                            setLineValues((values) => ({
                              ...values,
                              [line.id]: event.target.value,
                            }))
                          }
                          onBlur={(event) => {
                            const raw = event.target.value;
                            const lineCurrent =
                              line.counted_quantity === null
                                ? ""
                                : formatCountQuantity(line.counted_quantity);
                            if (raw.trim() !== lineCurrent) {
                              void persistLine(line.id, raw);
                            }
                          }}
                          onKeyDown={(event) =>
                            void handleLineKeyDown(event, line)
                          }
                          aria-label={`Counted ${conditionLabel(line.condition).toLowerCase()} quantity for ${line.material_code ?? "material"} in ${line.unit}`}
                        />
                        <button
                          type="button"
                          className="btn"
                          disabled={!editable || saving || submitPending}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setError(null);
                            setLineValues((values) => ({
                              ...values,
                              [line.id]: "0",
                            }));
                            void persistLine(line.id, "0");
                          }}
                        >
                          Counted zero
                        </button>
                        <button
                          type="button"
                          className="btn"
                          disabled={!editable || saving || submitPending}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setError(null);
                            setLineValues((values) => ({
                              ...values,
                              [line.id]: "",
                            }));
                            void persistLine(line.id, "");
                          }}
                        >
                          Not counted
                        </button>
                        {saving ? (
                          <span className="field-hint" role="status">
                            Saving…
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : null}

      {session.status !== "draft" && session.status !== "in_progress" ? (
        <section className="count-result">
          <div
            className={`callout ${
              session.status === "submitted" ? "callout-warn" : ""
            }`}
          >
            <strong>{countStatusLabel(session.status)}</strong>
            {session.status === "submitted" ? (
              <p>
                Count submitted — awaiting second-person approval for{" "}
                {session.pending_adjustment_count} variance adjustment
                {session.pending_adjustment_count === 1 ? "" : "s"}. Stock does
                not change until each adjustment is approved by a different
                inventory user.{" "}
                <Link
                  className="inline-link"
                  href="/inventory#pending-approvals"
                >
                  Open pending approvals
                </Link>
              </p>
            ) : null}
            {session.status === "closed" ? (
              <p>
                Count closed. No variance adjustments are awaiting a decision.
              </p>
            ) : null}
            {session.status === "closed_with_rejections" ? (
              <p>
                Count closed with rejected variances — rejected adjustments
                left stock unchanged and are recorded in this report.
              </p>
            ) : null}
            {session.status === "cancelled" ? (
              <p>
                Count cancelled — no adjustments were created.
                {session.cancel_reason
                  ? ` Reason: ${session.cancel_reason}`
                  : ""}
              </p>
            ) : null}
          </div>
          <dl className="count-summary">
            <div>
              <dt>Location</dt>
              <dd>
                {session.location_code ?? "—"} · {session.location_name ?? "—"}
              </dd>
            </div>
            <div>
              <dt>Lines counted</dt>
              <dd>
                {countProgressLabel(session)} · {session.match_count} match ·{" "}
                {session.variance_count} variance
              </dd>
            </div>
            <div>
              <dt>Adjustments</dt>
              <dd>
                {session.adjustment_count} total ·{" "}
                {session.pending_adjustment_count} pending ·{" "}
                {session.approved_adjustment_count} approved ·{" "}
                {session.rejected_adjustment_count} rejected
              </dd>
            </div>
            <div>
              <dt>Submitted</dt>
              <dd>
                {session.submitted_at
                  ? `${formatDateTime(session.submitted_at)} · ${
                      session.submitted_by_name ?? "—"
                    }`
                  : "—"}
              </dd>
            </div>
            <div>
              <dt>Closed</dt>
              <dd>
                {session.closed_at
                  ? `${formatDateTime(session.closed_at)} · ${
                      session.closed_by_name ?? "—"
                    }`
                  : "—"}
              </dd>
            </div>
            {session.note ? (
              <div>
                <dt>Note</dt>
                <dd>{session.note}</dd>
              </div>
            ) : null}
          </dl>
          {session.lines.length === 0 ? (
            <EmptyState
              title="No lines recorded"
              body="This session had no materials in scope."
            />
          ) : (
            <div className="audit-table-wrap">
              <table className="audit-table count-result-table">
                <caption className="sr-only">
                  Cycle count report with expected, counted, variance and linked
                  adjustment status
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Material</th>
                    <th scope="col">Condition</th>
                    <th scope="col">Expected</th>
                    <th scope="col">Counted</th>
                    <th scope="col">Variance</th>
                    <th scope="col">Result</th>
                    <th scope="col">Adjustment</th>
                  </tr>
                </thead>
                <tbody>
                  {session.lines.map((line) => (
                    <tr key={line.id}>
                      <td>
                        <span className="table-title">
                          {line.material_code ?? "—"}
                        </span>
                        <span className="queue-sub">
                          {line.material_name ?? ""}
                        </span>
                      </td>
                      <td>{conditionLabel(line.condition)}</td>
                      <td className="mono">
                        {line.expected_quantity === null
                          ? "—"
                          : `${formatCountQuantity(line.expected_quantity)} ${line.unit}`}
                      </td>
                      <td className="mono">
                        {line.counted_quantity === null
                          ? "—"
                          : `${formatCountQuantity(line.counted_quantity)} ${line.unit}`}
                      </td>
                      <td className="mono">
                        {line.counted_quantity === null
                          ? "—"
                          : formatCountVariance(line.variance_quantity)}
                      </td>
                      <td>
                        <StatusPill
                          status={line.status}
                          label={lineStatusLabel(line.status)}
                        />
                      </td>
                      <td>
                        {line.adjustment_transaction_id ? (
                          <>
                            <StatusPill
                              status={line.adjustment_status ?? "proposed"}
                              label={
                                line.adjustment_status
                                  ? line.adjustment_status[0].toUpperCase() +
                                    line.adjustment_status.slice(1)
                                  : "Proposed"
                              }
                            />
                            <Link
                              className="queue-sub inline-link"
                              href={`/inventory/${line.adjustment_transaction_id}`}
                            >
                              View adjustment
                            </Link>
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="decision-actions">
            {countCanRecount(session) ? (
              <Link
                className="btn btn-primary"
                href={`/inventory/cycle-counts/new?previous=${session.id}`}
              >
                Start recount
              </Link>
            ) : null}
            <Link className="btn" href="/inventory/cycle-counts">
              All cycle counts
            </Link>
            <Link className="btn" href="/inventory">
              Inventory
            </Link>
          </div>
        </section>
      ) : null}

      <dialog
        ref={submitDialogRef}
        className="confirm-dialog count-dialog"
        aria-labelledby="count-submit-title"
      >
        <h2 id="count-submit-title" className="confirm-dialog-title">
          Submit count {session.code}
        </h2>
        <div className="confirm-dialog-body">
          <p>
            <strong>
              {session.counted_line_count} of {session.line_count} lines counted.
            </strong>{" "}
            {session.line_count - session.counted_line_count} uncounted line
            {session.line_count - session.counted_line_count === 1 ? "" : "s"}{" "}
            will be excluded.
          </p>
          <p>
            Any difference from expected stock creates a proposed adjustment.
            A different inventory user must approve or reject it; stock changes
            only after approval.
          </p>
          {session.blind_count ? (
            <p>
              Blind count: expected quantities and variances are revealed after
              submission.
            </p>
          ) : null}
        </div>
        <div className="decision-actions confirm-dialog-actions">
          <button
            type="button"
            className="btn"
            onClick={() => submitDialogRef.current?.close()}
            disabled={submitPending}
          >
            Keep counting
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleSubmit()}
            disabled={submitPending || !canSubmit}
          >
            {submitPending ? "Submitting…" : "Submit count"}
          </button>
        </div>
      </dialog>

      <dialog
        ref={cancelDialogRef}
        className="confirm-dialog count-dialog"
        aria-labelledby="count-cancel-title"
      >
        <h2 id="count-cancel-title" className="confirm-dialog-title">
          Cancel count {session.code}
        </h2>
        <div className="confirm-dialog-body">
          <p>
            Cancelling stops this count and discards the count sheet. No
            adjustments are created; a cancelled session stays traceable in the
            audit trail.
          </p>
          <div className="field">
            <label htmlFor="count-cancel-reason">Cancellation reason (required)</label>
            <textarea
              id="count-cancel-reason"
              rows={2}
              maxLength={500}
              value={cancelReason}
              onChange={(event) => {
                setCancelReason(event.target.value);
                setCancelError(null);
              }}
              disabled={cancelPending}
              aria-invalid={Boolean(cancelError)}
            />
          </div>
          {cancelError ? (
            <div className="banner banner-error" role="alert">
              {cancelError}
            </div>
          ) : null}
        </div>
        <div className="decision-actions confirm-dialog-actions">
          <button
            type="button"
            className="btn"
            onClick={() => cancelDialogRef.current?.close()}
            disabled={cancelPending}
          >
            Keep counting
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => void handleCancel()}
            disabled={cancelPending}
          >
            {cancelPending ? "Cancelling…" : "Cancel count"}
          </button>
        </div>
      </dialog>
    </div>
  );
}

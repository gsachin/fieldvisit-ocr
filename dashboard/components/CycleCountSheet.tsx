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
  countHasUnsavedLines,
  countIsEditable,
  countLineMatchesSearch,
  countProgressLabel,
  countStatusLabel,
  countVisibleVarianceCount,
  formatCountQuantity,
  formatCountVariance,
  lineServerValue,
  lineStatusLabel,
  parseCountedInput,
  validateCancelReason,
  type CountErrorMapping,
  type CountLineSaveState,
  type CycleCountActionResult,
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
  const [activeSaveLineId, setActiveSaveLineId] = useState<string | null>(null);
  const [lineSaveStates, setLineSaveStates] = useState<
    Record<string, CountLineSaveState>
  >({});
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
  // Refs mirror the latest values for the async save queue so a save started on
  // one line never reads a stale closure for another line's edit.
  const sessionRef = useRef(session);
  const lineValuesRef = useRef(lineValues);
  const lineStatesRef = useRef<Record<string, CountLineSaveState>>({});
  const pendingQueueRef = useRef<string[]>([]);
  const queueRunningRef = useRef(false);
  const busyRef = useRef(false);
  const submitPendingRef = useRef(false);
  const waitersRef = useRef<Map<string, Array<(ok: boolean) => void>>>(new Map());

  const editable = countIsEditable(session);
  const visibleLines = session.lines.filter((line) =>
    countLineMatchesSearch(line, search),
  );
  const liveVarianceCount = countVisibleVarianceCount(session);
  const canSubmit = countCanSubmit(session);
  const canCancel = countCanCancel(session);
  const hasUnsavedLines = countHasUnsavedLines(
    session,
    lineValues,
    lineSaveStates,
  );
  const hasQueuedLine = Object.values(lineSaveStates).some(
    (state) => state.status === "queued",
  );
  const hasFailedLine = Object.values(lineSaveStates).some(
    (state) => state.status === "failed" || state.status === "invalid",
  );
  const latestSavedAt = Object.values(lineSaveStates)
    .map((state) => state.savedAt)
    .filter((value): value is string => Boolean(value))
    .reduce<string | null>(
      (latest, value) => (latest === null || value > latest ? value : latest),
      null,
    );
  const canSubmitNow =
    canSubmit &&
    !busy &&
    !submitPending &&
    activeSaveLineId === null &&
    !hasUnsavedLines;

  function setBusyState(value: boolean) {
    busyRef.current = value;
    setBusy(value);
  }

  function setLineValue(lineId: string, value: string) {
    const next = { ...lineValuesRef.current, [lineId]: value };
    lineValuesRef.current = next;
    setLineValues(next);
  }

  function setAllLineValues(next: Record<string, string>) {
    lineValuesRef.current = next;
    setLineValues(next);
  }

  function setLineState(lineId: string, state: CountLineSaveState | null) {
    const next = { ...lineStatesRef.current };
    if (state === null) {
      delete next[lineId];
    } else {
      next[lineId] = state;
    }
    lineStatesRef.current = next;
    setLineSaveStates(next);
  }

  function resolveWaiters(lineId: string, ok: boolean) {
    const waiters = waitersRef.current.get(lineId);
    if (!waiters) return;
    waitersRef.current.delete(lineId);
    for (const resolve of waiters) resolve(ok);
  }

  function addWaiter(lineId: string, resolve: (ok: boolean) => void) {
    const waiters = waitersRef.current.get(lineId) ?? [];
    waiters.push(resolve);
    waitersRef.current.set(lineId, waiters);
  }

  function enqueueLine(lineId: string) {
    if (!pendingQueueRef.current.includes(lineId)) {
      pendingQueueRef.current.push(lineId);
    }
  }

  function resetSaveQueue() {
    pendingQueueRef.current = [];
    for (const lineId of Array.from(waitersRef.current.keys())) {
      resolveWaiters(lineId, false);
    }
    waitersRef.current.clear();
    lineStatesRef.current = {};
    setLineSaveStates({});
    setActiveSaveLineId(null);
  }

  function applySession(next: StockCountSession) {
    sessionRef.current = next;
    setSession(next);
    setAllLineValues(valuesFromSession(next));
    resetSaveQueue();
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

  /**
   * MDA-211/MDA-220/MDA-234: accept a line edit into a FIFO save queue instead
   * of dropping it while another line is saving. Each line coalesces to its
   * latest value and is PATCHed once per settled change; failures keep the
   * typed value and a per-line "Not saved — retry" state.
   */
  function persistLine(lineId: string, rawValue: string): Promise<boolean> {
    const currentSession = sessionRef.current;
    const line = currentSession.lines.find((item) => item.id === lineId);
    if (
      !line ||
      !countIsEditable(currentSession) ||
      busyRef.current ||
      submitPendingRef.current
    ) {
      return Promise.resolve(false);
    }
    setLineValue(lineId, rawValue);
    const parsed = parseCountedInput(rawValue);
    if (!parsed.ok) {
      const message = parsed.error ?? "Check the counted quantity.";
      pendingQueueRef.current = pendingQueueRef.current.filter(
        (id) => id !== lineId,
      );
      setLineState(lineId, { status: "invalid", message });
      setError(errorState(message));
      resolveWaiters(lineId, false);
      return Promise.resolve(false);
    }
    if ((line.counted_quantity ?? null) === parsed.value) {
      pendingQueueRef.current = pendingQueueRef.current.filter(
        (id) => id !== lineId,
      );
      setLineValue(lineId, lineServerValue(line));
      const previous = lineStatesRef.current[lineId];
      if (
        previous &&
        ["queued", "saving", "failed", "invalid"].includes(previous.status)
      ) {
        setLineState(lineId, null);
      }
      resolveWaiters(lineId, true);
      return Promise.resolve(true);
    }
    if (lineStatesRef.current[lineId]?.status !== "saving") {
      setLineState(lineId, { status: "queued" });
    }
    enqueueLine(lineId);
    const promise = new Promise<boolean>((resolve) => {
      addWaiter(lineId, resolve);
    });
    void processQueue();
    return promise;
  }

  async function processQueue(): Promise<void> {
    if (queueRunningRef.current) return;
    queueRunningRef.current = true;
    try {
      while (pendingQueueRef.current.length > 0) {
        const lineId = pendingQueueRef.current.shift() as string;
        const currentSession = sessionRef.current;
        if (!countIsEditable(currentSession) || busyRef.current) {
          pendingQueueRef.current = [];
          resolveWaiters(lineId, false);
          break;
        }
        const rawValue = lineValuesRef.current[lineId] ?? "";
        const parsed = parseCountedInput(rawValue);
        if (!parsed.ok) {
          const message = parsed.error ?? "Check the counted quantity.";
          setLineState(lineId, { status: "invalid", message });
          setError(errorState(message));
          resolveWaiters(lineId, false);
          continue;
        }
        const line = currentSession.lines.find((item) => item.id === lineId);
        if (!line) {
          resolveWaiters(lineId, false);
          continue;
        }
        if ((line.counted_quantity ?? null) === parsed.value) {
          setLineState(lineId, null);
          setLineValue(lineId, lineServerValue(line));
          resolveWaiters(lineId, true);
          continue;
        }
        setLineState(lineId, { status: "saving" });
        setActiveSaveLineId(lineId);
        setError(null);
        setNotice(null);
        let result: CycleCountActionResult;
        try {
          result = await saveCountLineAction(
            currentSession.id,
            lineId,
            parsed.value,
          );
        } catch (caught) {
          result = {
            session: null,
            error:
              caught instanceof Error && caught.message
                ? caught.message
                : "The counted quantity could not be saved.",
            code: "UNKNOWN",
            stale: false,
            details: [],
          };
        }
        if (result.error || !result.session) {
          const message =
            result.error ?? "The counted quantity could not be saved.";
          setLineState(lineId, {
            status: "failed",
            message,
            code: result.code ?? "UNKNOWN",
            stale: Boolean(result.stale),
          });
          showFailure({ ...result, error: message });
          setActiveSaveLineId(null);
          resolveWaiters(lineId, false);
          continue;
        }
        const nextSession = result.session;
        const normalized =
          parsed.value === null ? "" : formatCountQuantity(parsed.value);
        const latestRaw = lineValuesRef.current[lineId] ?? "";
        const serverValues = valuesFromSession(nextSession);
        const merged: Record<string, string> = {};
        let savedCurrentValue = latestRaw.trim() === rawValue.trim();
        if (!savedCurrentValue) {
          const latestParsed = parseCountedInput(latestRaw);
          savedCurrentValue =
            latestParsed.ok && latestParsed.value === parsed.value;
        }
        for (const item of nextSession.lines) {
          const serverRaw = serverValues[item.id] ?? "";
          const state = lineStatesRef.current[item.id];
          const pending = pendingQueueRef.current.includes(item.id);
          const localRaw = lineValuesRef.current[item.id] ?? serverRaw;
          const keepLocal =
            item.id !== lineId &&
            (pending ||
              (state !== undefined &&
                ["queued", "saving", "failed", "invalid"].includes(
                  state.status,
                )) ||
              localRaw.trim() !== serverRaw);
          merged[item.id] = keepLocal ? localRaw : serverRaw;
        }
        sessionRef.current = nextSession;
        setSession(nextSession);
        if (savedCurrentValue) {
          merged[lineId] = normalized;
          setAllLineValues(merged);
          setLineState(lineId, {
            status: "saved",
            savedAt: new Date().toLocaleTimeString(),
          });
          setActiveSaveLineId(null);
          resolveWaiters(lineId, true);
        } else {
          // A newer edit arrived during the round-trip: keep it and requeue.
          merged[lineId] = latestRaw;
          setAllLineValues(merged);
          enqueueLine(lineId);
          setLineState(lineId, { status: "queued" });
          setActiveSaveLineId(null);
          resolveWaiters(lineId, true);
        }
      }
    } finally {
      queueRunningRef.current = false;
      setActiveSaveLineId(null);
      if (pendingQueueRef.current.length > 0) {
        void processQueue();
      }
    }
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
      lineValuesRef.current[line.id] ?? "",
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
    if (busyRef.current) return;
    setBusyState(true);
    setError(null);
    setNotice(null);
    const result = await startCountAction(sessionRef.current.id);
    setBusyState(false);
    if (result.error || !result.session) {
      showFailure(result);
      return;
    }
    applySession(result.session);
    setNotice("Count started — expected stock snapshot captured.");
  }

  async function handleRefresh() {
    if (busyRef.current || queueRunningRef.current) return;
    setBusyState(true);
    setError(null);
    setNotice(null);
    const result = await refreshCountAction(sessionRef.current.id);
    setBusyState(false);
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
    const currentSession = sessionRef.current;
    const unsavedNow =
      queueRunningRef.current ||
      pendingQueueRef.current.length > 0 ||
      countHasUnsavedLines(
        currentSession,
        lineValuesRef.current,
        lineStatesRef.current,
      );
    if (
      !countCanSubmit(currentSession) ||
      submitPendingRef.current ||
      busyRef.current ||
      unsavedNow
    ) {
      return;
    }
    submitPendingRef.current = true;
    setSubmitPending(true);
    setError(null);
    setNotice(null);
    const result = await submitCountAction(currentSession.id);
    submitPendingRef.current = false;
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
    const result = await cancelCountAction(sessionRef.current.id, cancelReason);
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
                disabled={busy || activeSaveLineId !== null}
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
              {activeSaveLineId ? (
                <span className="field-hint" role="status">
                  Saving…
                </span>
              ) : hasQueuedLine ? (
                <span className="field-hint" role="status">
                  Saving queued changes…
                </span>
              ) : hasUnsavedLines ? (
                <span className="field-hint" role="status">
                  Unsaved changes
                </span>
              ) : latestSavedAt ? (
                <span className="field-hint" role="status">
                  All changes saved {latestSavedAt}
                </span>
              ) : (
                <span className="field-hint">Autosaves on blur or Enter</span>
              )}
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => submitDialogRef.current?.showModal()}
                disabled={!canSubmitNow}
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
          {hasUnsavedLines ? (
            <p className="field-hint" role="status">
              {hasFailedLine
                ? "Some lines are not saved. Fix or retry them before submitting."
                : "Unsaved changes — leave the field, press Enter, or use a count button to save before submitting."}
            </p>
          ) : !canSubmit ? (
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
                const lineState = lineSaveStates[line.id];
                const saving = lineState?.status === "saving";
                const queued = lineState?.status === "queued";
                const failed = lineState?.status === "failed";
                const invalid = lineState?.status === "invalid";
                const saved = lineState?.status === "saved";
                const value = lineValues[line.id] ?? lineServerValue(line);
                const dirty = value.trim() !== lineServerValue(line);
                const controlsDisabled =
                  !editable || saving || submitPending || busy;
                const pillStatus =
                  failed || invalid
                    ? "failed"
                    : saving || queued
                      ? "pending"
                      : line.status;
                const pillLabel = failed
                  ? "Not saved — retry"
                  : invalid
                    ? "Not saved — check quantity"
                    : saving
                      ? "Saving…"
                      : queued
                        ? "Unsaved"
                        : lineStatusLabel(line.status);
                return (
                  <li
                    key={line.id}
                    className={`count-line-card ${
                      line.counted ? "count-line-counted" : ""
                    } ${failed || invalid ? "count-line-failed" : ""}`}
                  >
                    <div className="count-line-main">
                      <div className="count-line-head">
                        <h3 className="count-line-title">
                          {line.material_code ?? "Material"} · {line.material_name ?? ""}
                        </h3>
                        <StatusPill status={pillStatus} label={pillLabel} />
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
                          disabled={controlsDisabled}
                          aria-invalid={failed || invalid}
                          onChange={(event) => {
                            const nextValue = event.target.value;
                            setLineValue(line.id, nextValue);
                            const previous = lineStatesRef.current[line.id];
                            if (
                              previous &&
                              !["queued", "saving"].includes(previous.status)
                            ) {
                              setLineState(line.id, null);
                            }
                          }}
                          onBlur={(event) => {
                            void persistLine(line.id, event.target.value);
                          }}
                          onKeyDown={(event) =>
                            void handleLineKeyDown(event, line)
                          }
                          aria-label={`Counted ${conditionLabel(line.condition).toLowerCase()} quantity for ${line.material_code ?? "material"} in ${line.unit}`}
                        />
                        <button
                          type="button"
                          className="btn"
                          disabled={controlsDisabled}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setError(null);
                            setLineValue(line.id, "0");
                            void persistLine(line.id, "0");
                          }}
                        >
                          Counted zero
                        </button>
                        <button
                          type="button"
                          className="btn"
                          disabled={controlsDisabled}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setError(null);
                            setLineValue(line.id, "");
                            void persistLine(line.id, "");
                          }}
                        >
                          Not counted
                        </button>
                        {saving ? (
                          <span className="field-hint" role="status">
                            Saving…
                          </span>
                        ) : queued ? (
                          <span className="field-hint" role="status">
                            Unsaved — saving next…
                          </span>
                        ) : failed ? (
                          <>
                            <span className="field-error" role="alert">
                              Not saved — retry
                            </span>
                            <button
                              type="button"
                              className="btn"
                              disabled={!editable || submitPending || busy}
                              onClick={() =>
                                void persistLine(
                                  line.id,
                                  lineValuesRef.current[line.id] ?? "",
                                )
                              }
                            >
                              Retry
                            </button>
                          </>
                        ) : invalid ? (
                          <span className="field-error" role="alert">
                            {lineState?.message ??
                              "Not saved — check the counted quantity."}
                          </span>
                        ) : saved ? (
                          <span className="field-hint" role="status">
                            Saved {lineState?.savedAt}
                          </span>
                        ) : dirty ? (
                          <span className="field-hint" role="status">
                            Unsaved — leave the field or press Enter to save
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
            disabled={submitPending || !canSubmitNow}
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

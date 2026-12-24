"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import {
  adminCloseCountAction,
  cancelCountAction,
  previewRefreshCountAction,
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
  WEDGE_SCAN_MAX_KEY_GAP_MS,
  clearedCountedLines,
  conditionBadgeClass,
  conditionLabel,
  countCanAdminClose,
  countCanCancel,
  countCanRecount,
  countCanSubmit,
  countHasUnsavedLines,
  countIsEditable,
  countLineMatchesSearch,
  countMovementLabel,
  countProgressLabel,
  countScopeLabel,
  countStatusLabel,
  countVisibleVarianceCount,
  formatCountQuantity,
  formatCountVariance,
  isQuantityKeyAllowed,
  isWedgeScanBurst,
  linePillLabel,
  lineServerValue,
  lineStatusLabel,
  parseCountedInput,
  refreshConfirmLabel,
  validateAdminCloseReason,
  validateCancelReason,
  type CountErrorMapping,
  type CountLineSaveState,
  type CountRefreshPreview,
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

function errorState(
  error: string,
  details: string[] = [],
  code = "UNKNOWN",
  stale = false,
  staleDetails: CountRefreshPreview | null = null,
): CountErrorMapping {
  return { message: error, details, code, stale, staleDetails };
}

function CountTimeline({ session }: { session: StockCountSession }) {
  const events: { label: string; detail: string; at: string | null }[] = [
    {
      label: "Count created",
      detail: session.created_by_name ?? "—",
      at: session.created_at,
    },
  ];
  if (session.started_at) {
    events.push({
      label: "Counting started",
      detail: "Expected stock snapshot captured",
      at: session.started_at,
    });
  }
  if (session.snapshot_at) {
    events.push({
      label: "Expected stock snapshot recorded",
      detail: "",
      at: session.snapshot_at,
    });
  }
  if (session.submitted_at) {
    events.push({
      label: "Submitted for approval",
      detail: session.submitted_by_name ?? "—",
      at: session.submitted_at,
    });
  }
  if (session.closed_at) {
    events.push({
      label: session.admin_closed_at ? "Closed by administrator" : "Closed",
      detail:
        (session.admin_closed_at
          ? session.admin_closed_by_name
          : session.closed_by_name) ?? "—",
      at: session.closed_at,
    });
  }
  if (session.admin_closed_at && session.admin_close_reason) {
    events.push({
      label: "Administrative close note",
      detail: session.admin_close_reason,
      at: session.admin_closed_at,
    });
  }
  if (session.cancelled_at) {
    events.push({
      label: "Cancelled",
      detail: session.cancelled_by_name ?? "—",
      at: session.cancelled_at,
    });
  }
  return (
    <section className="count-timeline" aria-labelledby="count-timeline-title">
      <h3 id="count-timeline-title" className="count-timeline-title">
        Count timeline
      </h3>
      <ol className="count-timeline-list">
        {events.map((event, index) => (
          <li key={`${event.label}-${index}`} className="count-timeline-item">
            <span className="count-timeline-label">{event.label}</span>
            <span className="queue-sub">
              {formatDateTime(event.at)}
              {event.detail ? ` · ${event.detail}` : ""}
            </span>
          </li>
        ))}
      </ol>
      {session.adjustment_count > 0 ? (
        <p className="field-hint">
          Adjustment decisions: {session.approved_adjustment_count} approved ·{" "}
          {session.rejected_adjustment_count} rejected ·{" "}
          {session.pending_adjustment_count} pending
        </p>
      ) : null}
    </section>
  );
}

export function CycleCountSheet({
  initial,
  canAdminClose = false,
}: {
  initial: StockCountSession;
  canAdminClose?: boolean;
}) {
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
  const [adminCloseReason, setAdminCloseReason] = useState("");
  const [adminCloseError, setAdminCloseError] = useState<string | null>(null);
  const [submitPending, setSubmitPending] = useState(false);
  const [cancelPending, setCancelPending] = useState(false);
  const [adminClosePending, setAdminClosePending] = useState(false);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [recountLineIds, setRecountLineIds] = useState<string[]>([]);
  const [highlightedLineId, setHighlightedLineId] = useState<string | null>(
    null,
  );
  const [focusRequest, setFocusRequest] = useState<{
    lineId: string;
    nonce: number;
  } | null>(null);
  const [refreshPreview, setRefreshPreview] =
    useState<CountRefreshPreview | null>(null);
  const [previewPending, setPreviewPending] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef("");
  const lineInputRefs = useRef<Map<string, HTMLInputElement | null>>(new Map());
  const submitDialogRef = useRef<HTMLDialogElement>(null);
  const cancelDialogRef = useRef<HTMLDialogElement>(null);
  const adminCloseDialogRef = useRef<HTMLDialogElement>(null);
  const refreshDialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const suppressBlurSaveRef = useRef<Set<string>>(new Set());
  const wedgeBurstRef = useRef<
    Map<
      string,
      { chars: string; lastTs: number; maxGap: number; baseValue: string }
    >
  >(new Map());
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
  const canAdminCloseNow =
    canAdminClose && countCanAdminClose(session);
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

  // MDA-210 / MDA-217 / MDA-232: scanner-first entry — focus the scan bar as
  // soon as an in-progress sheet loads (including after Start count).
  useEffect(() => {
    if (session.status === "in_progress") {
      searchInputRef.current?.focus();
    }
  }, [session.id, session.status]);

  useEffect(() => {
    if (!focusRequest) return;
    const input = lineInputRefs.current.get(focusRequest.lineId);
    if (!input) return;
    input.focus();
    input.select();
    const card = input.closest(".count-line-card");
    if (card && typeof card.scrollIntoView === "function") {
      card.scrollIntoView({ block: "nearest" });
    }
  }, [focusRequest]);

  function setSearchValue(value: string) {
    searchRef.current = value;
    setSearch(value);
  }

  function focusScanInput() {
    searchInputRef.current?.focus();
    searchInputRef.current?.select();
  }

  function markRecountNeeded(lineIds: string[]) {
    if (lineIds.length === 0) return;
    setRecountLineIds((current) =>
      Array.from(new Set([...current, ...lineIds])),
    );
  }

  function clearRecountFor(lineId: string) {
    setRecountLineIds((current) =>
      current.includes(lineId)
        ? current.filter((id) => id !== lineId)
        : current,
    );
  }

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
    setHighlightedLineId(null);
    wedgeBurstRef.current.clear();
    suppressBlurSaveRef.current.clear();
  }

  function showFailure(result: {
    error: string | null;
    details?: string[];
    code?: string | null;
    stale?: boolean;
    staleDetails?: CountRefreshPreview | null;
  }) {
    setError(
      errorState(
        result.error ?? "The cycle count request could not be completed.",
        result.details ?? [],
        result.code ?? "UNKNOWN",
        Boolean(result.stale),
        result.staleDetails ?? null,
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
      clearRecountFor(lineId);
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
          clearRecountFor(lineId);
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
    const ordered = sessionRef.current.lines;
    const currentSearch = searchRef.current.trim();
    const index = ordered.findIndex((line) => line.id === lineId);
    for (let cursor = index + 1; cursor < ordered.length; cursor += 1) {
      const next = ordered[cursor];
      if (currentSearch && !countLineMatchesSearch(next, currentSearch)) {
        continue;
      }
      const input = lineInputRefs.current.get(next.id);
      if (input) {
        input.focus();
        input.select();
        return;
      }
    }
    focusScanInput();
  }

  function focusLineRequest(lineId: string) {
    setFocusRequest({ lineId, nonce: Date.now() });
  }

  async function handleLineKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
    line: StockCountLine,
  ) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const moveToNext = event.altKey;
    const saved = await persistLine(
      line.id,
      lineValuesRef.current[line.id] ?? "",
    );
    if (!saved) return;
    // MDA-210 / MDA-217 / MDA-232: default to scanner-first flow — Enter saves
    // and returns focus to the scan bar so the next wedge scan cannot land in
    // the quantity input. Alt+Enter keeps keyboard-only row-by-row entry.
    if (moveToNext) {
      focusNextLine(line.id);
    } else {
      focusScanInput();
    }
  }

  function handleQuantityKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
    line: StockCountLine,
  ) {
    if (event.key === "Enter") {
      void handleLineKeyDown(event, line);
      return;
    }
    if (
      event.key === "Escape" ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.key.length !== 1
    ) {
      wedgeBurstRef.current.delete(line.id);
      return;
    }
    const now = Date.now();
    const previous = wedgeBurstRef.current.get(line.id);
    const continuing =
      previous !== undefined &&
      now - previous.lastTs <= WEDGE_SCAN_MAX_KEY_GAP_MS;
    const burst =
      continuing && previous
        ? {
            chars: previous.chars + event.key,
            lastTs: now,
            maxGap: Math.max(previous.maxGap, now - previous.lastTs),
            baseValue: previous.baseValue,
          }
        : {
            chars: event.key,
            lastTs: now,
            maxGap: 0,
            baseValue:
              lineValuesRef.current[line.id] ?? lineServerValue(line),
          };
    wedgeBurstRef.current.set(line.id, burst);
    if (isWedgeScanBurst(burst.chars.length, burst.maxGap)) {
      // A wedge scanner fired while a quantity field had focus: reject the
      // burst from the quantity, restore the field, and redirect it to the
      // scan bar without saving or raising a parse error.
      event.preventDefault();
      wedgeBurstRef.current.delete(line.id);
      suppressBlurSaveRef.current.add(line.id);
      setLineValue(line.id, burst.baseValue);
      setError(null);
      setSearchValue(burst.chars);
      setScanNotice(
        `Scan captured in the quantity field — press Enter to open “${burst.chars}”.`,
      );
      focusScanInput();
      return;
    }
    if (!isQuantityKeyAllowed(event.key)) {
      event.preventDefault();
    }
  }

  function handleScan() {
    const term = searchRef.current.trim();
    if (!term) return;
    const lower = term.toLowerCase();
    const matches = sessionRef.current.lines.filter((line) =>
      countLineMatchesSearch(line, term),
    );
    const exactMatches = matches.filter(
      (line) =>
        (line.material_barcode ?? "").toLowerCase() === lower ||
        (line.material_part_number ?? "").toLowerCase() === lower ||
        (line.material_code ?? "").toLowerCase() === lower,
    );
    if (exactMatches.length === 1) {
      const target = exactMatches[0];
      setError(null);
      setScanNotice(null);
      setSearchValue("");
      focusLineRequest(target.id);
      return;
    }
    if (exactMatches.length > 1 || matches.length > 1) {
      const count = exactMatches.length > 1 ? exactMatches.length : matches.length;
      // MDA-217: ambiguous scans keep the filter visible and list candidates
      // instead of silently jumping to the first match.
      setError(null);
      setSearchValue(term);
      setScanNotice(
        `${count} count lines match “${term}” — choose a line below or scan the exact barcode.`,
      );
      focusScanInput();
      return;
    }
    if (matches.length === 1) {
      const target = matches[0];
      setError(null);
      setScanNotice(null);
      setSearchValue("");
      focusLineRequest(target.id);
      return;
    }
    setError(
      errorState(
        `No count line matches “${term}”. Check the barcode or search an active material in this scope.`,
      ),
    );
    setScanNotice(null);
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

  async function handlePreviewRefresh() {
    if (
      busyRef.current ||
      queueRunningRef.current ||
      previewPending ||
      sessionRef.current.status !== "in_progress"
    ) {
      return;
    }
    setPreviewPending(true);
    setScanNotice(null);
    const result = await previewRefreshCountAction(sessionRef.current.id);
    setPreviewPending(false);
    if (result.error || !result.preview) {
      showFailure(result);
      return;
    }
    setRefreshPreview(result.preview);
    refreshDialogRef.current?.showModal();
  }

  function openStaleRefreshDialog() {
    const details = error?.staleDetails ?? null;
    if (!details) {
      void handlePreviewRefresh();
      return;
    }
    setRefreshPreview(details);
    refreshDialogRef.current?.showModal();
  }

  function jumpToLine(lineId: string) {
    setSearchValue("");
    setHighlightedLineId(lineId);
    focusLineRequest(lineId);
  }

  async function handleRefresh() {
    if (busyRef.current || queueRunningRef.current) return;
    const preview = refreshPreview;
    setBusyState(true);
    setError(null);
    setNotice(null);
    const result = await refreshCountAction(sessionRef.current.id);
    setBusyState(false);
    setScanNotice(null);
    refreshDialogRef.current?.close();
    if (result.error || !result.session) {
      showFailure(result);
      return;
    }
    const clearedIds =
      result.session.cleared_line_ids &&
      result.session.cleared_line_ids.length > 0
        ? result.session.cleared_line_ids
        : preview
          ? clearedCountedLines(preview).map((line) => line.line_id)
          : [];
    const currentSession = sessionRef.current;
    const previewCleared = preview ? clearedCountedLines(preview) : [];
    const clearedLabels = clearedIds.map((lineId) => {
      const previewLine = previewCleared.find((line) => line.line_id === lineId);
      if (previewLine) {
        return `${previewLine.material_code ?? previewLine.material_id} (${conditionLabel(previewLine.condition)})`;
      }
      const line = currentSession.lines.find((item) => item.id === lineId);
      return line
        ? `${line.material_code ?? line.material_id} (${conditionLabel(line.condition)})`
        : lineId.slice(0, 8);
    });
    applySession(result.session);
    markRecountNeeded(clearedIds);
    focusScanInput();
    const clearedCount = clearedIds.length;
    setNotice(
      clearedCount > 0
        ? `Snapshot updated — ${clearedCount} counted line${
            clearedCount === 1 ? "" : "s"
          } changed; recount: ${clearedLabels.join(", ")}`
        : "Snapshot updated — expected quantities changed; no counted lines were cleared.",
    );
    setRefreshPreview(null);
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
      headingRef.current?.focus();
      return;
    }
    applySession(result.session);
    headingRef.current?.focus();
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
    closeCancelDialog();
    applySession(result.session);
    setNotice("Count cancelled — no adjustments were created.");
    headingRef.current?.focus();
  }

  function closeCancelDialog() {
    setCancelReason("");
    setCancelError(null);
    cancelDialogRef.current?.close();
  }

  async function handleAdminClose() {
    const validation = validateAdminCloseReason(adminCloseReason);
    if (validation) {
      setAdminCloseError(validation);
      return;
    }
    setAdminClosePending(true);
    setAdminCloseError(null);
    const result = await adminCloseCountAction(
      sessionRef.current.id,
      adminCloseReason,
    );
    setAdminClosePending(false);
    if (result.error || !result.session) {
      setAdminCloseError(
        result.error ?? "The count could not be closed by an administrator.",
      );
      return;
    }
    adminCloseDialogRef.current?.close();
    applySession(result.session);
    setAdminCloseReason("");
    setNotice(
      "Count closed administratively — remaining proposed adjustments were rejected; stock was not changed.",
    );
    headingRef.current?.focus();
  }

  function closeAdminCloseDialog() {
    setAdminCloseReason("");
    setAdminCloseError(null);
    adminCloseDialogRef.current?.close();
  }

  const refreshCleared = refreshPreview
    ? clearedCountedLines(refreshPreview)
    : [];
  const visibleLineGroups: {
    key: string;
    code: string | null;
    name: string | null;
    lines: StockCountLine[];
  }[] = [];
  {
    const groupIndex = new Map<string, number>();
    for (const line of visibleLines) {
      let index = groupIndex.get(line.material_id);
      if (index === undefined) {
        index = visibleLineGroups.length;
        groupIndex.set(line.material_id, index);
        visibleLineGroups.push({
          key: line.material_id,
          code: line.material_code,
          name: line.material_name,
          lines: [],
        });
      }
      visibleLineGroups[index].lines.push(line);
    }
  }
  const scopeMaterialNames: Record<string, string> = {};
  for (const line of session.lines) {
    const label = line.material_name ?? line.material_code;
    if (label && !scopeMaterialNames[line.material_id]) {
      scopeMaterialNames[line.material_id] = label;
    }
  }
  const uncountedDialogLines = session.lines.filter(
    (line) => !line.counted || line.counted_quantity === null,
  );
  const varianceDialogLines = session.blind_count
    ? []
    : session.lines.filter(
        (line) =>
          line.counted_quantity !== null &&
          line.expected_quantity !== null &&
          Number(line.counted_quantity) !== Number(line.expected_quantity),
      );
  const varianceIncreaseTotal = varianceDialogLines.reduce((total, line) => {
    const delta =
      Number(line.counted_quantity) - Number(line.expected_quantity);
    return delta > 0 ? total + delta : total;
  }, 0);
  const varianceDecreaseTotal = varianceDialogLines.reduce((total, line) => {
    const delta =
      Number(line.counted_quantity) - Number(line.expected_quantity);
    return delta < 0 ? total + delta : total;
  }, 0);
  const zeroVarianceClose =
    session.status === "closed" &&
    (session.variance_count === 0 || session.adjustment_count === 0);

  return (
    <div className="cycle-count-sheet">
      <h2 ref={headingRef} tabIndex={-1} className="sr-only">
        Cycle count {session.code}
      </h2>
      {error ? (
        <div className="banner banner-error" role="alert">
          <strong>{error.message}</strong>
          {error.details.length > 0 && !error.staleDetails ? (
            <ul className="plain-list">
              {error.details.map((detail, index) => (
                <li key={`${index}-${detail}`}>{detail}</li>
              ))}
            </ul>
          ) : null}
          {error.stale && error.staleDetails ? (
            <div className="count-stale-recovery">
              <p className="field-hint">
                Snapshot captured{" "}
                {error.staleDetails.snapshot_at
                  ? formatDateTime(error.staleDetails.snapshot_at)
                  : "—"}
              </p>
              {error.staleDetails.stale_lines.length > 0 ? (
                <>
                  <h3 className="count-stale-heading">
                    Lines with changed stock
                  </h3>
                  <ul className="count-stale-lines">
                    {error.staleDetails.stale_lines.map((staleLine) => (
                      <li key={staleLine.line_id} className="count-stale-line">
                        <div className="count-stale-line-head">
                          <strong>
                            {staleLine.material_code ?? staleLine.material_id}
                          </strong>{" "}
                          {staleLine.material_name ?? ""}
                          <span
                            className={`count-condition-badge ${conditionBadgeClass(
                              staleLine.condition,
                            )}`}
                          >
                            {conditionLabel(staleLine.condition)}
                          </span>
                        </div>
                        <div className="field-hint">
                          Snapshot expected{" "}
                          {formatCountQuantity(staleLine.snapshot_expected)}
                          {staleLine.unit ? ` ${staleLine.unit}` : ""} → current
                          expected{" "}
                          {formatCountQuantity(staleLine.current_expected)}
                          {staleLine.unit ? ` ${staleLine.unit}` : ""} ·{" "}
                          {staleLine.counted
                            ? `Counted ${formatCountQuantity(
                                staleLine.counted_quantity,
                              )} — will be cleared on refresh`
                            : "Not counted"}
                        </div>
                        <button
                          type="button"
                          className="btn"
                          onClick={() => jumpToLine(staleLine.line_id)}
                        >
                          Jump to line
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              {error.staleDetails.movements.length > 0 ? (
                <>
                  <h3 className="count-stale-heading">
                    Stock movements since the snapshot
                  </h3>
                  <ul className="count-stale-movements">
                    {error.staleDetails.movements.map((movement) => (
                      <li key={movement.id}>
                        <span>
                          {countMovementLabel(movement.transaction_type)}{" "}
                          {formatCountVariance(movement.quantity)} ·{" "}
                          {movement.material_code ?? movement.material_id}{" "}
                          {movement.material_name ?? ""} (
                          {conditionLabel(movement.condition)})
                          {movement.approved_at
                            ? ` · ${formatDateTime(movement.approved_at)}`
                            : movement.created_at
                              ? ` · ${formatDateTime(movement.created_at)}`
                              : ""}
                        </span>{" "}
                        <Link
                          className="inline-link"
                          href={`/inventory/${movement.id}`}
                        >
                          View movement
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              <div className="decision-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={openStaleRefreshDialog}
                  disabled={busy || activeSaveLineId !== null}
                >
                  {refreshConfirmLabel(error.staleDetails)}
                </button>
              </div>
            </div>
          ) : error.stale ? (
            <div className="decision-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handlePreviewRefresh()}
                disabled={busy || previewPending || activeSaveLineId !== null}
              >
                {busy || previewPending
                  ? "Refreshing…"
                  : "Refresh snapshot & recount affected lines"}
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
              <span className="field-hint count-snapshot">
                Snapshot captured{" "}
                {session.snapshot_at
                  ? formatDateTime(session.snapshot_at)
                  : "—"}
              </span>
              <span className="field-hint">
                {session.blind_count
                  ? "Hide system stock from the counter (blind count) — expected quantities and variances are revealed after submit."
                  : `Blind count off — ${liveVarianceCount} live variance${
                      liveVarianceCount === 1 ? "" : "s"
                    } visible; expected stock is shown while counting.`}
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
                onChange={(event) => {
                  setSearchValue(event.target.value);
                  setScanNotice(null);
                }}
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
                <span className="field-hint">
                  Enter saves &amp; returns to scan · Alt+Enter next line · blur
                  autosaves
                </span>
              )}
              <button
                type="button"
                className="btn"
                onClick={() => void handlePreviewRefresh()}
                disabled={
                  busy ||
                  previewPending ||
                  activeSaveLineId !== null ||
                  hasQueuedLine ||
                  hasUnsavedLines
                }
                title="Review which lines will be refreshed before changing the snapshot"
              >
                {previewPending ? "Checking snapshot…" : "Refresh snapshot"}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => submitDialogRef.current?.showModal()}
                disabled={!canSubmitNow}
                aria-describedby="count-submit-hint"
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
          {scanNotice ? (
            <p className="field-hint count-scan-notice" role="status">
              {scanNotice}
            </p>
          ) : null}
          <p id="count-submit-hint" className="field-hint" role="status">
            {hasUnsavedLines
              ? hasFailedLine
                ? "Some lines are not saved. Fix or retry them before submitting."
                : "Unsaved changes — leave the field, press Enter, or use a count button to save before submitting."
              : !canSubmit
                ? "Count at least one line (enter 0 or use Found 0) to submit. Uncounted lines are excluded from submit."
                : "Submit count to create proposed adjustments; another inventory user must approve them before stock changes."}
          </p>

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
              {visibleLineGroups.map((group) => (
                <li key={group.key} className="count-material-group">
                  <div className="count-material-group-head">
                    <span className="count-material-group-title">
                      <strong>{group.code ?? "Material"}</strong>
                      {group.name ? ` · ${group.name}` : ""}
                    </span>
                    <span className="queue-sub">
                      {group.lines
                        .map((item) => conditionLabel(item.condition))
                        .join(" · ")}
                      {" · "}
                      {group.lines.length} line
                      {group.lines.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <ul className="count-line-group">
              {group.lines.map((line) => {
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
                        : linePillLabel(line);
                const recountNeeded = recountLineIds.includes(line.id);
                const highlighted = highlightedLineId === line.id;
                const helpId = `count-line-help-${line.id}`;
                return (
                  <li
                    key={line.id}
                    className={`count-line-card ${
                      line.counted ? "count-line-counted" : ""
                    } ${failed || invalid ? "count-line-failed" : ""} ${
                      recountNeeded ? "count-line-recount" : ""
                    } ${highlighted ? "count-line-highlighted" : ""}`}
                  >
                    <div className="count-line-main">
                      <div className="count-line-head">
                        <h3 className="count-line-title">
                          <span
                            className={`count-condition-badge ${conditionBadgeClass(
                              line.condition,
                            )}`}
                          >
                            {conditionLabel(line.condition)}
                          </span>
                        </h3>
                        <StatusPill status={pillStatus} label={pillLabel} />
                        <span
                          className="sr-only"
                          role="status"
                          aria-live="polite"
                          data-count-line-live={line.id}
                        >
                          {(() => {
                            const label = `${line.material_code ?? "Material"}${
                              line.material_name
                                ? ` ${line.material_name}`
                                : ""
                            } ${conditionLabel(line.condition)}`;
                            if (failed) return `${label} not saved — retry.`;
                            if (invalid) {
                              return `${label} not saved — check quantity.`;
                            }
                            if (saving) return `Saving ${label}.`;
                            if (queued) return `${label} unsaved — saving next.`;
                            if (saved) return `${label} saved.`;
                            return `${label} ${pillLabel}.`;
                          })()}
                        </span>
                        {recountNeeded ? (
                          <StatusPill status="pending" label="Recount needed" />
                        ) : null}
                      </div>
                      <div className="count-line-meta">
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
                          aria-describedby={helpId}
                          onFocus={() => {
                            suppressBlurSaveRef.current.delete(line.id);
                            wedgeBurstRef.current.delete(line.id);
                          }}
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
                            wedgeBurstRef.current.delete(line.id);
                            if (suppressBlurSaveRef.current.has(line.id)) {
                              suppressBlurSaveRef.current.delete(line.id);
                              return;
                            }
                            void persistLine(line.id, event.target.value);
                          }}
                          onKeyDown={(event) =>
                            handleQuantityKeyDown(event, line)
                          }
                          aria-label={`Counted ${conditionLabel(line.condition).toLowerCase()} quantity for ${line.material_code ?? "material"} in ${line.unit}`}
                        />
                        <button
                          type="button"
                          className="btn"
                          disabled={controlsDisabled}
                          aria-describedby={helpId}
                          title="Checked, found none — records 0 as the counted quantity."
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setError(null);
                            setLineValue(line.id, "0");
                            void persistLine(line.id, "0");
                          }}
                        >
                          Found 0
                        </button>
                        <button
                          type="button"
                          className="btn"
                          disabled={controlsDisabled}
                          aria-describedby={helpId}
                          title="Skip this line — excluded from the count submission."
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => {
                            setError(null);
                            setLineValue(line.id, "");
                            void persistLine(line.id, "");
                          }}
                        >
                          Skip line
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
                            and scan next
                          </span>
                        ) : null}
                      </div>
                      <p id={helpId} className="count-line-help">
                        <strong>Found 0</strong> = checked, found none (records
                        0; any difference from expected will propose an
                        adjustment on submit).{" "}
                        <strong>Skip line</strong> = excluded from submit.
                      </p>
                    </div>
                  </li>
                );
              })}
                  </ul>
                </li>
              ))}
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
                Count submitted — another inventory user must approve{" "}
                {session.pending_adjustment_count} variance adjustment
                {session.pending_adjustment_count === 1 ? "" : "s"}. Stock does
                not change until then; the submitter cannot approve their own
                adjustments.{" "}
                <Link
                  className="inline-link"
                  href={`/inventory?count=${session.id}#pending-approvals`}
                >
                  Open pending approvals for this count
                </Link>
              </p>
            ) : null}
            {session.status === "submitted" ? (
              <p className="field-hint">
                {canAdminCloseNow
                  ? "Stuck because the submitter is the only approver or no approver is available? Use Admin close count below to reject the remaining proposals with an audit note and close the count without changing stock."
                  : "If the submitter is the only approver or no approver is available, ask a system administrator to assign another inventory approver or administratively close the count with an audit note."}
              </p>
            ) : null}
            {session.status === "closed" ? (
              <p>
                {zeroVarianceClose
                  ? "Count closed automatically — no variances found. No stock adjustment was needed."
                  : `Count closed — ${session.adjustment_count} variance adjustment${
                      session.adjustment_count === 1 ? "" : "s"
                    } approved by another inventory user (${session.approved_adjustment_count} approved, ${session.rejected_adjustment_count} rejected).`}
              </p>
            ) : null}
            {session.status === "closed_with_rejections" ? (
              <p>
                Count closed with rejected variances —{" "}
                {session.approved_adjustment_count} approved,{" "}
                {session.rejected_adjustment_count} rejected. Rejected
                adjustments left stock unchanged and are recorded in this
                report.
                {session.admin_close_reason
                  ? ` Administratively closed by ${
                      session.admin_closed_by_name ?? "a system administrator"
                    }: ${session.admin_close_reason}`
                  : ""}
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
          {session.status === "submitted" &&
          session.other_approver_available === false ? (
            <div className="banner banner-warn" role="status">
              <strong>No other active approver available.</strong> You were
              the only active inventory approver when this count was
              submitted. The proposed adjustments stay pending until another
              inventory approver or system admin is assigned.
            </div>
          ) : null}
          <CountTimeline session={session} />
          <dl className="count-summary">
            <div>
              <dt>Location</dt>
              <dd>
                {session.location_code ?? "—"} · {session.location_name ?? "—"}
              </dd>
            </div>
            <div>
              <dt>Scope</dt>
              <dd>{countScopeLabel(session.scope, scopeMaterialNames)}</dd>
            </div>
            <div>
              <dt>Counting mode</dt>
              <dd>
                {session.blind_count ? "Blind count" : "Expected visible"}
              </dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>
                {formatDateTime(session.created_at)} ·{" "}
                {session.created_by_name ?? "—"}
              </dd>
            </div>
            <div>
              <dt>Started</dt>
              <dd>{formatDateTime(session.started_at)}</dd>
            </div>
            <div>
              <dt>Snapshot</dt>
              <dd>{formatDateTime(session.snapshot_at)}</dd>
            </div>
            {session.previous_count_id ? (
              <div>
                <dt>Previous count</dt>
                <dd>
                  <Link
                    className="inline-link"
                    href={`/inventory/cycle-counts/${session.previous_count_id}`}
                  >
                    View previous count
                  </Link>
                </dd>
              </div>
            ) : null}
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
            {session.admin_closed_at ? (
              <div>
                <dt>Administrative close</dt>
                <dd>
                  {formatDateTime(session.admin_closed_at)} ·{" "}
                  {session.admin_closed_by_name ?? "—"} ·{" "}
                  {session.admin_close_reason ?? "—"}
                </dd>
              </div>
            ) : null}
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
                    <th scope="col">Counted by</th>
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
                      <td>
                        {line.counted &&
                        (line.last_counted_by_name || line.last_counted_at) ? (
                          <>
                            <span className="table-title">
                              {line.last_counted_by_name ?? "—"}
                            </span>
                            {line.last_counted_at ? (
                              <span className="queue-sub">
                                {formatDateTime(line.last_counted_at)}
                              </span>
                            ) : null}
                          </>
                        ) : (
                          <span className="muted">—</span>
                        )}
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
            {canAdminCloseNow ? (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setAdminCloseError(null);
                  setAdminCloseReason("");
                  adminCloseDialogRef.current?.showModal();
                }}
              >
                Admin close count
              </button>
            ) : null}
            <Link
              className="btn"
              href={`/inventory/cycle-counts/${session.id}`}
            >
              Refresh status
            </Link>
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
        ref={refreshDialogRef}
        className="confirm-dialog count-dialog"
        aria-labelledby="count-refresh-title"
      >
        <h2 id="count-refresh-title" className="confirm-dialog-title">
          Refresh snapshot for {session.code}
        </h2>
        <div className="confirm-dialog-body">
          {refreshPreview ? (
            <>
              <p>
                Snapshot captured{" "}
                {refreshPreview.snapshot_at
                  ? formatDateTime(refreshPreview.snapshot_at)
                  : "—"}
                .
              </p>
              {refreshPreview.stale_lines.length === 0 ? (
                <p>
                  No expected quantities changed since the snapshot. No counted
                  lines will be cleared.
                </p>
              ) : (
                <>
                  <p>
                    <strong>
                      {refreshPreview.stale_lines.length} line
                      {refreshPreview.stale_lines.length === 1 ? "" : "s"}{" "}
                      changed
                    </strong>{" "}
                    at this location since the snapshot. Refreshing updates
                    expected quantities; counted entries on changed lines are
                    cleared and must be recounted.
                  </p>
                  {refreshCleared.length > 0 ? (
                    <>
                      <p>
                        <strong>
                          {refreshCleared.length} counted line
                          {refreshCleared.length === 1 ? "" : "s"} will be
                          cleared:
                        </strong>
                      </p>
                      <ul className="plain-list count-refresh-cleared">
                        {refreshCleared.map((clearedLine) => (
                          <li key={clearedLine.line_id}>
                            {clearedLine.material_code ??
                              clearedLine.material_id}{" "}
                            {clearedLine.material_name ?? ""} ·{" "}
                            {conditionLabel(clearedLine.condition)} · counted{" "}
                            {formatCountQuantity(clearedLine.counted_quantity)}
                            {clearedLine.unit ? ` ${clearedLine.unit}` : ""}
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p>No counted lines will be cleared.</p>
                  )}
                </>
              )}
              {hasUnsavedLines ? (
                <p className="field-error" role="alert">
                  Unsaved edits in this form will be discarded by the refresh.
                </p>
              ) : null}
            </>
          ) : (
            <p>Checking current stock…</p>
          )}
        </div>
        <div className="decision-actions confirm-dialog-actions">
          <button
            type="button"
            className="btn"
            onClick={() => refreshDialogRef.current?.close()}
            disabled={busy}
          >
            Keep counting
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleRefresh()}
            disabled={busy || previewPending || !refreshPreview}
          >
            {busy
              ? "Refreshing…"
              : refreshPreview
                ? refreshConfirmLabel(refreshPreview)
                : "Refresh snapshot"}
          </button>
        </div>
      </dialog>

      <dialog
        ref={submitDialogRef}
        className="confirm-dialog count-dialog"
        aria-labelledby="count-submit-title"
      >
        <h2 id="count-submit-title" className="confirm-dialog-title">
          Submit count {session.code}
        </h2>
        <div className="confirm-dialog-body" id="count-submit-dialog-summary">
          <p>
            <strong>
              {session.counted_line_count} of {session.line_count} lines counted.
            </strong>{" "}
            {uncountedDialogLines.length} uncounted line
            {uncountedDialogLines.length === 1 ? "" : "s"} will be excluded.
          </p>
          <p>
            Any difference from expected stock creates a proposed adjustment.
            Another inventory user must approve or reject it; stock changes
            only after approval.
          </p>
          {session.other_approver_available === false ? (
            <div className="banner banner-warn" role="alert">
              <strong>No other active inventory approver is available.</strong>{" "}
              If you submit this count, the proposed adjustments cannot be
              approved until another inventory approver or system admin is
              assigned. You can still submit and assign an approver first.
            </div>
          ) : null}
          {!session.blind_count ? (
            <div className="count-variance-summary">
              <strong>Variance summary</strong>{" "}
              {varianceDialogLines.length === 0 ? (
                <span>No differences from expected stock.</span>
              ) : (
                <span>
                  {varianceDialogLines.length} line
                  {varianceDialogLines.length === 1 ? "" : "s"}{" "}
                  {varianceDialogLines.length === 1 ? "differs" : "differ"} ·{" "}
                  +{formatCountQuantity(varianceIncreaseTotal)} increase ·{" "}
                  {formatCountVariance(varianceDecreaseTotal)} decrease
                </span>
              )}
            </div>
          ) : (
            <p>
              Blind count: expected quantities and variances are revealed after
              submission on this screen.
            </p>
          )}
          {uncountedDialogLines.length > 0 ? (
            <div className="count-dialog-lines-block">
              <strong>
                Uncounted lines excluded ({uncountedDialogLines.length})
              </strong>
              <ul className="count-dialog-lines">
                {uncountedDialogLines.map((line) => (
                  <li key={line.id}>
                    {line.material_code ?? line.material_id}
                    {line.material_name ? ` · ${line.material_name}` : ""} ·{" "}
                    {conditionLabel(line.condition)}
                  </li>
                ))}
              </ul>
            </div>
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
            aria-describedby="count-submit-dialog-summary"
          >
            {submitPending ? "Submitting…" : "Submit count"}
          </button>
        </div>
      </dialog>

      <dialog
        ref={cancelDialogRef}
        className="confirm-dialog count-dialog"
        aria-labelledby="count-cancel-title"
        onClose={() => {
          setCancelReason("");
          setCancelError(null);
        }}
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
              aria-describedby={
                cancelError ? "count-cancel-error" : undefined
              }
            />
          </div>
          {cancelError ? (
            <div
              id="count-cancel-error"
              className="banner banner-error"
              role="alert"
            >
              {cancelError}
            </div>
          ) : null}
        </div>
        <div className="decision-actions confirm-dialog-actions">
          <button
            type="button"
            className="btn"
            onClick={closeCancelDialog}
            disabled={cancelPending}
          >
            Keep count open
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

      <dialog
        ref={adminCloseDialogRef}
        className="confirm-dialog count-dialog"
        aria-labelledby="count-admin-close-title"
        onClose={() => {
          setAdminCloseReason("");
          setAdminCloseError(null);
        }}
      >
        <h2 id="count-admin-close-title" className="confirm-dialog-title">
          Administratively close {session.code}
        </h2>
        <div className="confirm-dialog-body">
          <p>
            This closes the submitted count and rejects the{" "}
            <strong>
              {session.pending_adjustment_count} remaining proposed adjustment
              {session.pending_adjustment_count === 1 ? "" : "s"}
            </strong>
            . Stock is not changed by this closure; proposed reservations are
            released. Any adjustments already approved by another inventory
            user stay posted. The count is recorded as{" "}
            <strong>closed with rejections</strong>.
          </p>
          <p>
            Your reason is required (10–500 characters), recorded in the audit
            trail and included in the rejection notice to the submitter.
          </p>
          <div className="field">
            <label htmlFor="count-admin-close-reason">
              Administrative close reason (required)
            </label>
            <textarea
              id="count-admin-close-reason"
              rows={3}
              minLength={10}
              maxLength={500}
              value={adminCloseReason}
              onChange={(event) => {
                setAdminCloseReason(event.target.value);
                setAdminCloseError(null);
              }}
              disabled={adminClosePending}
              aria-invalid={Boolean(adminCloseError)}
              aria-describedby={
                adminCloseError ? "count-admin-close-error" : undefined
              }
            />
            <span className="field-hint">
              Explain why the count cannot be completed, for example that the
              submitter is the only active inventory approver.
            </span>
          </div>
          {adminCloseError ? (
            <div
              id="count-admin-close-error"
              className="banner banner-error"
              role="alert"
            >
              {adminCloseError}
            </div>
          ) : null}
        </div>
        <div className="decision-actions confirm-dialog-actions">
          <button
            type="button"
            className="btn"
            onClick={closeAdminCloseDialog}
            disabled={adminClosePending}
          >
            Keep count open
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => void handleAdminClose()}
            disabled={adminClosePending}
          >
            {adminClosePending
              ? "Closing…"
              : "Close count with audit note"}
          </button>
        </div>
      </dialog>
    </div>
  );
}

"use client";

import {
  startTransition,
  useActionState,
  useState,
} from "react";

import {
  createReleaseAction,
  reverseReleaseAction,
} from "@/app/(app)/commercial/quotations/[id]/actions";
import {
  INITIAL_COMMERCIAL_ACTION_STATE,
  type CommercialActionState,
} from "@/lib/commercial-actions";

export interface ReleasableLine {
  lineNo: number;
  description: string;
  remaining: string;
}

export interface ReversibleRelease {
  id: string;
  materialId: string;
  quantity: number | string;
  releasedAt: string;
  quotationLineId: string;
}

function ReverseReleaseForm({
  quotationId,
  release,
  idempotencyKey,
}: {
  quotationId: string;
  release: ReversibleRelease;
  idempotencyKey: string;
}) {
  const [state, formAction, pending] = useActionState<
    CommercialActionState,
    FormData
  >(reverseReleaseAction, INITIAL_COMMERCIAL_ACTION_STATE);
  const [reason, setReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  function submit() {
    if (reason.trim().length > 500) {
      setLocalError("Keep the reversal reason under 500 characters.");
      return;
    }
    setLocalError(null);
    const data = new FormData();
    data.set("quotationId", quotationId);
    data.set("releaseId", release.id);
    data.set("reason", reason.trim());
    data.set("idempotencyKey", idempotencyKey);
    startTransition(() => formAction(data));
  }

  return (
    <div className="release-reverse-row">
      <div className="field">
        <label htmlFor={`reverse-reason-${release.id}`}>
          Reversal reason for release {release.id.slice(0, 8)} (optional)
        </label>
        <input
          id={`reverse-reason-${release.id}`}
          value={reason}
          maxLength={500}
          disabled={pending}
          aria-invalid={Boolean(localError || state.fieldErrors.reason)}
          onChange={(event) => {
            setReason(event.target.value);
            setLocalError(null);
          }}
        />
      </div>
      {localError || state.error ? (
        <div className="banner banner-error" role="alert">
          {localError ?? state.error}
        </div>
      ) : null}
      <button
        type="button"
        className="btn"
        onClick={submit}
        disabled={pending}
      >
        {pending ? "Reversing…" : "Reverse release"}
      </button>
      <p className="field-hint">
        Creates a compensating reversed record and restores unconsumed issued
        stock. Decide pending material movements first.
      </p>
    </div>
  );
}

export function ReleasePanel({
  quotationId,
  quotationStatus,
  partLines,
  approvedPoId,
  approvedPoNumber,
  releases,
  canRelease,
}: {
  quotationId: string;
  quotationStatus: string;
  partLines: ReleasableLine[];
  approvedPoId: string | null;
  approvedPoNumber?: string | null;
  releases: ReversibleRelease[];
  canRelease: boolean;
}) {
  const [state, formAction, pending] = useActionState<
    CommercialActionState,
    FormData
  >(createReleaseAction, INITIAL_COMMERCIAL_ACTION_STATE);
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [exceptionType, setExceptionType] = useState("warranty");
  const [exceptionReason, setExceptionReason] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [idempotencyKey] = useState(() => {
    try {
      return crypto.randomUUID();
    } catch {
      return `release-${Date.now()}`;
    }
  });

  const usableLines = partLines.filter(
    (line) => Number(line.remaining) > 0,
  );
  const generalError =
    localError ?? (Object.keys(state.fieldErrors).length > 0 ? null : state.error);

  function submitRelease() {
    const lines = [];
    for (const line of usableLines) {
      const raw = (quantities[line.lineNo] ?? "").trim();
      if (!raw) continue;
      const quantity = Number(raw);
      if (!Number.isFinite(quantity) || quantity <= 0) {
        setLocalError(`Line ${line.lineNo} needs a quantity greater than 0.`);
        return;
      }
      if (quantity > Number(line.remaining)) {
        setLocalError(
          `Line ${line.lineNo} only has ${line.remaining} left to release.`,
        );
        return;
      }
      lines.push({ line_no: line.lineNo, quantity });
    }
    if (lines.length === 0) {
      setLocalError("Enter a quantity for at least one part line.");
      return;
    }
    if (!approvedPoId && !exceptionReason.trim()) {
      setLocalError(
        "Record why parts are released without an approved PO (warranty/AMC exception).",
      );
      return;
    }
    setLocalError(null);
    const data = new FormData();
    data.set("quotationId", quotationId);
    data.set("purchaseOrderId", approvedPoId ?? "");
    data.set("exceptionType", approvedPoId ? "" : exceptionType);
    data.set("exceptionReason", approvedPoId ? "" : exceptionReason.trim());
    data.set("linesJson", JSON.stringify(lines));
    data.set("idempotencyKey", idempotencyKey);
    startTransition(() => formAction(data));
  }

  return (
    <div className="release-panel">
      {!canRelease ? (
        <p className="field-hint">
          Parts release and reversal require an inventory user or system-admin
          role.
        </p>
      ) : null}
      {canRelease && quotationStatus !== "accepted" ? (
        <p className="field-hint">
          Parts can be released only after the quotation is customer-accepted.
        </p>
      ) : null}
      {canRelease && quotationStatus === "accepted" ? (
        <div className="release-create-box">
          <h3 className="approval-chain-title">Release parts</h3>
          {usableLines.length === 0 ? (
            <p className="field-hint">
              No part lines have remaining quantity to release.
            </p>
          ) : (
            <>
              <div className="release-lines">
                {usableLines.map((line) => (
                  <div className="field" key={line.lineNo}>
                    <label htmlFor={`release-qty-${line.lineNo}`}>
                      Line {line.lineNo}: {line.description} (remaining{" "}
                      {line.remaining})
                    </label>
                    <input
                      id={`release-qty-${line.lineNo}`}
                      value={quantities[line.lineNo] ?? ""}
                      inputMode="decimal"
                      disabled={pending}
                      placeholder="0"
                      onChange={(event) =>
                        setQuantities((current) => ({
                          ...current,
                          [line.lineNo]: event.target.value,
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
              {approvedPoId ? (
                <p className="field-hint">
                  Releasing against approved PO{" "}
                  {approvedPoNumber ?? approvedPoId.slice(0, 8)}.
                </p>
              ) : (
                <>
                  <div className="field">
                    <label htmlFor="release-exception-type">
                      Exception type (no approved PO)
                    </label>
                    <select
                      id="release-exception-type"
                      value={exceptionType}
                      disabled={pending}
                      onChange={(event) => setExceptionType(event.target.value)}
                    >
                      <option value="warranty">Warranty</option>
                      <option value="amc">AMC</option>
                      <option value="goodwill">Goodwill</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="release-exception-reason">
                      Exception reason (required without approved PO)
                    </label>
                    <textarea
                      id="release-exception-reason"
                      rows={2}
                      maxLength={500}
                      value={exceptionReason}
                      disabled={pending}
                      onChange={(event) => {
                        setExceptionReason(event.target.value);
                        setLocalError(null);
                      }}
                    />
                  </div>
                </>
              )}
              {generalError ? (
                <div className="banner banner-error" role="alert">
                  <span>{generalError}</span>
                  {state.requestId ? (
                    <span className="field-hint queue-error-ref">
                      Reference: <code>{state.requestId}</code>
                    </span>
                  ) : null}
                </div>
              ) : null}
              {state.fieldErrors.reason ||
              state.fieldErrors.exception_reason ||
              state.fieldErrors.lines ? (
                <p className="field-error" role="alert">
                  {state.fieldErrors.reason ??
                    state.fieldErrors.exception_reason ??
                    state.fieldErrors.lines}
                </p>
              ) : null}
              <div className="decision-actions">
                <button
                  className="btn btn-primary"
                  type="button"
                  onClick={submitRelease}
                  disabled={pending}
                >
                  {pending ? "Recording release…" : "Record parts release"}
                </button>
              </div>
            </>
          )}
        </div>
      ) : null}

      {canRelease && releases.length > 0 ? (
        <div className="release-reverse-list">
          <h3 className="approval-chain-title">Reverse an approved release</h3>
          {releases.map((release) => (
            <ReverseReleaseForm
              key={release.id}
              quotationId={quotationId}
              release={release}
              idempotencyKey={idempotencyKey}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

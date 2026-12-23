"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";

import {
  issueContactVerificationAction,
  verifyContactVerificationAction,
} from "@/app/(app)/centres/[id]/actions";
import type { CentreContactVerification } from "@/domain/types";
import { formatDateTime } from "@/lib/format";
import {
  INITIAL_CONTACT_VERIFICATION_STATE,
  contactVerificationStatusLabel,
} from "@/lib/centre-correction";

function ActionSubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="btn" disabled={pending}>
      {pending ? "Working…" : label}
    </button>
  );
}

function StatusResult({
  error,
  message,
  verificationCode,
}: {
  error: string | null;
  message: string | null;
  verificationCode?: string | null;
}) {
  if (error) {
    return (
      <div className="banner banner-error" role="alert">
        {error}
      </div>
    );
  }
  if (!message) return null;
  return (
    <div className="banner banner-ok" role="status">
      {message}
      {verificationCode ? (
        <span className="mono"> Code: {verificationCode}</span>
      ) : null}
    </div>
  );
}

export function ContactVerificationPanel({
  centreId,
  status,
  canApprove,
  defaultPhone,
}: {
  centreId: string;
  status: CentreContactVerification | null;
  canApprove: boolean;
  defaultPhone: string;
}) {
  const [issueState, issueAction] = useActionState(
    issueContactVerificationAction,
    INITIAL_CONTACT_VERIFICATION_STATE,
  );
  const [verifyState, verifyAction] = useActionState(
    verifyContactVerificationAction,
    INITIAL_CONTACT_VERIFICATION_STATE,
  );
  const [phone, setPhone] = useState(defaultPhone);
  const [code, setCode] = useState("");

  if (!status) {
    return <p className="muted">Contact verification status unavailable.</p>;
  }
  const verified = status.verified || status.status === "verified";
  const issuedInSession = Boolean(issueState.message && !issueState.error);
  const verifiedInSession = Boolean(verifyState.message && !verifyState.error);
  const pending =
    (status.status === "pending" || issuedInSession) && !verifiedInSession;

  return (
    <div className="contact-verification">
      <dl className="kv">
        <div>
          <dt>Status</dt>
          <dd>
            <strong>{contactVerificationStatusLabel(status)}</strong>
          </dd>
        </div>
        <div>
          <dt>Verified phone</dt>
          <dd className="mono">{status.masked_phone ?? "—"}</dd>
        </div>
        {status.verified_at ? (
          <div>
            <dt>Verified</dt>
            <dd>{formatDateTime(status.verified_at)}</dd>
          </div>
        ) : null}
        {status.expires_at ? (
          <div>
            <dt>Code expires</dt>
            <dd>{formatDateTime(status.expires_at)}</dd>
          </div>
        ) : null}
        {status.attempts_remaining !== null ? (
          <div>
            <dt>Attempts remaining</dt>
            <dd>{status.attempts_remaining}</dd>
          </div>
        ) : null}
      </dl>

      {!canApprove ? (
        <p className="field-hint">
          Only approval roles (reporting manager, master data or system admin)
          can issue or verify contact codes.
        </p>
      ) : verified || verifiedInSession ? (
        <>
          <p className="field-hint">
            The primary contact is verified. Changing the phones in a correction
            request revokes this verification and requires a new code.
          </p>
          {verifiedInSession ? (
            <StatusResult error={verifyState.error} message={verifyState.message} />
          ) : null}
        </>
      ) : (
        <>
          <form action={issueAction} className="decision-form">
            <input type="hidden" name="centreId" value={centreId} />
            <div className="field">
              <label htmlFor="contact-verify-phone">
                Phone to verify
              </label>
              <input
                id="contact-verify-phone"
                name="phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                maxLength={24}
                placeholder="+91..."
              />
              <span className="field-hint">
                The code is sent only to this phone number.
              </span>
            </div>
            <div className="decision-actions">
              <ActionSubmitButton label="Send verification code" />
            </div>
          </form>
          <StatusResult
            error={issueState.error}
            message={issueState.message}
            verificationCode={issueState.verificationCode}
          />

          {pending ? (
            <>
              <form action={verifyAction} className="decision-form">
                <input type="hidden" name="centreId" value={centreId} />
                <div className="field">
                  <label htmlFor="contact-verify-code">
                    6-digit verification code
                  </label>
                  <input
                    id="contact-verify-code"
                    name="code"
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                  />
                </div>
                <div className="decision-actions">
                  <ActionSubmitButton label="Verify contact" />
                </div>
              </form>
              <StatusResult
                error={verifyState.error}
                message={verifyState.message}
              />
            </>
          ) : null}
        </>
      )}
    </div>
  );
}

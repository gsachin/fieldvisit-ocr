"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

import { loginAction } from "@/app/login/actions";
import {
  INITIAL_LOGIN_FORM_STATE,
  type LoginErrorCopy,
} from "@/lib/login";

import { LoginErrorNotice } from "./LoginErrorNotice";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button className="btn btn-primary btn-block login-submit" type="submit" disabled={pending}>
      {pending ? "Signing in…" : "Sign in"}
    </button>
  );
}

export function LoginForm({
  initialError = null,
}: {
  initialError?: LoginErrorCopy | null;
}) {
  const [state, formAction] = useActionState(loginAction, {
    ...INITIAL_LOGIN_FORM_STATE,
    error: initialError,
  });
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const seenAttempt = useRef(0);

  useEffect(() => {
    if (state.attempt <= seenAttempt.current) return;
    seenAttempt.current = state.attempt;
    if (!state.error) return;
    setPassword("");
    setShowPassword(false);
    passwordRef.current?.focus();
  }, [state.attempt, state.error]);

  const hasError = state.error !== null;
  const phoneDescribedBy = hasError ? "phone-hint login-error" : "phone-hint";
  const passwordDescribedBy = hasError
    ? "password-hint login-error"
    : undefined;

  return (
    <form action={formAction}>
      {state.error ? <LoginErrorNotice error={state.error} /> : null}
      <div className="field">
        <label htmlFor="phone">Phone number</label>
        <input
          id="phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          placeholder="+91 98123 45678"
          required
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          aria-invalid={hasError || undefined}
          aria-describedby={phoneDescribedBy}
        />
        <span className="field-hint" id="phone-hint">
          Include your country code — for example +91 or +44.
        </span>
      </div>
      <div className="field">
        <label htmlFor="password">Password</label>
        <div className="login-input-wrap">
          <input
            ref={passwordRef}
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Enter your password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            aria-invalid={hasError || undefined}
            aria-describedby={passwordDescribedBy}
          />
          <button
            type="button"
            className="login-eye"
            aria-label={showPassword ? "Hide password" : "Show password"}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((visible) => !visible)}
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
        {hasError ? (
          <span className="field-hint" id="password-hint">
            Check that Caps Lock is off and try again.
          </span>
        ) : null}
      </div>
      <SubmitButton />
    </form>
  );
}

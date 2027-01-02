// Flow 03: sign-in error copy, safe query-code mapping and form state.
//
// Error codes (never raw user-supplied query text) are mapped to fixed,
// approved copy so /login?error=... cannot be used to spoof messages.

export type LoginErrorKind =
  | "invalid"
  | "rate_limit"
  | "oidc"
  | "validation"
  | "generic";

export interface LoginErrorCopy {
  kind: LoginErrorKind;
  title: string;
  detail: string;
}

export const LOGIN_ERROR_COPY = {
  invalid_credentials: {
    kind: "invalid",
    title: "The phone number or password is incorrect.",
    detail: "Check both and try again.",
  },
  rate_limited: {
    kind: "rate_limit",
    title: "Too many sign-in attempts.",
    detail: "Wait a minute and try again.",
  },
  oidc_required: {
    kind: "oidc",
    title: "Password sign-in is disabled in this environment.",
    detail: "Continue with your identity provider.",
  },
  oidc_unavailable: {
    kind: "oidc",
    title: "Identity provider is not configured.",
    detail: "Use password sign-in or contact your administrator.",
  },
  oidc_cancelled: {
    kind: "oidc",
    title: "Sign-in was cancelled or invalid.",
    detail: "Try again.",
  },
  oidc_verify_failed: {
    kind: "oidc",
    title: "Sign-in could not be verified.",
    detail: "Try again.",
  },
  sign_in_failed: {
    kind: "generic",
    title: "Sign in failed.",
    detail: "Try again.",
  },
} as const satisfies Record<string, LoginErrorCopy>;

export type LoginErrorCode = keyof typeof LOGIN_ERROR_COPY;

const LOGIN_ERROR_CODES = new Set<string>(Object.keys(LOGIN_ERROR_COPY));

export function isLoginErrorCode(value: string): value is LoginErrorCode {
  return LOGIN_ERROR_CODES.has(value);
}

/** Resolve a known error code from the URL; unknown values are ignored. */
export function loginErrorFromCode(
  code: string | null | undefined,
): LoginErrorCopy | null {
  if (!code || !isLoginErrorCode(code)) return null;
  return LOGIN_ERROR_COPY[code];
}

export function validationLoginError(message: string | undefined): LoginErrorCopy {
  return {
    kind: "validation",
    title: (message ?? "").trim() || "Enter your phone number and password.",
    detail: "",
  };
}

export function loginErrorForApi(input: {
  status?: number;
  code?: string;
}): LoginErrorCopy {
  if (input.status === 401 || input.code === "INVALID_CREDENTIALS") {
    return LOGIN_ERROR_COPY.invalid_credentials;
  }
  if (input.status === 429 || input.code === "RATE_LIMITED") {
    return LOGIN_ERROR_COPY.rate_limited;
  }
  if (input.status === 409 || input.code === "USER_OIDC_REQUIRED") {
    return LOGIN_ERROR_COPY.oidc_required;
  }
  return LOGIN_ERROR_COPY.sign_in_failed;
}

export interface LoginFormState {
  error: LoginErrorCopy | null;
  phone: string;
  attempt: number;
}

export const INITIAL_LOGIN_FORM_STATE: LoginFormState = {
  error: null,
  phone: "",
  attempt: 0,
};

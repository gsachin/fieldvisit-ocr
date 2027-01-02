import type { LoginErrorCopy } from "@/lib/login";

export function LoginErrorNotice({
  error,
  id = "login-error",
}: {
  error: LoginErrorCopy;
  id?: string;
}) {
  return (
    <div className="login-error" id={id} role="alert">
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7.5v5.5" />
        <path d="M12 16.5h.01" />
      </svg>
      <span>
        <strong>{error.title}</strong>
        {error.detail ? <> {error.detail}</> : null}
      </span>
    </div>
  );
}

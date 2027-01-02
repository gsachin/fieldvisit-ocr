import { redirect } from "next/navigation";

import { LoginErrorNotice } from "@/components/LoginErrorNotice";
import { LoginForm } from "@/components/LoginForm";
import { homeRouteForRoles } from "@/domain/access";
import { getSession } from "@/infrastructure/auth";
import { isOidcConfigured } from "@/infrastructure/oidc";
import { loginErrorFromCode } from "@/lib/login";

import { oidcLoginAction } from "./actions";

export const metadata = { title: "Sign in" };

const STORY_POINTS = [
  "Centre approvals and the trusted centre directory",
  "Service ticket approvals, visit progress and service reports",
  "Inventory: pending material movements, stock, receipts and counts",
  "Commercial quotations, purchase orders and releases",
];

function CheckIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12.5l4.2 4.2L19 7" />
    </svg>
  );
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; loggedout?: string }>;
}) {
  const session = await getSession();
  if (session) redirect(homeRouteForRoles(session.roles));
  const { error: errorCode, loggedout } = await searchParams;
  const queryError = loginErrorFromCode(errorCode);
  const signedOut = loggedout === "1" && !queryError;
  const oidcConfigured = isOidcConfigured();

  return (
    <main className="login-shell">
      <section className="login-story">
        <div>
          <div className="story-brand">
            <span className="story-mark" aria-hidden="true">
              A
            </span>
            <span className="story-brand-text">
              <strong>Anita Medical</strong>
              <span>Operations console</span>
            </span>
          </div>
          <span className="story-eyebrow">Field service operations</span>
          <h1>Service operations, from first visit to final report.</h1>
          <p className="login-lede">
            One console for the office team: approve centre changes, manage
            service tickets, keep stock accurate and run quotations, purchase
            orders and finance hand-off.
          </p>
          <ul className="login-points">
            {STORY_POINTS.map((point) => (
              <li key={point}>
                <CheckIcon />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="story-foot">
          Secure internal console · Anita Medical Field Service. Access is
          limited by your role. Field visits are captured in the Anita Android
          app.
        </div>
      </section>

      <section className="login-form-wrap">
        <div className="login-card">
          <h2>Sign in</h2>
          <p className="login-card-sub">
            Use the operations account issued to you.
          </p>
          {signedOut ? (
            <div className="form-info" role="status">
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
                <path d="M5 12.5l4.2 4.2L19 7" />
              </svg>
              <span>
                You have been signed out. Sign in with another account.
              </span>
            </div>
          ) : null}
          {oidcConfigured ? (
            <>
              {queryError ? <LoginErrorNotice error={queryError} /> : null}
              <form action={oidcLoginAction}>
                <button className="btn btn-primary btn-block" type="submit">
                  Sign in with identity provider
                </button>
              </form>
            </>
          ) : (
            <LoginForm
              key={queryError ? errorCode : "initial"}
              initialError={queryError}
            />
          )}
          <div className="login-help">
            <span>Forgot password? Contact your administrator.</span>
          </div>
          <p className="login-meta-note">
            Sign-in errors never reveal whether a phone number exists. Use only
            your own account; every action is recorded.
          </p>
        </div>
      </section>
    </main>
  );
}

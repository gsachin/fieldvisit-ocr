import Link from "next/link";

import { homeRouteForRoles } from "@/domain/access";
import { getSession } from "@/infrastructure/auth";

export default async function NotFound() {
  const session = await getSession();
  const home = session ? homeRouteForRoles(session.roles) : null;
  const workspaceHref = home && home !== "/no-access" ? home : null;

  return (
    <main className="state-page state-page--standalone">
      <section className="state-card" aria-labelledby="not-found-title">
        <div className="state-icon" aria-hidden="true">
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4 4" />
          </svg>
        </div>
        <div className="state-eyebrow">Error 404</div>
        <h1 id="not-found-title">We couldn’t find that page</h1>
        <p>
          The link may be out of date, or the page may have moved. Check the
          address, or return to your workspace.
        </p>
        <div className="state-actions">
          {workspaceHref ? (
            <Link href={workspaceHref} className="btn btn-primary">
              Go to your workspace
            </Link>
          ) : null}
          <Link href="/login" className="btn">
            Sign in
          </Link>
        </div>
        <p className="field-hint state-hint">
          Your workspace link is based on your role. If you are not signed in,
          Sign in returns you to the login page.
        </p>
      </section>
    </main>
  );
}

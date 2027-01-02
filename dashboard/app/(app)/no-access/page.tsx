import Link from "next/link";

import { logoutAction } from "@/app/login/actions";
import { ROLE_LABELS, homeRouteForRoles, roleLabel } from "@/domain/access";
import { requireSession } from "@/infrastructure/auth";

export const metadata = { title: "No access" };

const KNOWN_ROLES = new Set(Object.keys(ROLE_LABELS));

export default async function NoAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ required?: string }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  // Only render role codes we know; ignore arbitrary query text.
  const requiredRoles = Array.from(
    new Set(
      (params.required ?? "")
        .split(",")
        .map((role) => role.trim())
        .filter((role) => KNOWN_ROLES.has(role)),
    ),
  );
  const currentRoles = session.roles.map(roleLabel).join(", ");
  const currentRoleLabel =
    currentRoles.length > 0 ? currentRoles : "No assigned role";
  const allowedRolesLabel =
    requiredRoles.length > 0
      ? requiredRoles.map(roleLabel).join(" or ")
      : "Operations, master-data or administrator role";
  const home = homeRouteForRoles(session.roles);
  const permittedHome = home !== "/no-access" ? home : null;

  return (
    <div className="state-page">
      <section className="state-card" aria-labelledby="no-access-title">
        <div className="state-icon state-icon--warn" aria-hidden="true">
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
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
        </div>
        <div className="state-eyebrow">Access</div>
        <h1 id="no-access-title">No access to this page</h1>
        <p>
          The Operations Console is for operations, master-data and
          administrator roles. You are signed in with a role that cannot open
          this page. If you need access, ask an administrator to grant the
          required role.
        </p>
        <div className="state-roles">
          <span className="pill pill-neutral">
            Current role: {currentRoleLabel}
          </span>
          <span className="pill pill-info">
            Allowed on this page: {allowedRolesLabel}
          </span>
        </div>
        <div className="callout">
          <strong>For field visits, use the Anita field app.</strong>
          <p>
            Centre capture, tickets, materials and service reports are
            completed in the Android app.
          </p>
        </div>
        <div className="state-actions">
          {permittedHome ? (
            <Link href={permittedHome} className="btn btn-primary">
              Go to your workspace
            </Link>
          ) : null}
          <form action={logoutAction}>
            <button className="btn" type="submit">
              Sign out / switch account
            </button>
          </form>
        </div>
        <p className="field-hint state-hint">
          “Go to your workspace” only appears when your roles have a valid
          landing page. “Sign out / switch account” ends this session before
          opening the login page.
        </p>
      </section>
    </div>
  );
}

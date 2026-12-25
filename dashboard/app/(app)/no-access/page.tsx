import Link from "next/link";

import { PageHeader } from "@/components/ui/PageHeader";
import { homeRouteForRoles, roleLabel } from "@/domain/access";
import { requireSession } from "@/infrastructure/auth";

export const metadata = { title: "No access" };

export default async function NoAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ required?: string }>;
}) {
  const session = await requireSession();
  const params = await searchParams;
  const required = (params.required ?? "")
    .split(",")
    .map((role) => role.trim())
    .filter(Boolean);
  const currentRoles =
    session.roles.length > 0
      ? session.roles.map(roleLabel).join(", ")
      : "No assigned role";
  const home = homeRouteForRoles(session.roles);
  const permittedHome = home !== "/no-access" ? home : null;

  return (
    <>
      <PageHeader
        title="No access"
        subtitle="This console is for operations, master-data and administrator roles."
        meta={session.name}
      />
      <div className="panel">
        <div className="empty">
          <strong>Your account cannot open this page.</strong>
          {required.length > 0 ? (
            <span>
              Required role: {required.map(roleLabel).join(" or ")}. Your
              current role: {currentRoles}.
            </span>
          ) : (
            <span>
              This page is restricted to an operations, master-data or
              administrator role. Your current role: {currentRoles}.
            </span>
          )}
          <span>
            If you need access, ask an administrator to grant the required
            role. For field visits, use the Anita field app.
          </span>
          {permittedHome ? (
            <Link href={permittedHome} className="btn btn-primary">
              Go to your workspace
            </Link>
          ) : null}
          <Link href="/login" className="btn">
            Sign in with another account
          </Link>
        </div>
      </div>
    </>
  );
}

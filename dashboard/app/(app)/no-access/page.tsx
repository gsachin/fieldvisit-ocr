import Link from "next/link";

import { PageHeader } from "@/components/ui/PageHeader";
import { requireSession } from "@/infrastructure/auth";

export default async function NoAccessPage() {
  const session = await requireSession();
  return (
    <>
      <PageHeader
        title="No access"
        subtitle="This console is for operations, master-data and administrator roles."
        meta={session.name}
      />
      <div className="panel">
        <div className="empty">
          <strong>Your account does not include an operations role.</strong>
          <span>
            Ask an administrator to add a reporting, master-data or system role
            to your account.
          </span>
          <Link href="/login" className="btn">
            Sign in with another account
          </Link>
        </div>
      </div>
    </>
  );
}

import Link from "next/link";

import { Breadcrumbs } from "@/components/Breadcrumbs";
import { PageHeader } from "@/components/ui/PageHeader";
import { getSession } from "@/infrastructure/auth";

export default async function TransferNotFound() {
  const session = await getSession();
  return (
    <>
      <Breadcrumbs
        route="/inventory/transfers/[id]"
        roles={session?.roles ?? []}
        currentLabel="Not found"
      />
      <PageHeader
        title="Transfer not found"
        subtitle="This transfer does not exist or is not available to your role."
      />
      <Link className="btn" href="/inventory/transfers">
        Back to transfers
      </Link>
    </>
  );
}

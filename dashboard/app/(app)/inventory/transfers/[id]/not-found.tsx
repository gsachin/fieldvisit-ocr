import Link from "next/link";

import { PageHeader } from "@/components/ui/PageHeader";

export default function TransferNotFound() {
  return (
    <>
      <div className="crumb">
        <Link href="/inventory/transfers">Transfers</Link>
        <span aria-hidden="true">/</span>
        <span>Not found</span>
      </div>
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

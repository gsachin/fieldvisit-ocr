import Link from "next/link";

import { CycleCountSheet } from "@/components/CycleCountSheet";
import { PageHeader } from "@/components/ui/PageHeader";
import { apiGet } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import { formatDateTime } from "@/lib/format";
import { countStatusLabel } from "@/lib/cycle-counts";
import type { StockCountSession } from "@/domain/types";

export const dynamic = "force-dynamic";

export default async function CycleCountDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const { id } = await params;

  let count: StockCountSession | null = null;
  let error: string | null = null;
  try {
    count = await apiGet<StockCountSession>(
      `/v1/inventory/counts/${encodeURIComponent(id)}`,
      session.phone,
    );
  } catch (err) {
    error =
      err instanceof Error ? err.message : "The cycle count could not load.";
  }

  if (!count) {
    return (
      <>
        <PageHeader title="Cycle count" subtitle="Cycle count session" />
        <div className="banner banner-error" role="alert">
          {error ?? "The cycle count could not be found."}{" "}
          <Link className="inline-link" href="/inventory/cycle-counts">
            Back to cycle counts
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={`Cycle count ${count.code}`}
        subtitle={`${count.location_code ?? "Location"} · ${
          count.location_name ?? ""
        } · ${countStatusLabel(count.status)}${
          count.blind_count ? " · blind count" : " · expected visible"
        }`}
        meta={
          <>
            <Link className="inline-link" href="/inventory/cycle-counts">
              Cycle counts
            </Link>
            <Link className="inline-link" href="/inventory">
              Inventory
            </Link>
            <Link className="inline-link" href="/inventory/locations">
              Locations
            </Link>
            <span>Created {formatDateTime(count.created_at)}</span>
          </>
        }
      />
      <CycleCountSheet initial={count} />
    </>
  );
}

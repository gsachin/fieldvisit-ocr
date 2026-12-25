import Link from "next/link";

import { CycleCountCreateForm } from "@/components/CycleCountCreateForm";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import { INVENTORY_ROLES, requireRole } from "@/infrastructure/auth";
import type {
  MaterialMaster,
  MaterialMasterList,
  StockCountSession,
  StockLocation,
  StockLocationList,
} from "@/domain/types";

export const metadata = { title: "New cycle count" };

export const dynamic = "force-dynamic";

export default async function NewCycleCountPage({
  searchParams,
}: {
  searchParams: Promise<{ previous?: string }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const canDisableBlind = session.roles.includes("system_admin");
  const params = await searchParams;
  const previousId = (params.previous ?? "").trim();

  let locations: StockLocation[] = [];
  let locationsError: string | null = null;
  try {
    const response = await apiGet<StockLocationList>(
      "/v1/stock-locations",
      session.phone,
    );
    locations = response.items.filter((location) => location.active);
  } catch (err) {
    locationsError =
      err instanceof Error ? err.message : "Stock locations could not load.";
  }

  // MDA-237/IU-108: page through the whole active material master instead of
  // silently stopping at the first 200 rows (material 201+ must be selectable).
  let materials: MaterialMaster[] = [];
  let materialsError: string | null = null;
  {
    const seenCursors = new Set<string>();
    let cursor = "";
    for (let page = 0; page < 100; page += 1) {
      const query = new URLSearchParams({ limit: "200" });
      if (cursor) query.set("cursor", cursor);
      try {
        const response = await apiGet<MaterialMasterList>(
          `/v1/materials?${query.toString()}`,
          session.phone,
        );
        materials = materials.concat(
          response.items.filter((material) => material.active),
        );
        const next = response.next_cursor ?? "";
        if (!next) break;
        if (seenCursors.has(next)) {
          materialsError =
            "The material list cursor repeated; only the loaded materials are shown.";
          break;
        }
        seenCursors.add(next);
        cursor = next;
      } catch (err) {
        materialsError =
          err instanceof Error ? err.message : "Materials could not load.";
        break;
      }
    }
  }

  let previous: StockCountSession | null = null;
  let previousError: string | null = null;
  if (previousId) {
    try {
      previous = await apiGet<StockCountSession>(
        `/v1/inventory/counts/${encodeURIComponent(previousId)}`,
        session.phone,
      );
    } catch (err) {
      previousError =
        err instanceof Error
          ? err.message
          : "The previous count could not load.";
    }
  }

  // MDA-207: a bad ?previous= must block the setup form so a fresh unlinked
  // count cannot be started from a failed recount link.
  const previousBlocked = Boolean(previousId) && previous === null;

  if (previousBlocked) {
    return (
      <>
        <PageHeader
          title={previousId ? "Recount unavailable" : "New cycle count"}
          subtitle="The previous count could not be loaded, so the recount form is blocked."
          meta={
            <>
              <Link className="inline-link" href="/inventory/cycle-counts">
                Cycle counts
              </Link>
              <Link className="inline-link" href="/inventory">
                Inventory
              </Link>
            </>
          }
        />
        <div className="banner banner-error" role="alert">
          {previousError ??
            "The previous count could not be found or cannot be recounted."}
        </div>
        <div className="decision-actions">
          <Link className="btn" href="/inventory/cycle-counts">
            Back to cycle counts
          </Link>
          <Link className="btn" href="/inventory/cycle-counts/new">
            Start a new count instead
          </Link>
          {previousId ? (
            <Link
              className="btn"
              href={`/inventory/cycle-counts/${encodeURIComponent(previousId)}`}
            >
              Open previous count
            </Link>
          ) : null}
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={previous ? `Recount of ${previous.code}` : "New cycle count"}
        subtitle={
          previous
            ? `Recount locked to ${previous.location_code ?? "the previous location"}: location, scope and blind setting follow ${previous.code}.`
            : "Choose one location and scope, then start counting. Expected stock is snapshotted at start and variances become proposed adjustments."
        }
        meta={
          <>
            <Link className="inline-link" href="/inventory/cycle-counts">
              Cycle counts
            </Link>
            <Link className="inline-link" href="/inventory">
              Inventory
            </Link>
          </>
        }
      />

      {locationsError ? (
        <div className="banner banner-error" role="alert">
          {locationsError}{" "}
          <Link
            className="inline-link"
            href={
              previousId
                ? `/inventory/cycle-counts/new?previous=${encodeURIComponent(previousId)}`
                : "/inventory/cycle-counts/new"
            }
          >
            Retry
          </Link>
        </div>
      ) : null}
      {materialsError ? (
        <div className="banner banner-warn" role="status">
          {materialsError}{" "}
          <Link
            className="inline-link"
            href={
              previousId
                ? `/inventory/cycle-counts/new?previous=${encodeURIComponent(previousId)}`
                : "/inventory/cycle-counts/new"
            }
          >
            Retry loading materials
          </Link>
        </div>
      ) : null}
      {previousError ? (
        <div className="banner banner-error" role="alert">
          {previousError}
        </div>
      ) : null}

      <Panel
        title={previous ? `Recount setup · ${previous.code}` : "Count setup"}
        aside={
          <span className="panel-aside">
            {previous
              ? "Location, scope and blind setting are locked to the previous count"
              : "Inventory roles only · active location and materials"}
          </span>
        }
      >
        <CycleCountCreateForm
          locations={locations}
          materials={materials}
          previous={previous}
          materialsError={materialsError}
          canDisableBlind={canDisableBlind}
        />
      </Panel>
    </>
  );
}

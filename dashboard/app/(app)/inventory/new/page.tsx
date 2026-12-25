import Link from "next/link";

import { StockMovementForm } from "@/components/StockMovementForm";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { ApiError, apiGet } from "@/infrastructure/api";
import {
  COST_ROLES,
  INVENTORY_ROLES,
  OPENING_STOCK_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import { isMaterialId } from "@/lib/materials-list";
import {
  isMovementKind,
  parseStockQuantity,
  STOCK_REASON_MAX,
  type MovementKind,
} from "@/lib/stock-movement";
import type {
  Availability,
  AvailabilityList,
  MaterialMaster,
  MaterialMasterList,
  StockLocation,
  StockLocationList,
} from "@/domain/types";

export const metadata = { title: "Record stock movement" };

export const dynamic = "force-dynamic";

export default async function NewStockMovementPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    material_id?: string;
    location_id?: string;
    kind?: string;
    reason?: string;
    quantity?: string;
    part_serial?: string;
  }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const params = await searchParams;
  const canPostOpening = hasRole(session, OPENING_STOCK_ROLES);
  const q = (params.q ?? "").trim();
  const requestedMaterialId = (params.material_id ?? "").trim();
  // MDA-164/MDA-187: optional correction prefill (reason / quantity / serial).
  const rawReason = (params.reason ?? "").trim();
  const initialReason = rawReason ? rawReason.slice(0, STOCK_REASON_MAX) : "";
  const rawQuantity = (params.quantity ?? "").trim();
  const initialQuantity =
    rawQuantity && parseStockQuantity(rawQuantity).ok ? rawQuantity : "";
  const rawSerial = (params.part_serial ?? "").trim();
  const initialPartSerial = rawSerial ? rawSerial.slice(0, 120) : "";

  let locations: StockLocation[] = [];
  let locationsError: string | null = null;
  try {
    const locationResponse = await apiGet<StockLocationList>(
      "/v1/stock-locations",
      session.phone,
    );
    locations = locationResponse.items.filter((location) => location.active);
  } catch (err) {
    locationsError =
      err instanceof Error
        ? err.message
        : "Stock locations could not load.";
  }

  let selectedMaterial: MaterialMaster | null = null;
  let materialError: string | null = null;
  if (requestedMaterialId) {
    // MDA-145: read the selected/created material directly by ID. Scanning the
    // capped first page hid materials beyond row 200, which made a freshly
    // created material's "Record opening stock" next step a dead end.
    if (!isMaterialId(requestedMaterialId)) {
      materialError =
        "That material is not active or could not be found. Choose an active material below.";
    } else {
      try {
        const materialRow = await apiGet<MaterialMaster>(
          `/v1/materials/${encodeURIComponent(requestedMaterialId)}`,
          session.phone,
        );
        if (materialRow.active) {
          selectedMaterial = materialRow;
        } else {
          materialError =
            "That material is not active or could not be found. Choose an active material below.";
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          materialError =
            "That material is not active or could not be found. Choose an active material below.";
        } else {
          materialError =
            err instanceof Error
              ? err.message
              : "The selected material could not load.";
        }
      }
    }
  }

  let candidates: MaterialMaster[] = [];
  let searchError: string | null = null;
  if (!selectedMaterial) {
    try {
      if (q) {
        const response = await apiGet<MaterialMasterList>(
          `/v1/materials?q=${encodeURIComponent(q)}&limit=50`,
          session.phone,
        );
        candidates = response.items;
        if (candidates.length === 0) {
          // Scanner fallback: a formatted barcode resolves through the
          // canonical barcode lookup (active parts only).
          try {
            const scanned = await apiGet<{ id: string; code: string }>(
              `/v1/materials/by-barcode/${encodeURIComponent(q)}`,
              session.phone,
            );
            const byCode = await apiGet<MaterialMasterList>(
              `/v1/materials?q=${encodeURIComponent(scanned.code)}&limit=5`,
              session.phone,
            );
            candidates = byCode.items.filter(
              (material) => material.id === scanned.id,
            );
          } catch (err) {
            if (!(err instanceof ApiError && err.status === 404)) {
              searchError =
                err instanceof Error
                  ? err.message
                  : "Material search failed.";
            }
          }
        }
      } else {
        const response = await apiGet<MaterialMasterList>(
          "/v1/materials?limit=50",
          session.phone,
        );
        candidates = response.items;
      }
    } catch (err) {
      searchError =
        err instanceof Error ? err.message : "Material search failed.";
    }
  }

  let availabilityRows: Availability[] = [];
  let availabilityError: string | null = null;
  let asOf = new Date().toISOString();
  if (selectedMaterial) {
    try {
      const projection = await apiGet<AvailabilityList>(
        `/v1/inventory/availability?material_id=${selectedMaterial.id}&limit=200`,
        session.phone,
      );
      availabilityRows = projection.items;
    } catch (err) {
      availabilityError =
        err instanceof Error
          ? err.message
          : "Current stock could not load for the preview.";
    }
    asOf = new Date().toISOString();
  }

  const requestedLocationId = (params.location_id ?? "").trim();
  const activeLocationIds = new Set(locations.map((location) => location.id));
  const initialLocationId = activeLocationIds.has(requestedLocationId)
    ? requestedLocationId
    : selectedMaterial?.default_location_id &&
        activeLocationIds.has(selectedMaterial.default_location_id)
      ? selectedMaterial.default_location_id
      : "";
  const requestedKind = isMovementKind(params.kind)
    ? (params.kind as MovementKind)
    : null;
  const initialKind: MovementKind =
    requestedKind === "opening" && !canPostOpening
      ? "adjustment_increase"
      : requestedKind ?? (canPostOpening ? "opening" : "adjustment_increase");

  const locationWarning =
    requestedLocationId &&
    !locationsError &&
    !activeLocationIds.has(requestedLocationId)
      ? "The requested stock location is inactive or unavailable. Choose an active location below."
      : null;

  function withPrefill(target: URLSearchParams): URLSearchParams {
    if (requestedKind) target.set("kind", requestedKind);
    if (initialReason) target.set("reason", initialReason);
    if (initialQuantity) target.set("quantity", initialQuantity);
    if (initialPartSerial) target.set("part_serial", initialPartSerial);
    return target;
  }
  const prefillQuery = withPrefill(new URLSearchParams()).toString();
  const isCorrectionPrefill =
    Boolean(initialReason) && requestedKind === "adjustment_decrease";

  return (
    <>
      <PageHeader
        title="Record stock movement"
        subtitle="Opening stock posts immediately once per material and location. Adjustments are proposed for a second inventory approver."
        meta={
          <>
            <Link className="inline-link" href="/inventory/materials">
              Materials
            </Link>
            <Link className="inline-link" href="/inventory">
              Inventory
            </Link>
          </>
        }
      />

      {locationsError ? (
        <div className="banner banner-error" role="alert">
          {locationsError}
        </div>
      ) : null}
      {materialError ? (
        <div className="banner banner-warn" role="alert">
          {materialError}
        </div>
      ) : null}
      {searchError ? (
        <div className="banner banner-warn" role="status">
          {searchError}
        </div>
      ) : null}
      {availabilityError ? (
        <div className="banner banner-warn" role="status">
          {availabilityError} Submit the form to be re-checked against current
          stock.
        </div>
      ) : null}
      {locationWarning ? (
        <div className="banner banner-warn" role="status">
          {locationWarning}
        </div>
      ) : null}
      {isCorrectionPrefill ? (
        <div className="callout" role="note">
          <strong>Correction prefill</strong>
          <p>
            This adjustment decrease proposes a correction to a posted entry.
            It does not edit or delete the original movement; a different
            inventory approver must approve it before stock changes.
          </p>
        </div>
      ) : null}

      {!selectedMaterial ? (
        <Panel
          title="Choose material"
          aside={<span className="panel-aside">Active materials only</span>}
        >
          <form className="search" method="get" action="/inventory/new">
            {requestedKind ? (
              <input type="hidden" name="kind" value={requestedKind} />
            ) : null}
            {initialReason ? (
              <input type="hidden" name="reason" value={initialReason} />
            ) : null}
            {initialQuantity ? (
              <input type="hidden" name="quantity" value={initialQuantity} />
            ) : null}
            {initialPartSerial ? (
              <input
                type="hidden"
                name="part_serial"
                value={initialPartSerial}
              />
            ) : null}
            <input
              name="q"
              defaultValue={q}
              placeholder="Scan barcode or search code, name or part number"
              aria-label="Scan barcode or search active materials"
            />
            <button className="btn btn-primary" type="submit">
              Search
            </button>
            {q ? (
              <Link className="btn" href="/inventory/new">
                Clear
              </Link>
            ) : null}
          </form>
          <p className="field-hint">
            Scan a barcode or search by code, name, barcode or part number.
            Inactive materials are excluded.
          </p>
          {candidates.length === 0 ? (
            <EmptyState
              title={q ? "No active materials match" : "No active materials"}
              body={
                q
                  ? "Check the barcode or try a different code, name or part number."
                  : "Add a material to the master before recording a stock movement."
              }
            />
          ) : (
            <div className="queue">
              <div className="queue-head" aria-hidden="true">
                <span>Material</span>
                <span>Unit</span>
                <span>Default location</span>
                <span>Barcode</span>
                <span />
              </div>
              {candidates.map((material) => {
                const hrefParams = new URLSearchParams({
                  material_id: material.id,
                });
                if (material.default_location_id) {
                  hrefParams.set("location_id", material.default_location_id);
                }
                withPrefill(hrefParams);
                const href = `/inventory/new?${hrefParams.toString()}`;
                return (
                  <Link
                    key={material.id}
                    href={href}
                    className="queue-row"
                  >
                    <span className="queue-centre">
                      <span className="queue-title">{material.name}</span>
                      <span className="queue-sub">
                        {material.code}
                        {material.part_number
                          ? ` · ${material.part_number}`
                          : ""}
                        {material.category ? ` · ${material.category}` : ""}
                      </span>
                    </span>
                    <span className="queue-person">{material.unit}</span>
                    <span className="queue-person">
                      {material.default_stock_location ?? "Not set"}
                    </span>
                    <span className="queue-person mono">
                      {material.barcode ?? "—"}
                    </span>
                    <span className="queue-status">
                      <span className="btn">Select</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </Panel>
      ) : (
        <>
          <Panel
            title="Selected material"
            aside={
              <Link
                className="inline-link"
                href={
                  prefillQuery
                    ? `/inventory/new?${prefillQuery}`
                    : "/inventory/new"
                }
              >
                Change material
              </Link>
            }
          >
            <dl className="kv two-col">
              <div>
                <dt>Material</dt>
                <dd>{selectedMaterial.name}</dd>
              </div>
              <div>
                <dt>Code</dt>
                <dd className="mono">{selectedMaterial.code}</dd>
              </div>
              <div>
                <dt>Unit</dt>
                <dd>{selectedMaterial.unit}</dd>
              </div>
              <div>
                <dt>Part number</dt>
                <dd>{selectedMaterial.part_number ?? "—"}</dd>
              </div>
              <div>
                <dt>Barcode</dt>
                <dd className="mono">{selectedMaterial.barcode ?? "—"}</dd>
              </div>
              <div>
                <dt>Default location</dt>
                <dd>{selectedMaterial.default_stock_location ?? "Not set"}</dd>
              </div>
              <div>
                <dt>Serialised</dt>
                <dd>{selectedMaterial.serialised ? "Yes" : "No"}</dd>
              </div>
              <div>
                <dt>Category</dt>
                <dd>{selectedMaterial.category ?? "—"}</dd>
              </div>
            </dl>
          </Panel>

          {locations.length === 0 && !locationsError ? (
            <Panel title="Stock movement">
              <div className="empty">
                <strong>No active stock locations.</strong>
                <span>
                  Create an active stores, van or engineer location before
                  recording a stock movement.
                </span>
                <Link className="btn btn-primary" href="/inventory/locations">
                  Manage locations
                </Link>
              </div>
            </Panel>
          ) : (
            <StockMovementForm
              material={selectedMaterial}
              locations={locations}
              availabilityRows={availabilityRows}
              asOf={asOf}
              canPostOpening={canPostOpening}
              canViewCost={hasRole(session, COST_ROLES)}
              initialLocationId={initialLocationId}
              initialKind={initialKind}
              locationWarning={locationWarning}
              initialQuantity={initialQuantity}
              initialReason={initialReason}
              initialPartSerial={initialPartSerial}
            />
          )}
        </>
      )}
    </>
  );
}

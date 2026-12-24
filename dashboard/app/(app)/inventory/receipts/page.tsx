import Link from "next/link";

import { SupplierReceiptForm } from "@/components/SupplierReceiptForm";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { ApiError, apiGet } from "@/infrastructure/api";
import {
  COST_ROLES,
  INVENTORY_ROLES,
  RECEIPT_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import { formatDateTime } from "@/lib/format";
import { RECEIPT_PAGE_LIMIT } from "@/lib/supplier-receipts";
import type {
  Availability,
  AvailabilityList,
  MaterialMaster,
  MaterialMasterList,
  MaterialTransaction,
  MaterialTransactionList,
  StockLocation,
  StockLocationList,
} from "@/domain/types";

export const dynamic = "force-dynamic";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export default async function SupplierReceiptsPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    material_id?: string;
    location_id?: string;
    supplier?: string;
    grn?: string;
    invoice_reference?: string;
    invoice_date?: string;
    grn_line_no?: string;
    saved?: string;
    saved_id?: string;
    error?: string;
    cursor?: string;
    filter_supplier?: string;
    filter_material_id?: string;
    filter_from?: string;
    filter_to?: string;
  }>;
}) {
  const session = await requireRole(INVENTORY_ROLES);
  const canRecord = hasRole(session, RECEIPT_ROLES);
  const canViewCost = hasRole(session, COST_ROLES);
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const requestedMaterialId = (params.material_id ?? "").trim();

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

  let catalog: MaterialMaster[] = [];
  let catalogNextCursor: string | null = null;
  let catalogError: string | null = null;
  try {
    const response = await apiGet<MaterialMasterList>(
      "/v1/materials?limit=200",
      session.phone,
    );
    catalog = response.items;
    catalogNextCursor = response.next_cursor ?? null;
  } catch (err) {
    catalogError =
      err instanceof Error ? err.message : "Materials could not load.";
  }

  let selectedMaterial: MaterialMaster | null = null;
  let materialError: string | null = null;
  let candidates: MaterialMaster[] = [];
  let searchError: string | null = null;
  let searchNextCursor: string | null = null;

  if (canRecord) {
    if (requestedMaterialId) {
      selectedMaterial =
        catalog.find((material) => material.id === requestedMaterialId) ?? null;
      let lookupError: string | null = null;
      // MDA-150/MDA-181: a material beyond the first 200 is resolved by
      // paging the active catalogue with the keyset cursor (no silent 200
      // cap when a picker/search result is selected).
      if (!selectedMaterial && catalogNextCursor) {
        let cursor: string | null = catalogNextCursor;
        let pages = 0;
        while (!selectedMaterial && cursor && pages < 100) {
          try {
            const pageResponse: MaterialMasterList =
              await apiGet<MaterialMasterList>(
                `/v1/materials?limit=200&cursor=${encodeURIComponent(cursor)}`,
                session.phone,
              );
            selectedMaterial =
              pageResponse.items.find(
                (material) => material.id === requestedMaterialId,
              ) ?? null;
            cursor = pageResponse.next_cursor ?? null;
            pages += 1;
          } catch (err) {
            lookupError =
              err instanceof Error
                ? err.message
                : "Materials could not load.";
            break;
          }
        }
      }
      if (!selectedMaterial) {
        materialError = lookupError
          ? `That material could not be loaded: ${lookupError}`
          : "That material is not active or could not be found. Choose an active material below.";
      }
    } else if (q) {
      try {
        const response = await apiGet<MaterialMasterList>(
          `/v1/materials?q=${encodeURIComponent(q)}&limit=50`,
          session.phone,
        );
        candidates = response.items;
        searchNextCursor = response.next_cursor ?? null;
        if (candidates.length === 0) {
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
            searchNextCursor = null;
            if (candidates.length === 1) {
              selectedMaterial = candidates[0];
              candidates = [];
            }
          } catch (err) {
            if (!(err instanceof ApiError && err.status === 404)) {
              searchError =
                err instanceof Error ? err.message : "Barcode lookup failed.";
            }
          }
        }
      } catch (err) {
        searchError =
          err instanceof Error ? err.message : "Material search failed.";
      }
    }
  }

  let availabilityRows: Availability[] = [];
  if (selectedMaterial) {
    try {
      const projection = await apiGet<AvailabilityList>(
        `/v1/inventory/availability?material_id=${selectedMaterial.id}&limit=200&include_inactive=true`,
        session.phone,
      );
      availabilityRows = projection.items;
    } catch {
      availabilityRows = [];
    }
  }

  const activeLocationIds = new Set(locations.map((location) => location.id));
  const requestedLocationId = (params.location_id ?? "").trim();
  const initialLocationId = activeLocationIds.has(requestedLocationId)
    ? requestedLocationId
    : selectedMaterial?.default_location_id &&
        activeLocationIds.has(selectedMaterial.default_location_id)
      ? selectedMaterial.default_location_id
      : "";

  const draftParams = new URLSearchParams();
  if (params.supplier) draftParams.set("supplier", params.supplier);
  if (params.grn) draftParams.set("grn", params.grn);
  if (params.invoice_reference) {
    draftParams.set("invoice_reference", params.invoice_reference);
  }
  if (params.invoice_date) draftParams.set("invoice_date", params.invoice_date);
  if (params.grn_line_no) draftParams.set("grn_line_no", params.grn_line_no);
  if (requestedLocationId) draftParams.set("location_id", requestedLocationId);

  function materialHref(materialId: string): string {
    const query = new URLSearchParams(draftParams);
    query.set("material_id", materialId);
    return `/inventory/receipts?${query.toString()}`;
  }

  function chooseAnotherHref(): string {
    const query = new URLSearchParams(draftParams);
    const paramsString = query.toString();
    return paramsString
      ? `/inventory/receipts?${paramsString}`
      : "/inventory/receipts";
  }

  // Receipts list (paginated, supplier/material/date filters).
  const filterSupplier = (params.filter_supplier ?? "").trim();
  const filterMaterialId =
    params.filter_material_id && UUID_PATTERN.test(params.filter_material_id)
      ? params.filter_material_id
      : "";
  const filterFrom =
    params.filter_from && DATE_PATTERN.test(params.filter_from)
      ? params.filter_from
      : "";
  const filterTo =
    params.filter_to && DATE_PATTERN.test(params.filter_to)
      ? params.filter_to
      : "";
  const listQuery = new URLSearchParams({ limit: RECEIPT_PAGE_LIMIT });
  if (filterSupplier) listQuery.set("supplier", filterSupplier);
  if (filterMaterialId) listQuery.set("material_id", filterMaterialId);
  if (filterFrom) listQuery.set("date_from", `${filterFrom}T00:00:00Z`);
  if (filterTo) listQuery.set("date_to", `${filterTo}T23:59:59Z`);
  if (params.cursor) listQuery.set("cursor", params.cursor);
  const filterParams = new URLSearchParams();
  if (filterSupplier) filterParams.set("filter_supplier", filterSupplier);
  if (filterMaterialId) filterParams.set("filter_material_id", filterMaterialId);
  if (filterFrom) filterParams.set("filter_from", filterFrom);
  if (filterTo) filterParams.set("filter_to", filterTo);

  let receipts: MaterialTransaction[] = [];
  let receiptsNext: string | null = null;
  let receiptsError: string | null = null;
  try {
    const response = await apiGet<MaterialTransactionList>(
      `/v1/inventory/receipts?${listQuery.toString()}`,
      session.phone,
    );
    receipts = response.items;
    receiptsNext = response.next_cursor;
  } catch (err) {
    receiptsError =
      err instanceof Error
        ? err.message
        : "Supplier receipts could not load.";
  }

  let savedBanner: string | null = null;
  if (params.saved === "1" && params.saved_id && UUID_PATTERN.test(params.saved_id)) {
    try {
      const savedRow = await apiGet<MaterialTransaction>(
        `/v1/inventory/transactions/${params.saved_id}`,
        session.phone,
      );
      let balanceText = "";
      if (savedRow.material_id && savedRow.location_id) {
        try {
          const projection = await apiGet<AvailabilityList>(
            `/v1/inventory/availability?material_id=${savedRow.material_id}&location_id=${savedRow.location_id}&limit=5`,
            session.phone,
          );
          const row = projection.items.find(
            (item) => item.location_id === savedRow.location_id,
          );
          if (row) {
            balanceText = ` New on hand: ${row.on_hand} ${row.unit}.`;
          }
        } catch {
          balanceText = "";
        }
      }
      savedBanner = `Receipt recorded — ${savedRow.supplier_name ?? "supplier"} ${
        savedRow.grn_reference ?? savedRow.invoice_reference ?? ""
      }: ${savedRow.material_code ?? "material"} ${savedRow.quantity} ${
        savedRow.unit
      } at ${savedRow.stock_location ?? "location"}.${balanceText}`;
    } catch {
      savedBanner = "Supplier receipt recorded.";
    }
  }

  const candidateList = q ? candidates : catalog.slice(0, 50);
  const pickerTruncated =
    !q && (catalog.length > 50 || Boolean(catalogNextCursor));
  const catalogTruncated = Boolean(catalogNextCursor);
  const searchTruncated = Boolean(q && searchNextCursor);

  return (
    <>
      <PageHeader
        title="Supplier receipts"
        subtitle="Record stock received from a supplier against a GRN or invoice. Receipts post directly as received movements and never need a customer release."
        meta={
          <>
            <Link className="inline-link" href="/inventory">
              Inventory
            </Link>
            <Link className="inline-link" href="/inventory/locations">
              Locations
            </Link>
            <Link className="inline-link" href="/inventory/materials">
              Materials
            </Link>
          </>
        }
      />

      {savedBanner ? (
        <div className="banner banner-ok" role="status">
          {savedBanner}
          {params.saved_id ? (
            <>
              {" "}
              <Link
                className="inline-link"
                href={`/inventory/${params.saved_id}`}
              >
                View receipt
              </Link>
            </>
          ) : null}
        </div>
      ) : null}
      {params.error ? (
        <div className="banner banner-error" role="alert">
          {params.error}
        </div>
      ) : null}
      {locationsError ? (
        <div className="banner banner-error" role="alert">
          {locationsError}
        </div>
      ) : null}
      {catalogError ? (
        <div className="banner banner-warn" role="status">
          {catalogError}
        </div>
      ) : null}

      {canRecord ? (
        selectedMaterial ? (
          <Panel
            title="New supplier receipt"
            aside={
              <span className="panel-aside">
                Direct-post · received movement
              </span>
            }
          >
            {materialError ? (
              <div className="banner banner-warn" role="alert">
                {materialError}
              </div>
            ) : null}
            <SupplierReceiptForm
              key={selectedMaterial.id}
              material={selectedMaterial}
              locations={locations}
              availability={availabilityRows}
              canViewCost={canViewCost}
              previewAsOf={formatDateTime(new Date().toISOString())}
              defaults={{
                supplier: params.supplier ?? "",
                grn: params.grn ?? "",
                invoice: params.invoice_reference ?? "",
                invoiceDate: params.invoice_date ?? "",
                grnLineNo: params.grn_line_no ?? "",
                locationId: initialLocationId,
              }}
            />
          </Panel>
        ) : (
          <Panel
            title="New supplier receipt"
            aside={<span className="panel-aside">Active materials only</span>}
          >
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
            <form
              className="search"
              method="get"
              action="/inventory/receipts"
            >
              {[...draftParams.entries()].map(([name, value]) => (
                <input key={name} type="hidden" name={name} value={value} />
              ))}
              <input
                name="q"
                defaultValue={q}
                placeholder="Scan barcode or search code, name or part number"
                aria-label="Scan barcode or search active materials"
                autoFocus
              />
              <button className="btn btn-primary" type="submit">
                Scan / search
              </button>
              {q ? (
                <Link className="btn" href={chooseAnotherHref()}>
                  Clear
                </Link>
              ) : null}
            </form>
            <p className="field-hint">
              Supplier, GRN, invoice and location values are preserved while
              you choose the next material for rapid entry.
            </p>
            {!q && candidateList.length > 0 ? (
              <p className="field-hint">
                Showing {candidateList.length} active material
                {candidateList.length === 1 ? "" : "s"}
                {pickerTruncated
                  ? ` (more exist; ${catalog.length}${catalogNextCursor ? "+" : ""} loaded in this view)`
                  : ""}
                . Use the scan/search box above to find materials beyond this
                list.
              </p>
            ) : null}
            {searchTruncated ? (
              <p className="field-hint">
                Showing the first {candidates.length} matches. Refine the search
                to find other materials.
              </p>
            ) : null}
            {candidateList.length === 0 ? (
              <EmptyState
                title={q ? "No active material matches" : "No active materials"}
                body={
                  q
                    ? "Check the barcode or search code, name or part number."
                    : "Add an active material before recording a supplier receipt."
                }
              />
            ) : (
              <div className="ledger receipt-picker" role="table" aria-label="Active materials available for supplier receipts">
                <div className="ledger-head" role="row">
                  <span role="columnheader">Material</span>
                  <span role="columnheader">Unit</span>
                  <span role="columnheader">Default location</span>
                  <span role="columnheader">Select</span>
                </div>
                {candidateList.map((material) => (
                  <div className="ledger-row" role="row" key={material.id}>
                    <span data-label="Material" role="cell">
                      <span className="queue-title">{material.name}</span>
                      <span className="queue-sub">
                        {material.code}
                        {material.serialised ? " · serialised" : ""}
                      </span>
                    </span>
                    <span data-label="Unit" role="cell">{material.unit}</span>
                    <span data-label="Default location" role="cell">
                      {material.default_stock_location ?? "—"}
                    </span>
                    <span data-label="Select" role="cell">
                      <Link
                        className="btn"
                        href={materialHref(material.id)}
                      >
                        Receive this material
                      </Link>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        )
      ) : (
        <div className="callout callout-warn" role="status">
          <strong>Read-only receipts list</strong>
          <p>
            Only inventory users or system admins can record supplier receipts.
            You can still review recorded receipts below.
          </p>
        </div>
      )}

      <Panel
        title="Recorded supplier receipts"
        aside={
          <span className="panel-aside">
            {receipts.length} shown · newest first
          </span>
        }
      >
        <form
          className="ledger-filters"
          action="/inventory/receipts"
          method="get"
        >
          <div className="field">
            <label htmlFor="filter-supplier">Supplier</label>
            <input
              id="filter-supplier"
              name="filter_supplier"
              defaultValue={filterSupplier}
              maxLength={120}
            />
          </div>
          <div className="field">
            <label htmlFor="filter-material">Material</label>
            <select
              id="filter-material"
              name="filter_material_id"
              defaultValue={filterMaterialId}
            >
              <option value="">Any material</option>
              {catalog.map((material) => (
                <option key={material.id} value={material.id}>
                  {material.code} · {material.name}
                </option>
              ))}
            </select>
            {catalogTruncated ? (
              <span className="field-hint">
                The filter lists the first {catalog.length} active materials.
                Use the material search above for receipts beyond this list.
              </span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="filter-from">From</label>
            <input
              id="filter-from"
              name="filter_from"
              type="date"
              defaultValue={filterFrom}
            />
          </div>
          <div className="field">
            <label htmlFor="filter-to">To</label>
            <input
              id="filter-to"
              name="filter_to"
              type="date"
              defaultValue={filterTo}
            />
          </div>
          <div className="ledger-actions">
            <button className="btn btn-primary" type="submit">
              Filter receipts
            </button>
            {filterSupplier || filterMaterialId || filterFrom || filterTo ? (
              <Link className="btn" href="/inventory/receipts">
                Clear
              </Link>
            ) : null}
          </div>
        </form>

        {receiptsError ? (
          <div className="banner banner-error" role="alert">
            {receiptsError}
          </div>
        ) : null}

        {receipts.length === 0 ? (
          <EmptyState
            title={
              filterSupplier || filterMaterialId || filterFrom || filterTo
                ? "No receipts match these filters"
                : "No supplier receipts yet"
            }
            body={
              filterSupplier || filterMaterialId || filterFrom || filterTo
                ? "Widen the filters to see more supplier receipts."
                : "Recorded supplier GRNs appear here with their references and ledger links."
            }
          />
        ) : (
          <div className="ledger receipts-ledger" role="table" aria-label="Recorded supplier receipts">
            <div className="ledger-head" role="row">
              <span role="columnheader">When</span>
              <span role="columnheader">Supplier</span>
              <span role="columnheader">Reference</span>
              <span role="columnheader">Material</span>
              <span role="columnheader">Qty</span>
              <span role="columnheader">Location</span>
              <span role="columnheader">Open</span>
            </div>
            {receipts.map((receipt) => (
              <div className="ledger-row" role="row" key={receipt.id}>
                <span data-label="When" role="cell">
                  {formatDateTime(receipt.created_at)}
                </span>
                <span data-label="Supplier" role="cell">
                  {receipt.supplier_name ?? "—"}
                </span>
                <span data-label="Reference" role="cell">
                  {receipt.grn_reference
                    ? `GRN ${receipt.grn_reference}`
                    : `Invoice ${receipt.invoice_reference ?? "—"}`}
                  {receipt.grn_reference && receipt.invoice_reference ? (
                    <span className="queue-sub">
                      Invoice {receipt.invoice_reference}
                    </span>
                  ) : null}
                  {receipt.grn_line_no ? (
                    <span className="queue-sub">Line {receipt.grn_line_no}</span>
                  ) : null}
                </span>
                <span data-label="Material" role="cell">
                  <span className="queue-title">
                    {receipt.material_name ?? receipt.material_code ?? "Material"}
                  </span>
                  <span className="queue-sub">{receipt.material_code ?? "—"}</span>
                </span>
                <span data-label="Qty" className="mono" role="cell">
                  {receipt.quantity} {receipt.unit}
                </span>
                <span data-label="Location" role="cell">
                  {receipt.stock_location ?? "Unassigned"}
                </span>
                <span data-label="Open" role="cell">
                  <Link
                    className="inline-link"
                    href={`/inventory/${receipt.id}`}
                  >
                    View
                  </Link>
                </span>
              </div>
            ))}
          </div>
        )}
        {receiptsNext ? (
          <div className="ledger-pager">
            <span className="muted">
              {receipts.length} receipt{receipts.length === 1 ? "" : "s"} shown
            </span>
            <Link
              className="btn"
              href={`/inventory/receipts?${new URLSearchParams({
                ...Object.fromEntries(filterParams.entries()),
                cursor: receiptsNext,
              }).toString()}`}
            >
              Next page
            </Link>
          </div>
        ) : null}
      </Panel>
    </>
  );
}

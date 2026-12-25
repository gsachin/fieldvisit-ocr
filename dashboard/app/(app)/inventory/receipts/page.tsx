import Link from "next/link";

import { ReceiptSessionCount } from "@/components/ReceiptSessionCount";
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
import { formatDateTime, utcTimestampTitle } from "@/lib/format";
import {
  RECEIPT_CONFIRMATION_UNVERIFIED_MESSAGE,
  isVerifiedReceiptConfirmation,
  receiptSavedBanner,
} from "@/lib/receipt-query-state";
import {
  buildReceiptListViewQuery,
  buildReceiptsHref,
  mapReceiptDateFieldErrors,
  parseReceiptTrail,
  receiptFilterParams,
  receiptsPageSummary,
  validateReceiptDates,
} from "@/lib/receipts-filters";
import type { ReceiptSessionEntry } from "@/lib/receipt-session";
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

export const metadata = { title: "Supplier receipts" };

export const dynamic = "force-dynamic";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
    cursor?: string;
    trail?: string;
    filter_supplier?: string;
    filter_material_id?: string;
    filter_q?: string;
    filter_location_id?: string;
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
      } catch (err) {
        searchError =
          err instanceof Error ? err.message : "Material search failed.";
      }

      // MDA-155: resolve a scanned/text barcode independently of text search
      // matches; auto-select only when it resolves to exactly one active part.
      let barcodeMaterial: MaterialMaster | null = null;
      try {
        const scanned = await apiGet<{ id: string; code: string }>(
          `/v1/materials/by-barcode/${encodeURIComponent(q)}`,
          session.phone,
        );
        if (scanned?.id) {
          const local = candidates.find(
            (material) => material.id === scanned.id,
          );
          if (local) {
            barcodeMaterial = local;
          } else {
            const byCode = await apiGet<MaterialMasterList>(
              `/v1/materials?q=${encodeURIComponent(scanned.code)}&limit=5`,
              session.phone,
            );
            const matches = byCode.items.filter(
              (material) => material.id === scanned.id,
            );
            if (matches.length === 1) barcodeMaterial = matches[0];
          }
        }
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 404)) {
          searchError =
            err instanceof Error ? err.message : "Barcode lookup failed.";
        }
      }
      if (barcodeMaterial) {
        selectedMaterial = barcodeMaterial;
        candidates = [];
        searchNextCursor = null;
      } else if (candidates.length === 1) {
        // IU-053/067: a unique active search result goes straight to the form.
        selectedMaterial = candidates[0];
        candidates = [];
        searchNextCursor = null;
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

  // Receipts list filters (MDA-160/161/162/186).
  const filterSupplier = (params.filter_supplier ?? "").trim();
  const filterMaterialId =
    params.filter_material_id && UUID_PATTERN.test(params.filter_material_id)
      ? params.filter_material_id
      : "";
  const filterQ = (params.filter_q ?? "").trim().slice(0, 120);
  const filterLocationId =
    params.filter_location_id && UUID_PATTERN.test(params.filter_location_id)
      ? params.filter_location_id
      : "";
  const dateCheck = validateReceiptDates(params.filter_from, params.filter_to);
  const filterFrom = dateCheck.from;
  const filterTo = dateCheck.to;
  const clientDateErrors = {
    from: dateCheck.fromError,
    to: dateCheck.toError,
    range: dateCheck.rangeError,
  };
  const hasClientDateError = Boolean(
    dateCheck.fromError || dateCheck.toError || dateCheck.rangeError,
  );
  const trail = parseReceiptTrail({
    trail: params.trail,
    cursor: params.cursor,
  });
  const currentCursor = trail.length ? trail[trail.length - 1] : "";
  const page = trail.length + 1;
  const filterValues = {
    supplier: filterSupplier,
    materialId: filterMaterialId,
    reference: filterQ,
    locationId: filterLocationId,
    from: filterFrom,
    to: filterTo,
  };
  const filterParams = receiptFilterParams(filterValues);
  const hasRecordedFilter = Boolean(
    filterSupplier ||
      filterMaterialId ||
      filterQ ||
      filterLocationId ||
      filterFrom ||
      filterTo,
  );
  // MDA-161: half-open UTC day range (date_from inclusive, next-day start
  // exclusive) so 23:59:59.5 on the To day is included exactly once.
  const listQuery = new URLSearchParams(
    buildReceiptListViewQuery({
      supplier: filterSupplier,
      materialId: filterMaterialId,
      locationId: filterLocationId,
      reference: filterQ,
      from: filterFrom,
      to: filterTo,
      cursor: currentCursor,
    }),
  );

  const draftParams = new URLSearchParams();
  if (params.supplier) draftParams.set("supplier", params.supplier);
  if (params.grn) draftParams.set("grn", params.grn);
  if (params.invoice_reference) {
    draftParams.set("invoice_reference", params.invoice_reference);
  }
  if (params.invoice_date) draftParams.set("invoice_date", params.invoice_date);
  if (params.grn_line_no) draftParams.set("grn_line_no", params.grn_line_no);
  if (requestedLocationId) draftParams.set("location_id", requestedLocationId);
  // MDA-162/MDA-186: carry recorded-list filters into the new-receipt flow.
  for (const [key, value] of filterParams.entries()) {
    draftParams.set(key, value);
  }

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

  let receipts: MaterialTransaction[] = [];
  let receiptsNext: string | null = null;
  let receiptsTotal: number | null = null;
  let receiptsError: string | null = null;
  let serverDateErrors: { from: string | null; to: string | null } = {
    from: null,
    to: null,
  };
  if (!hasClientDateError) {
    try {
      const response = await apiGet<MaterialTransactionList>(
        `/v1/inventory/receipts?${listQuery.toString()}`,
        session.phone,
      );
      receipts = response.items;
      receiptsNext = response.next_cursor;
      receiptsTotal =
        typeof response.total_count === "number"
          ? response.total_count
          : null;
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        const mapped = mapReceiptDateFieldErrors(err.fields);
        if (mapped.from || mapped.to) {
          serverDateErrors = mapped;
        } else {
          receiptsError = err.message;
        }
      } else {
        receiptsError =
          err instanceof Error
            ? err.message
            : "Supplier receipts could not load.";
      }
    }
  }
  const dateErrors = {
    from: serverDateErrors.from ?? clientDateErrors.from,
    to: serverDateErrors.to ?? clientDateErrors.to,
    range:
      serverDateErrors.from || serverDateErrors.to
        ? null
        : clientDateErrors.range,
  };
  const hasDateError = Boolean(
    dateErrors.from || dateErrors.to || dateErrors.range,
  );
  const dateDescribedBy =
    [
      "receipts-date-hint",
      dateErrors.from ? "filter-from-error" : null,
      dateErrors.to ? "filter-to-error" : null,
      dateErrors.range ? "filter-date-range-error" : null,
    ]
      .filter(Boolean)
      .join(" ") || undefined;
  // MDA-162: Previous/First pager via a cursor trail (legacy `?cursor=`
  // becomes a single-entry trail) plus truthful "showing A–B of N" text.
  const firstHref =
    trail.length > 0 ? buildReceiptsHref(filterValues) : null;
  const previousHref =
    trail.length > 0
      ? buildReceiptsHref(filterValues, trail.slice(0, -1))
      : null;
  const nextHref = receiptsNext
    ? buildReceiptsHref(filterValues, [...trail, receiptsNext])
    : null;
  const pageSummary = receiptsPageSummary(page, receipts.length, receiptsTotal);

  // MDA-177: `?saved=1&saved_id=` is untrusted URL state. Only render the
  // receipt confirmation for a fetched, approved `received` row submitted by
  // this actor; mismatches are ignored and fetch failures show a neutral
  // notice instead of success copy.
  let savedBanner: string | null = null;
  let savedRowId: string | null = null;
  let savedUnverified = false;
  let savedSessionEntry: ReceiptSessionEntry | null = null;
  if (params.saved === "1" && params.saved_id && UUID_PATTERN.test(params.saved_id)) {
    try {
      const savedRow = await apiGet<MaterialTransaction>(
        `/v1/inventory/transactions/${params.saved_id}`,
        session.phone,
      );
      if (isVerifiedReceiptConfirmation(savedRow, session.userId)) {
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
        savedBanner = receiptSavedBanner(savedRow, balanceText);
        savedRowId = savedRow.id;
        // MDA-185/MDA-154: count only server-verified receipts recorded by
        // this actor in the browser session (never from URL params alone).
        savedSessionEntry = {
          id: savedRow.id,
          supplier: savedRow.supplier_name ?? "",
          reference:
            savedRow.grn_reference ?? savedRow.invoice_reference ?? "",
          lineNo: savedRow.grn_line_no ?? "",
          day: savedRow.created_at.slice(0, 10),
        };
      }
    } catch {
      savedUnverified = true;
    }
  }

  const candidateList = q ? candidates : catalog.slice(0, 50);
  const pickerTruncated =
    !q && (catalog.length > 50 || Boolean(catalogNextCursor));
  const catalogTruncated = Boolean(catalogNextCursor);
  const searchTruncated = Boolean(q && searchNextCursor);
  const pageSubtitle = canRecord
    ? "Record stock received from a supplier against a GRN or invoice. Posts to stock immediately — no approval or sales order needed."
    : canViewCost
      ? "Review recorded supplier receipts and cost/valuation fields. Only an inventory user or system admin can post a new receipt."
      : "Review recorded supplier receipts. Only an inventory user or system admin can post a new receipt.";

  return (
    <>
      <PageHeader
        title="Supplier receipts"
        subtitle={pageSubtitle}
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
          {savedRowId ? (
            <>
              {" "}
              <Link
                className="inline-link"
                href={`/inventory/${savedRowId}`}
              >
                View receipt
              </Link>
            </>
          ) : null}
        </div>
      ) : null}
      <ReceiptSessionCount saved={savedSessionEntry} />
      {savedUnverified ? (
        <div className="banner banner-warn" role="status">
          {RECEIPT_CONFIRMATION_UNVERIFIED_MESSAGE}
        </div>
      ) : null}
      {locationsError ? (
        <div className="banner banner-error" role="alert">
          {locationsError}{" "}
          <Link className="inline-link" href={chooseAnotherHref()}>
            Retry loading locations
          </Link>
        </div>
      ) : null}
      {catalogError ? (
        <div className="banner banner-warn" role="status">
          {catalogError}{" "}
          <Link className="inline-link" href="/inventory/receipts">
            Retry loading materials
          </Link>
        </div>
      ) : null}
      {canRecord && locations.length === 0 && !locationsError ? (
        <div className="banner banner-warn" role="status">
          No active stock locations are available. Add or activate a stock
          location before recording a supplier receipt.{" "}
          <Link className="inline-link" href="/inventory/locations">
            Manage stock locations
          </Link>
        </div>
      ) : null}

      {canRecord ? (
        <ol className="receipt-steps" aria-label="Receipt steps">
          <li>1. Find material</li>
          <li>2. Supplier + GRN/invoice</li>
          <li>3. Check impact &amp; save</li>
        </ol>
      ) : null}

      {canRecord ? (
        selectedMaterial ? (
          <Panel
            title="Record a receipt"
            aside={
              <span className="panel-aside">
                Step 2 · Posts immediately · no approval needed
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
              loadError={locationsError}
              defaults={{
                supplier: params.supplier ?? "",
                grn: params.grn ?? "",
                invoice: params.invoice_reference ?? "",
                invoiceDate: params.invoice_date ?? "",
                grnLineNo: params.grn_line_no ?? "",
                locationId: initialLocationId,
              }}
              filters={Object.fromEntries(filterParams.entries())}
            />
          </Panel>
        ) : (
          <Panel
            title="Record a receipt"
            aside={
              <span className="panel-aside">
                Step 1 · Find the material
              </span>
            }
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
                role="status"
                title={q ? "No active material matches" : "No active materials"}
                body={
                  q
                    ? "Check the barcode or search code, name or part number, or create an active material."
                    : "Add an active material before recording a supplier receipt."
                }
                action={
                  <div className="decision-actions">
                    {q ? (
                      <Link className="btn" href={chooseAnotherHref()}>
                        Clear search
                      </Link>
                    ) : null}
                    <Link
                      className="btn btn-primary"
                      href="/inventory/materials/new"
                    >
                      Add material
                    </Link>
                  </div>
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
                        className="btn receipt-row-link"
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
            Your role can review recorded supplier receipts
            {canViewCost ? " and cost/valuation fields" : ""}, but cannot
            record new receipts. Ask an inventory user or system admin to post
            the receipt.
            {canViewCost
              ? " Only a system admin can both post a receipt and enter a received cost price; other roles record receipts with the material standard cost snapshot."
              : ""}
          </p>
        </div>
      )}

      <Panel
        title="Recorded receipts"
        aside={
          <span className="panel-aside">
            {receipts.length} on this page · newest first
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
            <label htmlFor="filter-reference">
              Search records (supplier, GRN, invoice or material code)
            </label>
            <input
              id="filter-reference"
              name="filter_q"
              defaultValue={filterQ}
              maxLength={120}
              placeholder="Search supplier, GRN line, invoice or material code"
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
            <label htmlFor="filter-location">Location</label>
            <select
              id="filter-location"
              name="filter_location_id"
              defaultValue={filterLocationId}
            >
              <option value="">Any location</option>
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.code} · {location.name}
                </option>
              ))}
              {filterLocationId &&
              !locations.some((location) => location.id === filterLocationId) ? (
                <option value={filterLocationId}>Selected location</option>
              ) : null}
            </select>
          </div>
          <div className="field">
            <label htmlFor="filter-from">From (UTC)</label>
            <input
              id="filter-from"
              name="filter_from"
              type="date"
              defaultValue={dateCheck.rawFrom}
              aria-invalid={dateErrors.from || dateErrors.range ? true : undefined}
              aria-describedby={dateDescribedBy}
            />
            {dateErrors.from ? (
              <p id="filter-from-error" className="field-error" role="alert">
                {dateErrors.from}
              </p>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="filter-to">To (UTC)</label>
            <input
              id="filter-to"
              name="filter_to"
              type="date"
              defaultValue={dateCheck.rawTo}
              aria-invalid={dateErrors.to || dateErrors.range ? true : undefined}
              aria-describedby={dateDescribedBy}
            />
            {dateErrors.to ? (
              <p id="filter-to-error" className="field-error" role="alert">
                {dateErrors.to}
              </p>
            ) : null}
            {dateErrors.range ? (
              <p
                id="filter-date-range-error"
                className="field-error"
                role="alert"
              >
                {dateErrors.range}{" "}
                <Link
                  className="inline-link"
                  href={buildReceiptsHref({
                    ...filterValues,
                    from: "",
                    to: "",
                  })}
                >
                  Clear dates
                </Link>
              </p>
            ) : null}
          </div>
          <div className="ledger-actions">
            <button className="btn btn-primary" type="submit">
              Filter receipts
            </button>
            {hasRecordedFilter ? (
              <Link className="btn" href="/inventory/receipts">
                Clear
              </Link>
            ) : null}
          </div>
        </form>
        <p className="field-hint" id="receipts-date-hint">
          Date filters use UTC calendar days; both From and To dates are
          included. Receipt times display in IST — hover or focus a time to
          reveal the exact UTC instant.
        </p>

        {receiptsError ? (
          <div className="banner banner-error" role="alert">
            {receiptsError}
          </div>
        ) : null}

        {receipts.length === 0 ? (
          receiptsError || hasDateError || hasClientDateError ? null : (
            <EmptyState
              title={
                hasRecordedFilter
                  ? "No receipts match these filters"
                  : "No supplier receipts yet"
              }
              body={
                hasRecordedFilter
                  ? "Widen the filters to see more supplier receipts."
                  : "Recorded supplier GRNs appear here with their references and ledger links."
              }
            />
          )
        ) : (
          <div className="ledger receipts-ledger" role="table" aria-label="Recorded supplier receipts">
            <div className="ledger-head" role="row">
              <span role="columnheader">When (IST)</span>
              <span role="columnheader">Supplier</span>
              <span role="columnheader">Reference</span>
              <span role="columnheader">Material</span>
              <span role="columnheader">Qty</span>
              <span role="columnheader">Location</span>
              <span role="columnheader">Open</span>
            </div>
            {receipts.map((receipt) => (
              <div className="ledger-row" role="row" key={receipt.id}>
                <span data-label="When (IST)" role="cell">
                  <time
                    dateTime={receipt.created_at}
                    title={utcTimestampTitle(receipt.created_at)}
                  >
                    {formatDateTime(receipt.created_at)}
                  </time>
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
        {!receiptsError && !hasDateError && (receipts.length > 0 || trail.length > 0) ? (
          <div className="ledger-pager">
            <span className="muted">{pageSummary}</span>
            <div className="decision-actions">
              {firstHref ? (
                <Link className="btn" href={firstHref}>
                  First page
                </Link>
              ) : null}
              {previousHref ? (
                <Link className="btn" href={previousHref}>
                  Previous page
                </Link>
              ) : null}
              {nextHref ? (
                <Link className="btn" href={nextHref}>
                  Next page
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </Panel>
    </>
  );
}

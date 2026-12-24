/**
 * MDA-143: materials list paging and by-ID lookup helpers.
 * MDA-146: category and active-status page filters, scanner/search copy and
 *           URL-state preservation for the materials list.
 *
 * The materials list loads `/v1/materials` (limit 200, `include_inactive=true`)
 * with the backend's keyset cursor on name + unique code. The backend `q`
 * search covers code, name, part number and barcode (including canonical
 * scanner barcodes). URL parameters are user-editable, so only cursors shaped
 * like the backend pair cursor (`base64url(json [name, code])`) and
 * well-formed material UUIDs are forwarded; everything else is dropped so
 * hand-edited URLs cannot trigger a 422 from the API.
 */

import {
  parseMaterialStockFilter,
  type MaterialStockFilter,
} from "./inventory-stock";

export const MATERIALS_PAGE_LIMIT = 200;

const SEARCH_MAX_LENGTH = 200;
export const MATERIAL_CATEGORY_MAX_LENGTH = 80;
const CURSOR_MAX_LENGTH = 500;
const CURSOR_PATTERN = /^[A-Za-z0-9_=-]+$/;
const MATERIAL_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type MaterialActiveFilter = "" | "active" | "inactive";

export const MATERIAL_ACTIVE_FILTER_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
] as const;

export function parseMaterialActiveFilter(
  value: string | undefined,
): MaterialActiveFilter {
  return (
    MATERIAL_ACTIVE_FILTER_OPTIONS as readonly { value: string }[]
  ).some((option) => option.value === (value ?? ""))
    ? ((value ?? "") as MaterialActiveFilter)
    : "";
}

export interface MaterialsListSearchParams {
  q?: string;
  stock?: string;
  category?: string;
  status?: string;
  cursor?: string;
}

export interface MaterialsListFilters {
  q: string;
  stock: MaterialStockFilter;
  category: string;
  status: MaterialActiveFilter;
  cursor: string;
}

export function isMaterialId(
  value: string | null | undefined,
): value is string {
  return typeof value === "string" && MATERIAL_ID_PATTERN.test(value);
}

/**
 * A material page cursor is opaque base64url JSON of `[name, code]`
 * (backend `_encode_pair_cursor`). Only a value matching that shape is
 * accepted so an edited URL cannot make the API raise a 422.
 */
export function isMaterialCursor(
  value: string | null | undefined,
): value is string {
  if (
    !value ||
    value.length > CURSOR_MAX_LENGTH ||
    !CURSOR_PATTERN.test(value)
  ) {
    return false;
  }
  try {
    const raw = Buffer.from(value, "base64url").toString("utf8");
    const parsed: unknown = JSON.parse(raw);
    return (
      Array.isArray(parsed) &&
      parsed.length === 2 &&
      parsed.every((part) => typeof part === "string")
    );
  } catch {
    return false;
  }
}

export function parseMaterialsListParams(
  input: MaterialsListSearchParams = {},
): MaterialsListFilters {
  const q = (input.q ?? "").trim().slice(0, SEARCH_MAX_LENGTH);
  const stock = parseMaterialStockFilter(input.stock);
  const category = (input.category ?? "")
    .trim()
    .slice(0, MATERIAL_CATEGORY_MAX_LENGTH);
  const status = parseMaterialActiveFilter(input.status);
  const rawCursor =
    typeof input.cursor === "string" ? input.cursor.trim() : "";
  const cursor = isMaterialCursor(rawCursor) ? rawCursor : "";
  return { q, stock, category, status, cursor };
}

export function hasMaterialListFilters(
  filters: Pick<MaterialsListFilters, "stock" | "category" | "status">,
): boolean {
  return Boolean(filters.stock || filters.category || filters.status);
}

/** Case-insensitive category match plus active/inactive status filter. */
export function materialMatchesListFilters(
  material: { category: string | null; active: boolean },
  filters: { category?: string; status?: MaterialActiveFilter },
): boolean {
  const category = (filters.category ?? "").trim().toLowerCase();
  if (category) {
    const value = (material.category ?? "").trim().toLowerCase();
    if (value !== category) return false;
  }
  if (filters.status === "active" && !material.active) return false;
  if (filters.status === "inactive" && material.active) return false;
  return true;
}

/**
 * Distinct categories from the loaded page for the category selector. The
 * currently selected category is retained even when no loaded row has it so a
 * bookmarked or shared URL still shows an active filter.
 */
export function materialCategoryOptions(
  materials: ReadonlyArray<{ category: string | null }>,
  selected = "",
): string[] {
  const byKey = new Map<string, string>();
  for (const material of materials) {
    const value = (material.category ?? "").trim();
    if (!value) continue;
    const key = value.toLowerCase();
    if (!byKey.has(key)) byKey.set(key, value);
  }
  const selectedTrimmed = selected.trim();
  if (selectedTrimmed) {
    const key = selectedTrimmed.toLowerCase();
    if (!byKey.has(key)) byKey.set(key, selectedTrimmed);
  }
  return Array.from(byKey.values()).sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" }),
  );
}

/**
 * Query string (without `?`) for `GET /v1/materials`. Category and
 * active-status filters are applied to the loaded page like the stock filter.
 */
export function buildMaterialsListQuery(filters: MaterialsListFilters): string {
  const params = new URLSearchParams();
  params.set("limit", String(MATERIALS_PAGE_LIMIT));
  params.set("include_inactive", "true");
  if (filters.q) params.set("q", filters.q);
  if (isMaterialCursor(filters.cursor)) params.set("cursor", filters.cursor);
  return params.toString();
}

/** Keeps search, stock, category and status filters when paging or clearing one. */
export function buildMaterialsHref(input: {
  q?: string;
  stock?: string;
  category?: string;
  status?: string;
  cursor?: string | null;
}): string {
  const params = new URLSearchParams();
  const q = (input.q ?? "").trim().slice(0, SEARCH_MAX_LENGTH);
  const stock = parseMaterialStockFilter(input.stock);
  const category = (input.category ?? "")
    .trim()
    .slice(0, MATERIAL_CATEGORY_MAX_LENGTH);
  const status = parseMaterialActiveFilter(input.status);
  if (q) params.set("q", q);
  if (stock) params.set("stock", stock);
  if (category) params.set("category", category);
  if (status) params.set("status", status);
  if (input.cursor && isMaterialCursor(input.cursor)) {
    params.set("cursor", input.cursor);
  }
  const query = params.toString();
  return query ? `/inventory/materials?${query}` : "/inventory/materials";
}

// G07 / MDA-008: search and active/inactive filters for the stock locations
// master table, plus URL-state helpers that preserve the availability view.

import type { StockLocation } from "../domain/types";
import { isUuid } from "./location-form";

export type LocationStatusFilter = "all" | "active" | "inactive";

export const LOCATION_STATUS_FILTERS: {
  value: LocationStatusFilter;
  label: string;
}[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
];

export const LOCATION_SEARCH_MAX_LENGTH = 100;

export interface LocationListFilters {
  q: string;
  status: LocationStatusFilter;
}

export const EMPTY_LOCATION_LIST_FILTERS: LocationListFilters = {
  q: "",
  status: "all",
};

export function parseLocationStatus(
  value: string | undefined,
): LocationStatusFilter {
  return value === "active" || value === "inactive" ? value : "all";
}

export function parseLocationListFilters(input: {
  q?: string;
  status?: string;
}): LocationListFilters {
  const rawQ = typeof input.q === "string" ? input.q : "";
  const q = rawQ.trim().slice(0, LOCATION_SEARCH_MAX_LENGTH);
  const status =
    typeof input.status === "string"
      ? parseLocationStatus(input.status)
      : "all";
  return { q, status };
}

/** Case-insensitive search across code, name, kind and linked display names. */
export function filterLocations(
  locations: StockLocation[],
  filters: LocationListFilters,
): StockLocation[] {
  const needle = filters.q.trim().toLowerCase();
  const terms = needle.split(/\s+/).filter(Boolean);
  return locations.filter((location) => {
    if (filters.status === "active" && !location.active) return false;
    if (filters.status === "inactive" && location.active) return false;
    if (terms.length === 0) return true;
    const haystack = [
      location.code,
      location.name,
      location.kind,
      location.user_name ?? "",
      location.warehouse_location_code ?? "",
      location.warehouse_location_name ?? "",
    ]
      .join(" ")
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

export function buildLocationsListHref(
  filters: LocationListFilters,
  overrides: Partial<LocationListFilters> = {},
  extras: { view?: string } = {},
): string {
  const merged = { ...filters, ...overrides };
  const params = new URLSearchParams();
  if (merged.q) params.set("q", merged.q);
  if (merged.status !== "all") params.set("status", merged.status);
  if (extras.view) params.set("view", extras.view);
  const query = params.toString();
  return query ? `/inventory/locations?${query}` : "/inventory/locations";
}

export function hasLocationListFilters(filters: LocationListFilters): boolean {
  return Boolean(filters.q) || filters.status !== "all";
}

// G07 / MDA-008: deactivation blocked errors (LOCATION_HAS_STOCK /
// LOCATION_HAS_TRANSIT) are explained with resolution links mapped from the
// backend allowed_actions instead of a bare post-attempt banner message.

export const LOCATION_BLOCKED_CODES = [
  "LOCATION_HAS_STOCK",
  "LOCATION_HAS_TRANSIT",
] as const;
export type LocationBlockedCode = (typeof LOCATION_BLOCKED_CODES)[number];

export const LOCATION_BLOCKED_ACTIONS = [
  "view_location_stock",
  "transfer_stock",
  "view_transfers",
] as const;
export type LocationBlockedAction = (typeof LOCATION_BLOCKED_ACTIONS)[number];

export interface BlockedLocationState {
  code: LocationBlockedCode;
  locationId: string | null;
  actions: LocationBlockedAction[];
}

export function parseBlockedLocation(input: {
  blocked?: string;
  blocked_location?: string;
  action?: string | string[];
}): BlockedLocationState | null {
  const code = LOCATION_BLOCKED_CODES.find(
    (candidate) => candidate === input.blocked,
  );
  if (!code) return null;
  const locationId =
    typeof input.blocked_location === "string" &&
    isUuid(input.blocked_location)
      ? input.blocked_location
      : null;
  const rawActions = Array.isArray(input.action)
    ? input.action
    : input.action
      ? [input.action]
      : [];
  const actions = LOCATION_BLOCKED_ACTIONS.filter((action) =>
    rawActions.includes(action),
  );
  return { code, locationId, actions };
}

export function blockedLocationTitle(code: LocationBlockedCode): string {
  return code === "LOCATION_HAS_TRANSIT"
    ? "Deactivation blocked: in-transit transfer"
    : "Deactivation blocked: stock on hand";
}

export function blockedLocationMessage(
  code: LocationBlockedCode,
  location?: { code: string; name: string } | null,
): string {
  const label = location
    ? `${location.code} · ${location.name}`
    : "This location";
  if (code === "LOCATION_HAS_TRANSIT") {
    return `${label} has stock in transit on a dispatched transfer. Receive or cancel the transfer before deactivating the location.`;
  }
  return `${label} still holds stock or pending movements. Transfer or adjust the stock before deactivating the location.`;
}

export function blockedLocationActionLabel(
  action: LocationBlockedAction,
): string {
  switch (action) {
    case "view_location_stock":
      return "View stock at this location";
    case "transfer_stock":
      return "Start a stock transfer";
    case "view_transfers":
      return "View in-transit transfers";
  }
}

export function blockedLocationActionHref(
  action: LocationBlockedAction,
  locationId: string | null,
): string | null {
  switch (action) {
    case "view_location_stock":
      return locationId
        ? `/inventory?stock_location=${encodeURIComponent(locationId)}#stock-on-hand`
        : null;
    case "transfer_stock":
      return "/inventory/transfers/new";
    case "view_transfers":
      return "/inventory/transfers?status=dispatched";
  }
}

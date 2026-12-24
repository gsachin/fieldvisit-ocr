// IU-116 / AUD-15 / DB-07: centre change-request tracking helpers shared by
// the centre detail page and its tests. The backend already scopes counts and
// cursor pagination by centre_id; these helpers keep the URL/API mapping and
// status summary truthful instead of showing only a truncated "N shown".

import { queueStatusLabel } from "@/lib/queue";

export const CENTRE_REQUEST_LIMIT = 20;

export const CENTRE_REQUEST_STATUSES = [
  "pending",
  "approved",
  "returned",
  "rejected",
] as const;

export type CentreRequestStatus = (typeof CENTRE_REQUEST_STATUSES)[number];

export interface CentreRequestCount {
  status: CentreRequestStatus;
  label: string;
  count: number;
}

export interface CentreRequestSummary {
  total: number;
  entries: CentreRequestCount[];
}

export function parseCentreRequestStatus(
  value: string | undefined | null,
): CentreRequestStatus | null {
  return (CENTRE_REQUEST_STATUSES as readonly string[]).includes(value ?? "")
    ? (value as CentreRequestStatus)
    : null;
}

export function parseCentreRequestCursor(
  value: string | undefined | null,
): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed ? trimmed : null;
}

export function centreRequestsApiPath(
  centreId: string,
  options: {
    status?: CentreRequestStatus | null;
    cursor?: string | null;
    limit?: number;
  } = {},
): string {
  const params = new URLSearchParams();
  params.set("centre_id", centreId);
  params.set("limit", String(options.limit ?? CENTRE_REQUEST_LIMIT));
  if (options.status) params.set("status", options.status);
  if (options.cursor) params.set("cursor", options.cursor);
  return `/v1/change-requests?${params.toString()}`;
}

export function centreRequestsHref(
  centreId: string,
  options: {
    status?: CentreRequestStatus | null;
    cursor?: string | null;
  } = {},
): string {
  const params = new URLSearchParams();
  if (options.status) params.set("request_status", options.status);
  if (options.cursor) params.set("requests_cursor", options.cursor);
  const query = params.toString();
  const base = `/centres/${encodeURIComponent(centreId)}`;
  return query ? `${base}?${query}` : base;
}

export function centreRequestSummary(
  counts: Record<string, number> | null | undefined,
): CentreRequestSummary | null {
  if (!counts || Object.keys(counts).length === 0) return null;
  const hasKnownStatus = CENTRE_REQUEST_STATUSES.some(
    (status) => status in counts,
  );
  if (!hasKnownStatus) return null;
  const entries = CENTRE_REQUEST_STATUSES.map((status) => ({
    status,
    label: queueStatusLabel(status),
    count: Math.max(0, Number(counts[status] ?? 0) || 0),
  }));
  return {
    total: entries.reduce((sum, entry) => sum + entry.count, 0),
    entries,
  };
}

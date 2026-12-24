// G09 / MDA-073..077, MDA-100: pure helpers for the centre approvals queue
// (status tabs, cursor paging, validated returnTo context and outcome links).

import type { ChangeRequest } from "../domain/types";

export const QUEUE_STATUSES = [
  "pending",
  "approved",
  "returned",
  "rejected",
] as const;

export type QueueStatus = (typeof QUEUE_STATUSES)[number];

export const QUEUE_PAGE_LIMIT = 50;

export type QueueKindFilter = "" | "create" | "update";

export type QueueOrder = "oldest" | "newest";

export const QUEUE_KIND_OPTIONS: { value: QueueKindFilter; label: string }[] = [
  { value: "", label: "All types" },
  { value: "create", label: "New centre" },
  { value: "update", label: "Update" },
];

export const QUEUE_ORDER_OPTIONS: { value: QueueOrder; label: string }[] = [
  { value: "oldest", label: "Oldest first" },
  { value: "newest", label: "Newest first" },
];

export const QUEUE_AGED_HOURS = 48;

export const QUEUE_FIELD_LABELS: Record<string, string> = {
  centre_name: "Centre name",
  centre_code: "Centre code",
  owner_name: "Owner",
  contact_name: "Contact person",
  phones: "Phones",
  services: "Services",
  working_hours: "Working hours",
  gstin: "GSTIN",
  pan: "PAN",
  pan_masked: "PAN (masked)",
  pan_present: "PAN present",
  line1: "Address line 1",
  line2: "Address line 2",
  locality: "Locality",
  district: "District",
  state: "State",
  pin: "PIN",
  post_office: "Post office",
  post_office_name: "Post office name",
  latitude: "Latitude",
  longitude: "Longitude",
};

export function defaultQueueOrder(status: QueueStatus): QueueOrder {
  return status === "pending" ? "oldest" : "newest";
}

export function parseQueueKind(raw: string | null | undefined): QueueKindFilter {
  return raw === "create" || raw === "update" ? raw : "";
}

export function parseQueueOrder(raw: string | null | undefined): QueueOrder | "" {
  return raw === "oldest" || raw === "newest" ? raw : "";
}

export interface QueueFilters {
  status: QueueStatus;
  cursor: string | null;
  kind: QueueKindFilter;
  q: string;
  requester_phone: string;
  centre_id: string;
  order: QueueOrder;
}

export function parseQueueFilters(input: {
  status?: string;
  cursor?: string;
  kind?: string;
  q?: string;
  requester_phone?: string;
  centre_id?: string;
  order?: string;
}): {
  filters: QueueFilters;
  query: string;
  error: string | null;
} {
  const status = parseQueueStatus(input.status);
  const cursor = (input.cursor ?? "").trim() || null;
  const rawKind = (input.kind ?? "").trim();
  const kind = parseQueueKind(rawKind);
  const q = (input.q ?? "").trim();
  const requesterPhone = (input.requester_phone ?? "").trim();
  const rawCentre = (input.centre_id ?? "").trim();
  const centreId =
    rawCentre && UUID_PATTERN.test(rawCentre) ? rawCentre : "";
  const rawOrder = (input.order ?? "").trim();
  const parsedOrder = parseQueueOrder(rawOrder);
  const order = parsedOrder || defaultQueueOrder(status);
  let error: string | null = null;
  if (rawKind && !kind) error = "Choose a valid request type filter.";
  else if (q.length > 100) error = "Search must be 100 characters or fewer.";
  else if (rawCentre && !centreId) {
    error = "Centre filter must be a valid centre ID (UUID).";
  } else if (rawOrder && !parsedOrder) {
    error = "Choose oldest or newest order.";
  } else if (requesterPhone.length > 24) {
    error = "Requester phone is too long.";
  }
  const params = new URLSearchParams();
  params.set("status", status);
  params.set("order", order);
  if (kind) params.set("kind", kind);
  if (q && q.length <= 100) params.set("q", q);
  if (requesterPhone && requesterPhone.length <= 24) {
    params.set("requester_phone", requesterPhone);
  }
  if (centreId) params.set("centre_id", centreId);
  if (cursor) params.set("cursor", cursor);
  params.set("limit", String(QUEUE_PAGE_LIMIT));
  return {
    filters: {
      status,
      cursor,
      kind,
      q: q.length <= 100 ? q : "",
      requester_phone: requesterPhone.length <= 24 ? requesterPhone : "",
      centre_id: centreId,
      order,
    },
    query: params.toString(),
    error,
  };
}

export function queueFilterHref(
  filters: QueueFilters,
  overrides: Partial<QueueFilters>,
): string {
  const next = { ...filters, ...overrides };
  return queueReturnTo({
    status: next.status,
    cursor: next.cursor ?? undefined,
    kind: next.kind || undefined,
    q: next.q || undefined,
    requesterPhone: next.requester_phone || undefined,
    centreId: next.centre_id || undefined,
    order: next.order,
  });
}

export function queueActiveFilterChips(filters: QueueFilters): {
  key: string;
  label: string;
  href: string;
}[] {
  const chips: { key: string; label: string; href: string }[] = [];
  if (filters.kind) {
    const option = QUEUE_KIND_OPTIONS.find((item) => item.value === filters.kind);
    chips.push({
      key: "kind",
      label: `Type: ${option?.label ?? filters.kind}`,
      href: queueFilterHref(filters, { kind: "", cursor: null }),
    });
  }
  if (filters.q) {
    chips.push({
      key: "q",
      label: `Search: ${filters.q}`,
      href: queueFilterHref(filters, { q: "", cursor: null }),
    });
  }
  if (filters.requester_phone) {
    chips.push({
      key: "requester_phone",
      label: `Requester: ${filters.requester_phone}`,
      href: queueFilterHref(filters, { requester_phone: "", cursor: null }),
    });
  }
  if (filters.centre_id) {
    chips.push({
      key: "centre_id",
      label: `Centre: ${filters.centre_id.slice(0, 8)}`,
      href: queueFilterHref(filters, { centre_id: "", cursor: null }),
    });
  }
  if (filters.order !== defaultQueueOrder(filters.status)) {
    const label = filters.order === "oldest" ? "Oldest first" : "Newest first";
    chips.push({
      key: "order",
      label: `Order: ${label}`,
      href: queueFilterHref(filters, {
        order: defaultQueueOrder(filters.status),
        cursor: null,
      }),
    });
  }
  return chips;
}

export function changeRequestFieldChips(
  request: Pick<ChangeRequest, "kind" | "proposed_values">,
): string[] {
  if (request.kind !== "update") return [];
  const labels = new Set<string>();
  for (const key of Object.keys(request.proposed_values.changes ?? {})) {
    labels.add(QUEUE_FIELD_LABELS[key] ?? key);
  }
  for (const key of Object.keys(request.proposed_values.address ?? {})) {
    labels.add(QUEUE_FIELD_LABELS[key] ?? key);
  }
  return Array.from(labels);
}

export function queueAgeHours(request: {
  age_hours?: number | null;
  created_at: string;
}, nowMs: number = Date.now()): number {
  if (typeof request.age_hours === "number" && Number.isFinite(request.age_hours)) {
    return Math.max(0, request.age_hours);
  }
  const created = Date.parse(request.created_at);
  if (Number.isNaN(created)) return 0;
  return Math.max(0, (nowMs - created) / 3600000);
}

export function queueAgeCue(request: {
  status: string;
  age_hours?: number | null;
  created_at: string;
}, nowMs: number = Date.now()): string | null {
  if (request.status !== "pending") return null;
  const hours = queueAgeHours(request, nowMs);
  if (hours < QUEUE_AGED_HOURS) return null;
  return `>${QUEUE_AGED_HOURS}h old`;
}

export function returnedLoopLabel(request: {
  status: string;
  superseded_by_request_id?: string | null;
  supersedes_request_id?: string | null;
}): string | null {
  if (request.status === "returned") {
    return request.superseded_by_request_id
      ? "New proposal received"
      : "Awaiting corrected resubmission";
  }
  if (request.supersedes_request_id) return "Resubmission of returned request";
  return null;
}

export const QUEUE_DECISIONS = [
  "approve",
  "return",
  "reject",
  "link_duplicate",
  "reject_duplicate",
] as const;

export type QueueDecision = (typeof QUEUE_DECISIONS)[number];

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isQueueDecision(value: string | null | undefined): value is QueueDecision {
  return (QUEUE_DECISIONS as readonly string[]).includes(value ?? "");
}

export function parseQueueStatus(raw: string | null | undefined): QueueStatus {
  return (QUEUE_STATUSES as readonly string[]).includes(raw ?? "")
    ? (raw as QueueStatus)
    : "pending";
}

export function queueStatusLabel(status: QueueStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

/** MDA-311: readable header-meta label for each queue status. */
export function queueMetaLabel(status: QueueStatus): string {
  switch (status) {
    case "pending":
      return "pending approvals";
    case "approved":
      return "approved requests";
    case "returned":
      return "returned for correction";
    case "rejected":
      return "rejected requests";
  }
}

/** Canonical list URL for a status/cursor pair (used for tabs and paging). */
export function queueReturnTo(input: {
  status?: QueueStatus;
  cursor?: string | null;
  kind?: string;
  q?: string;
  requesterPhone?: string;
  centreId?: string;
  order?: QueueOrder;
}): string {
  const params = new URLSearchParams();
  params.set("status", input.status ?? "pending");
  if (input.kind) params.set("kind", input.kind);
  if (input.q) params.set("q", input.q);
  if (input.requesterPhone) params.set("requester_phone", input.requesterPhone);
  if (input.centreId) params.set("centre_id", input.centreId);
  if (input.order) params.set("order", input.order);
  if (input.cursor) params.set("cursor", input.cursor);
  const query = params.toString();
  return `/queue?${query}`;
}

/**
 * Validate a returnTo value received from the detail/action. Only same-app
 * `/queue` list URLs with status and cursor are accepted; anything else falls
 * back to the given status.
 */
export function validateQueueReturnTo(
  raw: string | null | undefined,
  fallbackStatus: QueueStatus = "pending",
): string {
  const fallback = queueReturnTo({ status: fallbackStatus });
  if (!raw || !raw.startsWith("/queue") || raw.startsWith("//")) return fallback;
  try {
    const url = new URL(raw, "http://local");
    if (url.pathname !== "/queue") return fallback;
    const status = parseQueueStatus(url.searchParams.get("status"));
    const rawKind = url.searchParams.get("kind") ?? "";
    const rawCentre = url.searchParams.get("centre_id") ?? "";
    const rawOrder = url.searchParams.get("order") ?? "";
    const parsedOrder = parseQueueOrder(rawOrder);
    return queueReturnTo({
      status,
      cursor: url.searchParams.get("cursor") || null,
      kind: parseQueueKind(rawKind) || undefined,
      q: (url.searchParams.get("q") ?? "").trim().slice(0, 100) || undefined,
      requesterPhone:
        (url.searchParams.get("requester_phone") ?? "").trim().slice(0, 24) ||
        undefined,
      centreId:
        rawCentre && UUID_PATTERN.test(rawCentre) ? rawCentre : undefined,
      order: parsedOrder || undefined,
    });
  } catch {
    return fallback;
  }
}

export function queueRequestHref(
  requestId: string,
  returnTo?: string | null,
): string {
  const base = `/queue/${encodeURIComponent(requestId)}`;
  if (!returnTo) return base;
  return `${base}?returnTo=${encodeURIComponent(returnTo)}`;
}

export function queueDecisionRedirect(input: {
  returnTo?: string | null;
  decision: string;
  requestId: string;
}): string {
  const base = validateQueueReturnTo(input.returnTo);
  const url = new URL(base, "http://local");
  if (isQueueDecision(input.decision)) {
    url.searchParams.set("decided", input.decision);
  }
  if (UUID_PATTERN.test(input.requestId)) {
    url.searchParams.set("request", input.requestId);
  }
  return `${url.pathname}?${url.searchParams.toString()}#queue-result`;
}

export function decisionOutcomeLabel(decision: string): string {
  switch (decision) {
    case "approve":
      return "approved";
    case "return":
      return "returned for correction";
    case "reject":
      return "rejected";
    case "link_duplicate":
      return "linked to the existing centre";
    case "reject_duplicate":
      return "rejected as a duplicate";
    default:
      return "decided";
  }
}

export function parseQueueRequestId(raw: string | null | undefined): string | null {
  return raw && UUID_PATTERN.test(raw) ? raw : null;
}

export function isUuid(raw: string | null | undefined): boolean {
  return Boolean(raw && UUID_PATTERN.test(raw));
}

export interface DecisionActionState {
  error: string | null;
  fieldErrors: Record<string, string>;
  code: string | null;
  requestId?: string | null;
  allowedActions?: string[];
}

export const INITIAL_DECISION_STATE: DecisionActionState = {
  error: null,
  fieldErrors: {},
  code: null,
  requestId: null,
  allowedActions: [],
};


/** G09/MDA-087: mask requester phone for success/decision notices. */
export function maskRequesterPhone(
  phone: string | null | undefined,
): string | null {
  const raw = (phone ?? "").trim();
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 4) return "••••";
  const country =
    raw.startsWith("+") && digits.length > 10 ? digits.slice(0, digits.length - 10) : "";
  const last4 = digits.slice(-4);
  const prefix = country ? `+${country} ` : raw.startsWith("+") ? "+" : "";
  const maskLength = Math.max(4, digits.length - country.length - 4);
  return `${prefix}${"*".repeat(maskLength)}${last4}`;
}

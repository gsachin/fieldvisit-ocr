// G09 / MDA-073..077, MDA-100: pure helpers for the centre approvals queue
// (status tabs, cursor paging, validated returnTo context and outcome links).

export const QUEUE_STATUSES = [
  "pending",
  "approved",
  "returned",
  "rejected",
] as const;

export type QueueStatus = (typeof QUEUE_STATUSES)[number];

export const QUEUE_PAGE_LIMIT = 50;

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

/** Canonical list URL for a status/cursor pair (used for tabs and paging). */
export function queueReturnTo(input: {
  status?: QueueStatus;
  cursor?: string | null;
}): string {
  const params = new URLSearchParams();
  params.set("status", input.status ?? "pending");
  if (input.cursor) params.set("cursor", input.cursor);
  return `/queue?${params.toString()}`;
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
    return queueReturnTo({
      status: parseQueueStatus(url.searchParams.get("status")),
      cursor: url.searchParams.get("cursor") || null,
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
}

export const INITIAL_DECISION_STATE: DecisionActionState = {
  error: null,
  fieldErrors: {},
  code: null,
};

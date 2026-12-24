// MW-11/MW-14: pure helpers for audit history/viewer UI (entity links,
// filter parsing/query building, actor labels, UTC tooltips). Backend
// generates masked summaries/payloads and enforces the role scope.

import type { AuditEvent } from "../domain/types";
import { roleLabel } from "../domain/access";
import { isIsoDate } from "./finance-export";
import { isLedgerCursor } from "./inventory-ledger";

export const AUDIT_HISTORY_LIMIT = 50;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const AUDIT_PAGE_LIMITS = [50, 100, 200] as const;
export type AuditPageLimit = (typeof AUDIT_PAGE_LIMITS)[number];

// Non-system-admin (master_data_admin) permitted entities for the global
// viewer/export; backend remains the source of truth.
export const AUDIT_MDA_ENTITIES = [
  "material",
  "inventory_transaction",
  "inventory_balance",
  "inventory_hold",
  "stock_location",
  "stock_transfer",
  "stock_count_session",
  "import_batch",
  "centre",
  "model",
  "service_type",
  "equipment",
  "audit_log",
] as const;

// Common entities offered in the system-admin entity picker (free-form
// compatible; backend allows system_admin full audit read).
export const AUDIT_ALL_ENTITIES = [
  ...AUDIT_MDA_ENTITIES,
  "ticket",
  "user",
  "submission",
  "quotation",
  "purchase_order",
  "parts_release",
  "commercial_release",
  "approval_rule",
  "approval_decision",
  "approval_delegation",
  "change_request",
  "report",
  "service_report",
  "verification_code",
  "attachment",
  "commercial_finance_export",
] as const;

export interface AuditLink {
  href: string;
  label: string;
}

/**
 * MDA-306: map audit entities to the page that actually holds that record.
 * Never default unmapped entities to a material page; entities without a
 * dashboard page return null and render as plain text.
 */
export function auditEventEntityLink(
  event: Pick<AuditEvent, "entity" | "entity_id">,
): AuditLink | null {
  const id = event.entity_id;
  switch (event.entity) {
    case "material":
      return { href: `/inventory/materials/${id}`, label: "View material" };
    case "inventory_transaction":
      return { href: `/inventory/${id}`, label: "View movement" };
    case "inventory_hold":
      return { href: "/inventory/holds", label: "View holds" };
    case "stock_location":
      return { href: "/inventory/locations", label: "View locations" };
    case "stock_transfer":
      return { href: `/inventory/transfers/${id}`, label: "View transfer" };
    case "stock_count_session":
      return { href: `/inventory/cycle-counts/${id}`, label: "View cycle count" };
    case "import_batch":
      return { href: "/admin/import", label: "View import" };
    case "ticket":
      return { href: `/tickets/${id}`, label: "View ticket" };
    case "centre":
      return { href: `/centres/${id}`, label: "View centre" };
    case "submission":
      return { href: `/submissions/${id}`, label: "View submission" };
    case "model":
      return { href: "/admin/models", label: "View models" };
    case "service_type":
      return { href: "/admin/service-types", label: "View service types" };
    case "equipment":
      return { href: `/equipment/${id}`, label: "View equipment" };
    case "quotation":
      return { href: `/commercial/quotations/${id}`, label: "View quotation" };
    case "change_request":
      return { href: `/queue/${id}`, label: "View change request" };
    case "attachment":
      return UUID_PATTERN.test(id)
        ? { href: `/api/attachments/${id}`, label: "View attachment" }
        : null;
    case "report":
      return { href: "/reports", label: "View reports" };
    case "commercial_finance_export":
      return { href: "/commercial/finance-export", label: "View finance export" };
    case "audit_log":
      return { href: "/audit", label: "View audit" };
    case "user":
      return { href: "/admin/users", label: "View users" };
    // No dedicated dashboard page (balance rows, releases, approval rules,
    // delegations/decisions, service reports, verification codes) or unknown
    // entities: omit the link rather than guessing a page.
    default:
      return null;
  }
}

export interface AuditTicketRef {
  id: string;
  code: string | null;
}

function payloadString(
  value: Record<string, unknown> | null,
  key: string,
): string | null {
  if (!value) return null;
  const raw = value[key];
  return typeof raw === "string" && raw.trim() ? raw.trim() : null;
}

/** Ticket reference embedded in a movement/material audit payload, if any. */
export function auditEventTicket(
  event: Pick<AuditEvent, "before" | "after">,
): AuditTicketRef | null {
  const id =
    payloadString(event.after, "ticket_id") ??
    payloadString(event.before, "ticket_id");
  if (!id || !UUID_PATTERN.test(id)) return null;
  return {
    id,
    code:
      payloadString(event.after, "ticket_code") ??
      payloadString(event.before, "ticket_code"),
  };
}

export function auditActorLabel(
  event: Pick<AuditEvent, "actor_name">,
): string {
  return event.actor_name?.trim() || "System";
}

export function auditActorRolesText(
  event: Pick<AuditEvent, "actor_roles">,
): string {
  return event.actor_roles.map((role) => roleLabel(role)).join(", ");
}

/** UTC tooltip shown alongside the local timestamp. */
export function auditTimestampTitle(createdAt: string): string {
  const parsed = Date.parse(createdAt);
  if (Number.isNaN(parsed)) return createdAt;
  return `UTC: ${new Date(parsed).toISOString()}`;
}

/** Pretty JSON for expandable before/after snapshots (already role-masked). */
export function auditPayloadText(value: Record<string, unknown> | null): string {
  if (!value || Object.keys(value).length === 0) return "—";
  return JSON.stringify(value, null, 2);
}

export function auditHistoryQuery(cursor?: string | null): string {
  const params = new URLSearchParams({ limit: String(AUDIT_HISTORY_LIMIT) });
  if (cursor) params.set("cursor", cursor);
  return params.toString();
}

export function auditEntityLabel(entity: string): string {
  return entity
    .split("_")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export interface AuditSearchParams {
  entity?: string;
  entity_id?: string;
  action?: string;
  actor?: string;
  reason?: string;
  date_from?: string;
  date_to?: string;
  limit?: string;
  cursor?: string;
}

export interface AuditFilters {
  entity: string;
  entity_id: string;
  action: string;
  actor: string;
  reason: string;
  date_from: string;
  date_to: string;
  limit: AuditPageLimit;
  cursor: string;
}

export interface AuditQuery {
  filters: AuditFilters;
  /** Query string for GET /v1/audit (date inputs expanded to UTC instants). */
  query: string;
  /** Query string for GET /api/audit/export (same filtered set, no cursor). */
  exportQuery: string;
  /** Query string for bookmarkable /audit page URLs. */
  pageQuery: string;
  active: boolean;
  error: string | null;
}

function normaliseLimit(value: string | undefined): AuditPageLimit {
  const parsed = Number(value);
  return (AUDIT_PAGE_LIMITS as readonly number[]).includes(parsed)
    ? (parsed as AuditPageLimit)
    : 50;
}

function filterParams(filters: AuditFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.entity) params.set("entity", filters.entity);
  if (filters.entity_id) params.set("entity_id", filters.entity_id);
  if (filters.action) params.set("action", filters.action);
  if (filters.actor) params.set("actor", filters.actor);
  if (filters.reason) params.set("reason", filters.reason);
  if (filters.date_from) params.set("date_from", filters.date_from);
  if (filters.date_to) params.set("date_to", filters.date_to);
  return params;
}

export function parseAuditFilters(
  input: AuditSearchParams = {},
  options: { allowedEntities?: readonly string[] } = {},
): AuditQuery {
  const entity = (input.entity ?? "").trim();
  const entityId = (input.entity_id ?? "").trim();
  const action = (input.action ?? "").trim();
  const actor = (input.actor ?? "").trim();
  const reason = (input.reason ?? "").trim();
  const dateFrom = (input.date_from ?? "").trim();
  const dateTo = (input.date_to ?? "").trim();
  const cursorRaw = (input.cursor ?? "").trim();
  let error: string | null = null;

  if (entity.length > 60) {
    error = "The entity filter is too long.";
  } else if (
    entity &&
    options.allowedEntities &&
    !options.allowedEntities.includes(entity)
  ) {
    error = "This audit entity is not available for your role.";
  } else if (entityId && !UUID_PATTERN.test(entityId)) {
    error = "Enter a valid entity ID (UUID), or clear the entity ID filter.";
  } else if (action.length > 80) {
    error = "The action filter must be 80 characters or fewer.";
  } else if (actor.length > 120) {
    error = "The actor filter must be 120 characters or fewer.";
  } else if (reason.length > 200) {
    error = "The reason filter must be 200 characters or fewer.";
  } else if (
    (dateFrom && !isIsoDate(dateFrom)) ||
    (dateTo && !isIsoDate(dateTo))
  ) {
    error = "Use YYYY-MM-DD dates for the from/to filters.";
  } else if (dateFrom && dateTo && dateFrom > dateTo) {
    error = "The start date must be on or before the end date.";
  } else if (cursorRaw && !isLedgerCursor(cursorRaw)) {
    error = "The page cursor is not valid. Start from the newest events.";
  }

  const filters: AuditFilters = {
    entity,
    entity_id: entityId,
    action,
    actor,
    reason,
    date_from: dateFrom,
    date_to: dateTo,
    limit: normaliseLimit(input.limit),
    cursor: cursorRaw && isLedgerCursor(cursorRaw) ? cursorRaw : "",
  };

  const api = filterParams(filters);
  if (filters.date_from) {
    api.set("date_from", `${filters.date_from}T00:00:00Z`);
  }
  if (filters.date_to) {
    api.set("date_to", `${filters.date_to}T23:59:59.999999Z`);
  }
  api.set("limit", String(filters.limit));
  if (filters.cursor) api.set("cursor", filters.cursor);

  const exportParams = filterParams(filters);
  if (filters.date_from) {
    exportParams.set("date_from", `${filters.date_from}T00:00:00Z`);
  }
  if (filters.date_to) {
    exportParams.set("date_to", `${filters.date_to}T23:59:59.999999Z`);
  }
  const pageParams = filterParams(filters);
  if (filters.limit !== 50) pageParams.set("limit", String(filters.limit));
  if (filters.cursor) pageParams.set("cursor", filters.cursor);

  return {
    filters,
    query: api.toString(),
    exportQuery: exportParams.toString(),
    pageQuery: pageParams.toString(),
    active: Boolean(
      filters.entity ||
        filters.entity_id ||
        filters.action ||
        filters.actor ||
        filters.reason ||
        filters.date_from ||
        filters.date_to,
    ),
    error,
  };
}

export function buildAuditPageHref(
  filters: AuditFilters,
  overrides: { cursor?: string | null } = {},
): string {
  const params = filterParams(filters);
  if (filters.limit !== 50) params.set("limit", String(filters.limit));
  const cursor =
    overrides.cursor === undefined ? filters.cursor : overrides.cursor;
  if (cursor) params.set("cursor", cursor);
  const query = params.toString();
  return query ? `/audit?${query}` : "/audit";
}

export function buildAuditExportHref(filters: AuditFilters): string {
  const params = filterParams(filters);
  if (filters.date_from) {
    params.set("date_from", `${filters.date_from}T00:00:00Z`);
  }
  if (filters.date_to) {
    params.set("date_to", `${filters.date_to}T23:59:59.999999Z`);
  }
  const query = params.toString();
  return query ? `/api/audit/export?${query}` : "/api/audit/export";
}

const AUDIT_EXPORT_ALLOWED = new Set([
  "entity",
  "entity_id",
  "action",
  "actor",
  "reason",
  "date_from",
  "date_to",
]);

/** BFF proxy allow-list: drops cursor/limit/unknown params before upstream. */
export function filterAuditExportParams(searchParams: URLSearchParams): string {
  const allowed = new URLSearchParams();
  for (const key of AUDIT_EXPORT_ALLOWED) {
    const value = searchParams.get(key);
    if (value) allowed.set(key, value);
  }
  return allowed.toString();
}

// MW-16 / DEC-08: pure helpers for the notification inbox + delivery monitor.
// Backend is the source of truth for per-user scope, link access, payload
// sanitization and role gates; helpers only parse/build URLs and safe copy.

import type {
  NotificationOutboxItem,
  NotificationOutboxSummary,
} from "../domain/types";
import { isLedgerCursor } from "./inventory-ledger";

export const NOTIFICATION_TABS = ["unread", "all", "archived"] as const;
export type NotificationTab = (typeof NOTIFICATION_TABS)[number];
export const NOTIFICATION_PAGE_LIMIT = 50;

export const OUTBOX_STATUS_OPTIONS = [
  { value: "", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "sent", label: "Sent" },
  { value: "failed", label: "Failed" },
] as const;

export const NOTIFICATION_NOTICE_LABELS: Record<string, string> = {
  read: "Notification marked read.",
  read_all: "All notifications marked read.",
  dismissed: "Notification dismissed.",
  restored: "Notification restored to your inbox.",
  retry: "Delivery retry queued.",
};

export interface OutboxFilters {
  status: "" | "pending" | "sent" | "failed";
  template: string;
  date_from: string;
  date_to: string;
  cursor: string;
}

export interface ParsedOutboxFilters {
  filters: OutboxFilters;
  query: string;
  pageQuery: string;
  error: string | null;
}

export function parseNotificationTab(value: string | undefined): NotificationTab {
  if (value === "all") return "all";
  if (value === "archived") return "archived";
  return "unread";
}

export function formatUnreadBadge(count: number | null | undefined): string {
  if (!count || count <= 0) return "";
  return String(Math.floor(count));
}

export function unreadBadgeLabel(count: number | null | undefined): string {
  const value = Math.max(0, Math.floor(count ?? 0));
  return `${value} unread notification${value === 1 ? "" : "s"}`;
}

export function inboxQuery(input: {
  status: NotificationTab;
  cursor?: string | null;
  limit?: number;
}): string {
  const params = new URLSearchParams();
  params.set("status", input.status);
  params.set("limit", String(input.limit ?? NOTIFICATION_PAGE_LIMIT));
  if (input.cursor && isLedgerCursor(input.cursor)) {
    params.set("cursor", input.cursor);
  }
  return params.toString();
}

export function parseOutboxFilters(input: {
  status?: string;
  template?: string;
  date_from?: string;
  date_to?: string;
  cursor?: string;
}): ParsedOutboxFilters {
  const rawStatus = (input.status ?? "").trim();
  const status: OutboxFilters["status"] =
    rawStatus === "pending" || rawStatus === "sent" || rawStatus === "failed"
      ? rawStatus
      : "";
  const template = (input.template ?? "").trim().slice(0, 80);
  const dateFrom = (input.date_from ?? "").trim();
  const dateTo = (input.date_to ?? "").trim();
  const cursorRaw = (input.cursor ?? "").trim();
  let error: string | null = null;
  if (rawStatus && !status) {
    error = "Choose pending, sent or failed for the delivery status filter.";
  } else if (cursorRaw && !isLedgerCursor(cursorRaw)) {
    error = "The delivery page cursor is not valid. Start from the newest rows.";
  }
  const filters: OutboxFilters = {
    status,
    template,
    date_from: dateFrom,
    date_to: dateTo,
    cursor: rawStatus && !status ? "" : cursorRaw && isLedgerCursor(cursorRaw) ? cursorRaw : "",
  };
  const query = buildOutboxQuery(filters);
  const pageParams = new URLSearchParams();
  if (filters.status) pageParams.set("outbox_status", filters.status);
  if (filters.template) pageParams.set("outbox_template", filters.template);
  if (filters.date_from) pageParams.set("outbox_from", filters.date_from);
  if (filters.date_to) pageParams.set("outbox_to", filters.date_to);
  if (filters.cursor) pageParams.set("outbox_cursor", filters.cursor);
  return { filters, query, pageQuery: pageParams.toString(), error };
}

export function buildOutboxQuery(filters: OutboxFilters): string {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.template) params.set("template", filters.template);
  if (filters.date_from) params.set("date_from", filters.date_from);
  if (filters.date_to) params.set("date_to", filters.date_to);
  if (filters.cursor && isLedgerCursor(filters.cursor)) {
    params.set("cursor", filters.cursor);
  }
  params.set("limit", String(NOTIFICATION_PAGE_LIMIT));
  return params.toString();
}

export function buildNotificationsHref(input: {
  status?: NotificationTab;
  cursor?: string | null;
  outboxStatus?: string;
  outboxTemplate?: string;
  outboxFrom?: string;
  outboxTo?: string;
  outboxCursor?: string | null;
  anchor?: string;
}): string {
  const params = new URLSearchParams();
  const status = input.status ?? "unread";
  if (status !== "unread") params.set("status", status);
  if (input.cursor && isLedgerCursor(input.cursor)) {
    params.set("cursor", input.cursor);
  }
  if (input.outboxStatus) params.set("outbox_status", input.outboxStatus);
  if (input.outboxTemplate) params.set("outbox_template", input.outboxTemplate);
  if (input.outboxFrom) params.set("outbox_from", input.outboxFrom);
  if (input.outboxTo) params.set("outbox_to", input.outboxTo);
  if (input.outboxCursor && isLedgerCursor(input.outboxCursor)) {
    params.set("outbox_cursor", input.outboxCursor);
  }
  const query = params.toString();
  const hash = input.anchor ? `#${input.anchor}` : "";
  return query ? `/notifications?${query}${hash}` : `/notifications${hash}`;
}

/** Only local /notifications paths are accepted for post-action redirects. */
export function safeNotificationReturnTo(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  if (!value.startsWith("/notifications")) return "/notifications";
  if (value.startsWith("//") || value.includes("://")) return "/notifications";
  return value;
}

export function withNotificationParam(
  path: string,
  key: "notice" | "error",
  value: string,
): string {
  const safePath = safeNotificationReturnTo(path);
  const [beforeHash, hash = ""] = safePath.split("#", 2);
  const [pathname, query = ""] = beforeHash.split("?", 2);
  const params = new URLSearchParams(query);
  params.delete("notice");
  params.delete("error");
  if (value) params.set(key, value);
  const nextQuery = params.toString();
  const base = nextQuery ? `${pathname}?${nextQuery}` : pathname;
  return hash ? `${base}#${hash}` : base;
}

export function notificationNoticeLabel(value: string | undefined): string | null {
  if (!value) return null;
  return NOTIFICATION_NOTICE_LABELS[value] ?? null;
}

export function notificationErrorMessage(
  code: string,
  message: string,
  fallback = "The notification action could not be completed.",
): string {
  switch (code) {
    case "FORBIDDEN":
      return "You can only update your own notifications.";
    case "ACTOR_REQUIRED":
      return "Your session actor could not be resolved. Sign in again to continue.";
    case "NOT_FOUND":
      return "That notification is no longer available.";
    case "NOT_RETRYABLE":
      return "Sent notifications cannot be retried.";
    case "VALIDATION_FAILED":
      return message || "Check the selected notification and filters.";
    default:
      return message || fallback;
  }
}

export function outboxRecipientLabel(
  item: Pick<NotificationOutboxItem, "recipient_name" | "recipient_phone_masked" | "recipient_user_id">,
): string {
  const phone = item.recipient_phone_masked ?? "—";
  if (item.recipient_name) return `${item.recipient_name} · ${phone}`;
  if (item.recipient_user_id) return `${item.recipient_user_id.slice(0, 8)} · ${phone}`;
  return `Legacy · ${phone}`;
}

export interface OutboxHealthCard {
  key: string;
  label: string;
  value: string;
  detail: string;
  tone?: "warn";
}

/** MDA-290: compact age formatting for outbox oldest-pending freshness. */
export function formatOutboxAge(
  seconds: number | null | undefined,
): string {
  if (
    seconds === null ||
    seconds === undefined ||
    !Number.isFinite(seconds)
  ) {
    return "—";
  }
  const total = Math.max(0, Math.floor(seconds));
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${total % 60}s`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

/**
 * MDA-290: outbox-wide delivery health cards. Definitions follow the existing
 * outbox statuses and NTF freshness objective (oldest pending under SLO).
 */
export function outboxHealthCards(
  summary: NotificationOutboxSummary | null | undefined,
): OutboxHealthCard[] {
  if (!summary) return [];
  const pendingDetail =
    summary.pending === 1
      ? "1 row awaiting delivery"
      : `${summary.pending} rows awaiting delivery`;
  let ageDetail = "No pending deliveries";
  if (summary.oldest_pending_age_seconds !== null) {
    ageDetail = summary.freshness_slo_breached
      ? `Breached ${summary.freshness_slo_seconds}s freshness SLO`
      : `Within ${summary.freshness_slo_seconds}s freshness SLO`;
  }
  return [
    {
      key: "pending",
      label: "Pending backlog",
      value: String(summary.pending),
      detail: pendingDetail,
    },
    {
      key: "oldest-pending",
      label: "Oldest pending",
      value: formatOutboxAge(summary.oldest_pending_age_seconds),
      detail: ageDetail,
      tone: summary.freshness_slo_breached ? "warn" : undefined,
    },
    {
      key: "failed",
      label: "Failed",
      value: String(summary.failed),
      detail:
        summary.failed > 0
          ? "Retry failed rows from the table"
          : "No failed deliveries",
    },
    {
      key: "sent",
      label: "Sent",
      value: String(summary.sent),
      detail: `${summary.total} outbox row${summary.total === 1 ? "" : "s"} total`,
    },
  ];
}

/** Flow 08 rows 92-93: safe source/tag label derived from template/event keys. */
export function notificationSourceLabel(item: {
  template_key?: string | null;
  event?: string | null;
}): string {
  const key = `${item.template_key ?? ""} ${item.event ?? ""}`.toLowerCase();
  if (key.includes("centre") || key.includes("change_request")) {
    return "Centre approvals";
  }
  if (key.includes("ticket")) return "Service tickets";
  if (
    key.includes("material") ||
    key.includes("inventory") ||
    key.includes("transfer") ||
    key.includes("count")
  ) {
    return "Inventory";
  }
  if (
    key.includes("quotation") ||
    key.includes("purchase_order") ||
    key.includes("commercial") ||
    key.includes("release")
  ) {
    return "Commercial";
  }
  return "Notification";
}

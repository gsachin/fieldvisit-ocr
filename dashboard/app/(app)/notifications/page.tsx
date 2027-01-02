import Link from "next/link";

import { ConfirmActionForm } from "@/components/ConfirmActionForm";
import { PendingSubmitButton } from "@/components/PendingSubmitButton";
import { StatusPill } from "@/components/StatusPill";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { apiGet } from "@/infrastructure/api";
import {
  AUTHENTICATED_ROLES,
  SYSTEM_ADMIN_ROLES,
  hasRole,
  requireRole,
} from "@/infrastructure/auth";
import {
  formatDateTime,
  relativeAge,
  statusLabel,
  utcTimestampTitle,
} from "@/lib/format";
import { isLedgerCursor } from "@/lib/inventory-ledger";
import {
  OUTBOX_STATUS_OPTIONS,
  buildNotificationsHref,
  inboxQuery,
  notificationNoticeLabel,
  notificationSourceLabel,
  outboxHealthCards,
  outboxRecipientLabel,
  parseNotificationTab,
  parseOutboxFilters,
} from "@/lib/notifications";
import type {
  NotificationInboxList,
  NotificationOutboxList,
} from "@/domain/types";
import {
  dismissNotificationAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
  restoreNotificationAction,
  retryNotificationOutboxAction,
} from "./actions";

export const metadata = { title: "Notifications" };

export const dynamic = "force-dynamic";

export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    cursor?: string;
    outbox_status?: string;
    outbox_template?: string;
    outbox_from?: string;
    outbox_to?: string;
    outbox_cursor?: string;
    notice?: string;
    error?: string;
  }>;
}) {
  const session = await requireRole(AUTHENTICATED_ROLES);
  const isSystemAdmin = hasRole(session, SYSTEM_ADMIN_ROLES);
  const params = await searchParams;
  const tab = parseNotificationTab(params.status);
  const rawCursor = (params.cursor ?? "").trim();
  const cursor = rawCursor && isLedgerCursor(rawCursor) ? rawCursor : "";
  const cursorError =
    rawCursor && !cursor
      ? "The page cursor is not valid. Start from the newest notifications."
      : null;

  let inbox: NotificationInboxList = {
    items: [],
    next_cursor: null,
    unread_count: 0,
  };
  let inboxError: string | null = cursorError;
  if (!cursorError) {
    try {
      inbox = await apiGet<NotificationInboxList>(
        `/v1/notifications?${inboxQuery({ status: tab, cursor })}`,
        session.phone,
      );
    } catch (err) {
      inboxError =
        err instanceof Error ? err.message : "Notifications could not load.";
    }
  }

  // WEB-05: the list can fail while the count endpoint still succeeds. Keep
  // the header/tab count aligned with the sidebar badge and show the error
  // with Retry instead of a misleading "0 unread" empty tab.
  let unreadCount = inbox.unread_count;
  if (inboxError) {
    try {
      const count = await apiGet<{ unread_count?: number; count?: number }>(
        "/v1/notifications/unread-count",
        session.phone,
      );
      const value = count.unread_count ?? count.count;
      if (typeof value === "number" && Number.isFinite(value)) {
        unreadCount = Math.max(0, Math.floor(value));
      }
    } catch {
      // Both calls failed; the error banner and Retry remain available.
    }
  }

  // G6 empty-state guidance: when Unread is empty but All is not, offer a
  // direct "View all" link instead of implying the inbox has no items.
  let showViewAll = false;
  if (tab === "unread" && inbox.items.length === 0 && !inboxError) {
    try {
      const anyAll = await apiGet<NotificationInboxList>(
        `/v1/notifications?${inboxQuery({ status: "all", limit: 1 })}`,
        session.phone,
      );
      showViewAll = anyAll.items.length > 0;
    } catch {
      showViewAll = false;
    }
  }

  const outbox = isSystemAdmin
    ? parseOutboxFilters({
        status: params.outbox_status,
        template: params.outbox_template,
        date_from: params.outbox_from,
        date_to: params.outbox_to,
        cursor: params.outbox_cursor,
      })
    : null;
  let outboxList: NotificationOutboxList = { items: [], next_cursor: null };
  let outboxError: string | null = outbox?.error ?? null;
  if (isSystemAdmin && outbox && !outbox.error) {
    try {
      outboxList = await apiGet<NotificationOutboxList>(
        `/v1/notifications/outbox?${outbox.query}`,
        session.phone,
      );
    } catch (err) {
      outboxError =
        err instanceof Error ? err.message : "Delivery rows could not load.";
    }
  }

  const outboxFields = outbox
    ? {
        outboxStatus: outbox.filters.status,
        outboxTemplate: outbox.filters.template,
        outboxFrom: outbox.filters.date_from,
        outboxTo: outbox.filters.date_to,
      }
    : {};
  const returnTo = buildNotificationsHref({
    status: tab,
    cursor,
    ...outboxFields,
    outboxCursor: outbox?.filters.cursor,
  });
  const outboxReturnTo = buildNotificationsHref({
    status: tab,
    cursor,
    ...outboxFields,
    outboxCursor: outbox?.filters.cursor,
    anchor: "delivery-monitor",
  });
  const notice = notificationNoticeLabel(params.notice);
  const errorMessage = params.error ?? null;
  const hasOutboxFilters = Boolean(
    outbox &&
      (outbox.filters.status ||
        outbox.filters.template ||
        outbox.filters.date_from ||
        outbox.filters.date_to),
  );
  const outboxSummary = outboxList.summary ?? null;
  const healthCards = outboxHealthCards(outboxSummary);

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Your approval alerts, acknowledgements and delivery updates."
        meta={
          <>
            <span>
              {unreadCount} unread notification
              {unreadCount === 1 ? "" : "s"}
            </span>
            {isSystemAdmin ? (
              <a className="inline-link" href="#delivery-monitor">
                Delivery monitor
              </a>
            ) : null}
          </>
        }
      />

      {notice ? (
        <div className="banner banner-ok" role="status">
          {notice}
        </div>
      ) : null}
      {errorMessage ? (
        <div className="banner banner-error" role="alert">
          {errorMessage}
        </div>
      ) : null}

      <Panel
        title="Inbox"
        aside={
          <span className="panel-aside">
            Only notifications addressed to you · state is per user
          </span>
        }
      >
        <div className="notification-toolbar">
          <nav className="panel-tabs" aria-label="Notification tabs">
            <Link
              className={`panel-tab ${tab === "all" ? "panel-tab-active" : ""}`}
              aria-current={tab === "all" ? "page" : undefined}
              href={buildNotificationsHref({
                status: "all",
                ...outboxFields,
                outboxCursor: outbox?.filters.cursor,
              })}
            >
              All
            </Link>
            <Link
              className={`panel-tab ${
                tab === "unread" ? "panel-tab-active" : ""
              }`}
              aria-current={tab === "unread" ? "page" : undefined}
              href={buildNotificationsHref({
                status: "unread",
                ...outboxFields,
                outboxCursor: outbox?.filters.cursor,
              })}
            >
              Unread ({unreadCount})
            </Link>
            <Link
              className={`panel-tab ${
                tab === "archived" ? "panel-tab-active" : ""
              }`}
              aria-current={tab === "archived" ? "page" : undefined}
              href={buildNotificationsHref({
                status: "archived",
                ...outboxFields,
                outboxCursor: outbox?.filters.cursor,
              })}
            >
              Archived
            </Link>
            {isSystemAdmin ? (
              <a
                className="panel-tab panel-tab-link"
                href={buildNotificationsHref({
                  status: tab,
                  cursor,
                  ...outboxFields,
                  outboxCursor: outbox?.filters.cursor,
                  anchor: "delivery-monitor",
                })}
              >
                Delivery monitor
              </a>
            ) : null}
          </nav>
          {unreadCount > 0 ? (
            <form action={markAllNotificationsReadAction}>
              <input type="hidden" name="returnTo" value={returnTo} />
              <PendingSubmitButton
                label="Mark all read"
                pendingLabel="Marking read…"
              />
            </form>
          ) : null}
        </div>

        <div className="banner banner-info" role="note">
          Open a notification to jump to the related record. Unread items are
          highlighted with an icon + label, never colour alone. The Delivery
          monitor tab is visible to System admin only.
        </div>

        {inboxError ? (
          <div className="banner banner-error" role="alert">
            {inboxError}{" "}
            <Link
              className="inline-link"
              href={buildNotificationsHref({
                status: tab,
                ...outboxFields,
              })}
            >
              Retry
            </Link>
          </div>
        ) : null}

        {inbox.items.length === 0 && !inboxError ? (
          <EmptyState
            title={
              tab === "unread"
                ? "You’re all caught up"
                : tab === "archived"
                  ? "No archived notifications"
                  : "No notifications yet"
            }
            body={
              tab === "unread"
                ? "New approval requests, decisions and acknowledgements will appear here."
                : tab === "archived"
                  ? "Dismissed notifications appear here; restore one to return it to your inbox."
                  : "Notifications addressed to you will appear here."
            }
            action={
              showViewAll ? (
                <Link
                  className="btn"
                  href={buildNotificationsHref({
                    status: "all",
                    ...outboxFields,
                    outboxCursor: outbox?.filters.cursor,
                  })}
                >
                  View all
                </Link>
              ) : undefined
            }
          />
        ) : inbox.items.length > 0 ? (
          <ul className="notification-list">
            {inbox.items.map((item) => (
              <li
                key={item.id}
                className={`notification-item ${
                  item.unread ? "notification-item-unread" : ""
                }`}
              >
                <div className="notification-item-body">
                  <div className="notification-item-head">
                    <h3 className="notification-title">{item.title}</h3>
                    <StatusPill
                      status={
                        item.dismissed_at
                          ? "cancelled"
                          : item.unread
                            ? "pending"
                            : "approved"
                      }
                      label={
                        item.dismissed_at
                          ? "Dismissed"
                          : item.unread
                            ? "◷ Unread"
                            : "Read"
                      }
                    />
                  </div>
                  <p className="notification-summary">{item.summary}</p>
                  <div className="notification-meta">
                    <span className="notification-source">
                      {notificationSourceLabel(item)}
                    </span>
                    <time dateTime={item.created_at}>
                      {formatDateTime(item.created_at)}
                    </time>
                    <span>{relativeAge(item.created_at)}</span>
                    {item.current_status ? (
                      <span>
                        Current status: {statusLabel(item.current_status)}
                      </span>
                    ) : null}
                    {item.read_at ? (
                      <span>Read {formatDateTime(item.read_at)}</span>
                    ) : null}
                    {item.dismissed_at ? (
                      <span>
                        <span>Dismissed {formatDateTime(item.dismissed_at)}</span>
                      </span>
                    ) : null}
                  </div>
                  {item.entity_links.length > 0 ? (
                    <div className="notification-links">
                      {item.entity_links.map((link) => (
                        <Link
                          key={`${link.entity}-${link.entity_id}`}
                          className="inline-link"
                          href={link.href}
                        >
                          {link.label}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
                <div className="notification-actions">
                  {item.entity_links.length > 0 ? (
                    <Link
                      className="btn"
                      href={item.entity_links[0].href}
                    >
                      Open
                    </Link>
                  ) : null}
                  {item.dismissed_at ? (
                    <form action={restoreNotificationAction}>
                      <input
                        type="hidden"
                        name="notificationId"
                        value={item.id}
                      />
                      <input type="hidden" name="returnTo" value={returnTo} />
                      <PendingSubmitButton
                        label="Restore"
                        pendingLabel="Restoring…"
                      />
                    </form>
                  ) : (
                    <>
                      {item.unread ? (
                        <form action={markNotificationReadAction}>
                          <input
                            type="hidden"
                            name="notificationId"
                            value={item.id}
                          />
                          <input
                            type="hidden"
                            name="returnTo"
                            value={returnTo}
                          />
                          <PendingSubmitButton
                            label="Mark read"
                            pendingLabel="Updating…"
                          />
                        </form>
                      ) : null}
                      <form action={dismissNotificationAction}>
                        <input
                          type="hidden"
                          name="notificationId"
                          value={item.id}
                        />
                        <input
                          type="hidden"
                          name="returnTo"
                          value={returnTo}
                        />
                        <PendingSubmitButton
                          label="Dismiss"
                          pendingLabel="Dismissing…"
                        />
                      </form>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        {inbox.next_cursor || cursor ? (
          <div className="ledger-pager">
            <span className="muted">
              {inbox.items.length} shown · {unreadCount} unread
            </span>
            <div className="decision-actions">
              {cursor ? (
                <Link
                  className="btn"
                  href={buildNotificationsHref({
                    status: tab,
                    ...outboxFields,
                    outboxCursor: outbox?.filters.cursor,
                  })}
                >
                  Newest
                </Link>
              ) : null}
              {inbox.next_cursor ? (
                <Link
                  className="btn"
                  href={buildNotificationsHref({
                    status: tab,
                    cursor: inbox.next_cursor,
                    ...outboxFields,
                    outboxCursor: outbox?.filters.cursor,
                  })}
                >
                  Load more
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </Panel>

      {isSystemAdmin && outbox ? (
        <Panel
          id="delivery-monitor"
          title="Delivery monitor"
          aside={
            <span className="panel-aside">
              System admin only · recipient phones masked · no payloads
            </span>
          }
        >
          {outboxSummary ? (
            <section
              className="outbox-health"
              aria-label="Delivery health metrics"
            >
              <div className="outbox-health-head">
                <div>
                  <h3 className="outbox-health-title">
                    Outbox-wide delivery health
                  </h3>
                  <p className="outbox-health-note">
                    All statuses, unfiltered · refreshed on page load ·{" "}
                    <time
                      dateTime={outboxSummary.generated_at}
                      title={utcTimestampTitle(outboxSummary.generated_at)}
                    >
                      measured {formatDateTime(outboxSummary.generated_at)}
                    </time>
                  </p>
                </div>
                <Link className="btn" href={outboxReturnTo}>
                  Refresh delivery health
                </Link>
              </div>
              <div className="outbox-health-grid">
                {healthCards.map((card) => (
                  <div
                    key={card.key}
                    className={`outbox-health-card${
                      card.tone === "warn" ? " outbox-health-card-warn" : ""
                    }`}
                  >
                    <span className="outbox-health-label">{card.label}</span>
                    <strong className="outbox-health-value">
                      {card.value}
                    </strong>
                    <span className="outbox-health-detail">
                      {card.detail}
                    </span>
                  </div>
                ))}
              </div>
              <p className="outbox-health-scope">
                Covers outbox backlog, failed deliveries and oldest pending
                age against the {outboxSummary.freshness_slo_seconds}s NTF
                freshness SLO. Approval queue ageing and broader integration
                health are not included.
              </p>
            </section>
          ) : !outboxError ? (
            <p className="muted outbox-health-unavailable">
              Delivery health summary unavailable for this response.
            </p>
          ) : null}

          <form className="ledger-filters" action="/notifications" method="get">
            {tab === "all" ? (
              <input type="hidden" name="status" value="all" />
            ) : null}
            <div className="field">
              <label htmlFor="outbox-status-filter">Status</label>
              <select
                id="outbox-status-filter"
                name="outbox_status"
                defaultValue={outbox.filters.status}
              >
                {OUTBOX_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="outbox-template-filter">Template</label>
              <input
                id="outbox-template-filter"
                name="outbox_template"
                type="text"
                defaultValue={outbox.filters.template}
                maxLength={80}
                placeholder="e.g. material_pending_approval"
              />
            </div>
            <div className="field">
              <label htmlFor="outbox-from-filter">From date</label>
              <input
                id="outbox-from-filter"
                name="outbox_from"
                type="date"
                defaultValue={outbox.filters.date_from}
              />
            </div>
            <div className="field">
              <label htmlFor="outbox-to-filter">To date</label>
              <input
                id="outbox-to-filter"
                name="outbox_to"
                type="date"
                defaultValue={outbox.filters.date_to}
              />
            </div>
            <div className="ledger-actions">
              <button className="btn btn-primary" type="submit">
                Apply delivery filters
              </button>
              {hasOutboxFilters || outbox.filters.cursor ? (
                <Link
                  className="btn"
                  href={buildNotificationsHref({
                    status: tab,
                    anchor: "delivery-monitor",
                  })}
                >
                  Clear
                </Link>
              ) : null}
            </div>
          </form>

          {outboxError ? (
            <div className="banner banner-error" role="alert">
              {outboxError}{" "}
              <Link
                className="inline-link"
                href={buildNotificationsHref({
                  status: tab,
                  anchor: "delivery-monitor",
                })}
              >
                Reset delivery filters
              </Link>
            </div>
          ) : null}

          {outboxList.items.length === 0 && !outboxError ? (
            <EmptyState
              title="No delivery rows match"
              body="Failed and pending outbox rows appear here with their delivery status and masked recipient details."
            />
          ) : outboxList.items.length > 0 ? (
            <>
              <div
                className="audit-table-wrap"
                role="region"
                aria-label="Delivery monitor table, horizontally scrollable"
                tabIndex={0}
              >
                <table className="audit-table outbox-table">
                  <caption className="sr-only">
                    Notification delivery outbox rows with masked recipients
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Created</th>
                      <th scope="col">Recipient</th>
                      <th scope="col">Template / event</th>
                      <th scope="col">Status</th>
                      <th scope="col">Attempts</th>
                      <th scope="col">Next attempt</th>
                      <th scope="col">Channel / provider</th>
                      <th scope="col">Last error</th>
                      <th scope="col">Sent</th>
                      <th scope="col">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {outboxList.items.map((item) => (
                      <tr key={item.id}>
                        <td className="audit-time-cell">
                          <time dateTime={item.created_at}>
                            {formatDateTime(item.created_at)}
                          </time>
                        </td>
                        <td>{outboxRecipientLabel(item)}</td>
                        <td>
                          <span className="table-title">
                            {item.template_key}
                          </span>
                          <span className="queue-sub">
                            {item.event ?? "—"}
                          </span>
                        </td>
                        <td>
                          <StatusPill
                            status={item.status}
                            label={statusLabel(item.status)}
                          />
                        </td>
                        <td className="mono">{item.attempts}</td>
                        <td>{formatDateTime(item.next_attempt_at)}</td>
                        <td>
                          {item.channel ?? "—"}
                          {item.provider ? ` · ${item.provider}` : ""}
                        </td>
                        <td>{item.last_error_code ?? "—"}</td>
                        <td>{formatDateTime(item.sent_at)}</td>
                        <td>
                          {item.status === "failed" ? (
                            <ConfirmActionForm
                              action={retryNotificationOutboxAction}
                              hidden={{
                                outboxId: item.id,
                                returnTo: outboxReturnTo,
                              }}
                              triggerLabel="Retry"
                              title="Retry notification delivery"
                              pendingLabel="Re-queueing…"
                              confirmLabel="Retry delivery"
                              confirmClassName="btn btn-danger"
                            >
                              <p>
                                Re-queue this failed notification? Delivery is
                                attempted again without creating a duplicate
                                inbox item.
                              </p>
                              <p>
                                Template: <code>{item.template_key}</code>
                              </p>
                            </ConfirmActionForm>
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {outboxList.next_cursor || outbox.filters.cursor ? (
                <div className="ledger-pager">
                  <span className="muted">
                    {outboxList.items.length} delivery row
                    {outboxList.items.length === 1 ? "" : "s"} shown
                  </span>
                  <div className="decision-actions">
                    {outbox.filters.cursor ? (
                      <Link
                        className="btn"
                        href={buildNotificationsHref({
                          status: tab,
                          ...outboxFields,
                          anchor: "delivery-monitor",
                        })}
                      >
                        First page
                      </Link>
                    ) : null}
                    {outboxList.next_cursor ? (
                      <Link
                        className="btn"
                        href={buildNotificationsHref({
                          status: tab,
                          ...outboxFields,
                          outboxCursor: outboxList.next_cursor,
                          anchor: "delivery-monitor",
                        })}
                      >
                        More delivery rows
                      </Link>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
        </Panel>
      ) : null}
    </>
  );
}

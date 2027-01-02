import { Sidebar } from "@/components/Sidebar";
import { Topbar } from "@/components/Topbar";
import type { NotificationUnreadCount, PendingSummary } from "@/domain/types";
import { apiGet } from "@/infrastructure/api";
import {
  APPROVER_ROLES,
  INVENTORY_ROLES,
  MODEL_REVIEW_ROLES,
  hasRole,
  requireSession,
} from "@/infrastructure/auth";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();
  // MW-01.3: nav pending badge uses the SQL-counted summary (best-effort;
  // pages still work if the summary call fails). MW-16 adds the per-user
  // unread notification count as a separate badge.
  const [pendingSummary, queuePendingCount, equipmentPendingCount, unreadSummary] =
    await Promise.all([
    (async (): Promise<PendingSummary | null> => {
      if (!hasRole(session, INVENTORY_ROLES)) return null;
      try {
        return await apiGet<PendingSummary>(
          "/v1/inventory/pending-summary",
          session.phone,
        );
      } catch {
        return null;
      }
    })(),
    (async (): Promise<number | null> => {
      if (!hasRole(session, APPROVER_ROLES)) return null;
      try {
        const page = await apiGet<{ counts?: Record<string, number> }>(
          "/v1/change-requests?status=pending&limit=1",
          session.phone,
        );
        return typeof page.counts?.pending === "number"
          ? page.counts.pending
          : null;
      } catch {
        return null;
      }
    })(),
    (async (): Promise<number | null> => {
      if (!hasRole(session, MODEL_REVIEW_ROLES)) return null;
      try {
        const page = await apiGet<{
          total_count?: number;
          state_counts?: Record<string, number>;
        }>("/v1/equipment?model_review_state=pending&limit=1", session.phone);
        if (typeof page.state_counts?.pending === "number") {
          return page.state_counts.pending;
        }
        return typeof page.total_count === "number" ? page.total_count : null;
      } catch {
        return null;
      }
    })(),
    (async (): Promise<NotificationUnreadCount | null> => {
      try {
        return await apiGet<NotificationUnreadCount>(
          "/v1/notifications/unread-count",
          session.phone,
        );
      } catch {
        return null;
      }
    })(),
  ]);
  const pendingCount = pendingSummary?.pending_count ?? null;
  const unreadCount =
    unreadSummary?.unread_count ?? unreadSummary?.count ?? null;
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>
      <div className="shell">
        <Sidebar
          session={session}
          pendingCount={pendingCount}
          queuePendingCount={queuePendingCount}
          equipmentPendingCount={equipmentPendingCount}
          unreadCount={unreadCount}
        />
        <div className="app-column">
          <Topbar
            roles={session.roles}
            name={session.name}
            unreadCount={unreadCount}
          />
          <main id="main-content" tabIndex={-1} className="workspace">
            {children}
          </main>
        </div>
      </div>
    </>
  );
}

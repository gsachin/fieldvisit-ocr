import { Sidebar } from "@/components/Sidebar";
import type { NotificationUnreadCount, PendingSummary } from "@/domain/types";
import { apiGet } from "@/infrastructure/api";
import {
  INVENTORY_ROLES,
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
  const [pendingSummary, unreadSummary] = await Promise.all([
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
    <div className="shell">
      <Sidebar
        session={session}
        pendingCount={pendingCount}
        unreadCount={unreadCount}
      />
      <main className="workspace">{children}</main>
    </div>
  );
}

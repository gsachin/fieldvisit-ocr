import Link from "next/link";

import { logoutAction } from "@/app/login/actions";
import { homeRouteForRoles, roleLabel } from "@/domain/access";
import type { Session } from "@/domain/types";

import { Brand } from "@/components/ui/Brand";
import { NavLinks } from "./NavLinks";
import { NotificationBadgeRefresher } from "./NotificationBadgeRefresher";

export function Sidebar({
  session,
  pendingCount = null,
  queuePendingCount = null,
  equipmentPendingCount = null,
  unreadCount = null,
}: {
  session: Session;
  pendingCount?: number | null;
  queuePendingCount?: number | null;
  equipmentPendingCount?: number | null;
  unreadCount?: number | null;
}) {
  const home = homeRouteForRoles(session.roles);
  return (
    <aside className="sidebar">
      <Link
        href={home}
        className="brand-link"
        aria-label="Anita Medical Operations console"
      >
        <Brand />
      </Link>
      <NavLinks
        roles={session.roles}
        pendingCount={pendingCount}
        queuePendingCount={queuePendingCount}
        equipmentPendingCount={equipmentPendingCount}
        unreadCount={unreadCount}
      />
      <NotificationBadgeRefresher />
      <div className="sidebar-user">
        <div>
          <div className="name">{session.name}</div>
          <div className="roles">
            {session.roles.map((role) => roleLabel(role)).join(" · ")}
          </div>
        </div>
        <form action={logoutAction}>
          <button className="logout" type="submit">
            Sign out
          </button>
        </form>
      </div>
    </aside>
  );
}

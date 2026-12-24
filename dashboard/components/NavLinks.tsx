"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { activeNavHref, visibleNavLinks } from "@/domain/access";
import { formatPendingBadge } from "@/lib/inventory-stock";
import { formatUnreadBadge, unreadBadgeLabel } from "@/lib/notifications";

export function NavLinks({
  roles = [],
  pendingCount = null,
  queuePendingCount = null,
  equipmentPendingCount = null,
  unreadCount = null,
}: {
  roles?: string[];
  pendingCount?: number | null;
  queuePendingCount?: number | null;
  equipmentPendingCount?: number | null;
  unreadCount?: number | null;
}) {
  const pathname = usePathname();
  const visible = visibleNavLinks(roles);
  const activeHref = activeNavHref(pathname, visible);
  const inventoryBadge = formatPendingBadge(pendingCount);
  const queueBadge = formatPendingBadge(queuePendingCount);
  const equipmentBadge = formatPendingBadge(equipmentPendingCount);
  const notificationBadge = formatUnreadBadge(unreadCount);
  return (
    <nav className="nav" aria-label="Main">
      {visible.map((link) => {
        const active = activeHref === link.href;
        const badge =
          link.href === "/inventory"
            ? inventoryBadge
            : link.href === "/queue"
              ? queueBadge
              : link.href === "/equipment/review"
                ? equipmentBadge
                : link.href === "/notifications"
                  ? notificationBadge
                  : "";
        const badgeLabel =
          link.href === "/queue"
            ? `${queuePendingCount} pending centre approvals`
            : link.href === "/equipment/review"
              ? `${equipmentPendingCount} pending equipment reviews`
              : link.href === "/notifications"
                ? unreadBadgeLabel(unreadCount)
                : `${pendingCount} pending inventory movements`;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
          >
            <span>{link.label}</span>
            {badge ? (
              <span className="nav-badge" aria-label={badgeLabel}>
                {badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

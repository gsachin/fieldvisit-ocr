"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import {
  NAV_GROUPS,
  activeNavHref,
  visibleNavGroups,
  type NavGroupId,
} from "@/domain/access";
import { formatPendingBadge } from "@/lib/inventory-stock";
import { formatUnreadBadge, unreadBadgeLabel } from "@/lib/notifications";

export const NAV_COLLAPSED_STORAGE_KEY = "anita.nav.collapsedGroups.v1";

const VALID_GROUPS = new Set<string>(NAV_GROUPS.map((group) => group.id));

function readCollapsedGroups(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(NAV_COLLAPSED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(
      parsed.filter(
        (value): value is string =>
          typeof value === "string" && VALID_GROUPS.has(value),
      ),
    );
  } catch {
    return new Set();
  }
}

function writeCollapsedGroups(collapsed: Set<string>) {
  if (typeof window === "undefined") return;
  try {
    if (collapsed.size === 0) {
      window.localStorage.removeItem(NAV_COLLAPSED_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(
      NAV_COLLAPSED_STORAGE_KEY,
      JSON.stringify(Array.from(collapsed)),
    );
  } catch {
    // Storage can be unavailable (private mode/quota); collapse still works
    // for the current render tree without persistence.
  }
}

// Per-link icons for the sidebar follow the Flow 03 navigation map. They are
// decorative only; the link's visible label and accessible name stay text.
function LinkIcon({ href }: { href: string }) {
  const common = {
    width: 14,
    height: 14,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (href === "/queue") {
    return (
      <svg {...common}>
        <path d="M5 12.5l4.2 4.2L19 7" />
      </svg>
    );
  }
  if (href === "/tickets") {
    return (
      <svg {...common}>
        <path d="M7 4h10v17H7z" />
        <path d="M9 4V2h6v2" />
        <path d="M9 10h6M9 14h6" />
      </svg>
    );
  }
  if (href === "/commercial") {
    return (
      <svg {...common}>
        <path d="M6 3h9l4 4v14H6z" />
        <path d="M14 3v5h5" />
        <path d="M9 12h6M9 16h4" />
      </svg>
    );
  }
  if (href === "/commercial/approvals") {
    return (
      <svg {...common}>
        <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
        <path d="M8.7 12.2l2.3 2.3 4.4-4.4" />
      </svg>
    );
  }
  if (href === "/inventory") {
    return (
      <svg {...common}>
        <path d="M3 8l9-4 9 4-9 4-9-4z" />
        <path d="M3 8v8l9 4 9-4V8" />
        <path d="M12 12v8" />
      </svg>
    );
  }
  if (href === "/inventory/materials") {
    return (
      <svg {...common}>
        <path d="M20.6 13.4L11 3.8H4v7l9.6 9.6a2 2 0 0 0 2.8 0l4.2-4.2a2 2 0 0 0 0-2.8z" />
        <circle cx="7.5" cy="7.5" r="1.2" />
      </svg>
    );
  }
  if (href === "/inventory/receipts") {
    return (
      <svg {...common}>
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
        <path d="M9 8h6M9 12h6M9 16h4" />
      </svg>
    );
  }
  if (href === "/inventory/transfers") {
    return (
      <svg {...common}>
        <path d="M4 7h13" />
        <path d="M14 4l3 3-3 3" />
        <path d="M20 17H7" />
        <path d="M10 14l-3 3 3 3" />
      </svg>
    );
  }
  if (href === "/inventory/cycle-counts") {
    return (
      <svg {...common}>
        <path d="M20 11a8 8 0 1 0-2.3 5.7" />
        <path d="M20 4v7h-7" />
      </svg>
    );
  }
  if (href === "/inventory/locations") {
    return (
      <svg {...common}>
        <path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11z" />
        <circle cx="12" cy="10" r="2.5" />
      </svg>
    );
  }
  if (href === "/inventory/holds") {
    return (
      <svg {...common}>
        <rect x="5" y="11" width="14" height="9" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
    );
  }
  if (href === "/centres") {
    return (
      <svg {...common}>
        <path d="M5 4h11a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2z" />
        <path d="M8 8h6M8 12h5" />
      </svg>
    );
  }
  if (href === "/admin/models") {
    return (
      <svg {...common}>
        <path d="M12 3l9 5-9 5-9-5z" />
        <path d="M3 13l9 5 9-5" />
      </svg>
    );
  }
  if (href === "/admin/service-types") {
    return (
      <svg {...common}>
        <path d="M8 6h12M8 12h12M8 18h12" />
        <circle cx="4" cy="6" r="1" />
        <circle cx="4" cy="12" r="1" />
        <circle cx="4" cy="18" r="1" />
      </svg>
    );
  }
  if (href === "/admin/services" || href === "/admin/import") {
    return href === "/admin/import" ? (
      <svg {...common}>
        <path d="M12 16V4" />
        <path d="M7 9l5-5 5 5" />
        <path d="M5 20h14" />
      </svg>
    ) : (
      <svg {...common}>
        <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
        <path d="M9 8h6M9 12h6M9 16h4" />
      </svg>
    );
  }
  if (href === "/equipment/review") {
    return (
      <svg {...common}>
        <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
        <path d="M8.7 12.2l2.3 2.3 4.4-4.4" />
      </svg>
    );
  }
  if (href === "/reports") {
    return (
      <svg {...common}>
        <path d="M4 20h16" />
        <path d="M7 20v-7" />
        <path d="M12 20V6" />
        <path d="M17 20v-4" />
      </svg>
    );
  }
  if (href === "/audit") {
    return (
      <svg {...common}>
        <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
        <path d="M8.7 12.2l2.3 2.3 4.4-4.4" />
      </svg>
    );
  }
  if (href === "/notifications") {
    return (
      <svg {...common}>
        <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6z" />
        <path d="M10 20a2 2 0 0 0 4 0" />
      </svg>
    );
  }
  if (href === "/admin/users" || href === "/admin/teams") {
    return (
      <svg {...common}>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M5 20a7 7 0 0 1 14 0" />
      </svg>
    );
  }
  if (href === "/admin/config") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z" />
      </svg>
    );
  }
  return null;
}

function GroupIcon({ id }: { id: NavGroupId }) {
  const common = {
    width: 14,
    height: 14,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (id === "work") {
    return (
      <svg {...common}>
        <path d="M4 7h16v12H4z" />
        <path d="M9 7V5h6v2" />
        <path d="M4 12h16" />
      </svg>
    );
  }
  if (id === "inventory") {
    return (
      <svg {...common}>
        <path d="M3 8l9-4 9 4-9 4-9-4z" />
        <path d="M3 8v8l9 4 9-4V8" />
        <path d="M12 12v8" />
      </svg>
    );
  }
  if (id === "master_data") {
    return (
      <svg {...common}>
        <ellipse cx="12" cy="6" rx="7" ry="3" />
        <path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
        <path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" />
      </svg>
    );
  }
  if (id === "insight") {
    return (
      <svg {...common}>
        <path d="M4 20h16" />
        <path d="M7 20v-7" />
        <path d="M12 20V6" />
        <path d="M17 20v-4" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z" />
    </svg>
  );
}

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
  const groups = useMemo(() => visibleNavGroups(roles), [roles]);
  const visible = useMemo(
    () => groups.flatMap((group) => group.links),
    [groups],
  );
  const activeHref = activeNavHref(pathname, visible);
  const activeGroupId =
    groups.find((group) =>
      group.links.some((link) => link.href === activeHref),
    )?.id ?? null;
  const inventoryBadge = formatPendingBadge(pendingCount);
  const queueBadge = formatPendingBadge(queuePendingCount);
  const equipmentBadge = formatPendingBadge(equipmentPendingCount);
  const notificationBadge = formatUnreadBadge(unreadCount);

  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const stored = readCollapsedGroups();
    if (activeGroupId) {
      stored.delete(activeGroupId);
      writeCollapsedGroups(stored);
    }
    setCollapsed(stored);
    // Load persisted collapse state once on mount; later active-route changes
    // are handled by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!activeGroupId) return;
    setCollapsed((current) => {
      if (!current.has(activeGroupId)) return current;
      const next = new Set(current);
      next.delete(activeGroupId);
      writeCollapsedGroups(next);
      return next;
    });
  }, [activeGroupId]);

  const toggleGroup = (id: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      writeCollapsedGroups(next);
      return next;
    });
  };

  return (
    <nav className="nav" aria-label="Main">
      {groups.map((group) => {
        const listId = `nav-group-${group.id}`;
        const headingId = `${listId}-label`;
        const expanded = !collapsed.has(group.id);
        return (
          <section
            key={group.id}
            className="nav-group"
            aria-labelledby={headingId}
          >
            <h2 className="nav-group-heading">
              <button
                type="button"
                id={headingId}
                className="nav-group-toggle"
                aria-expanded={expanded}
                aria-controls={listId}
                onClick={() => toggleGroup(group.id)}
              >
                <span className="nav-group-icon">
                  <GroupIcon id={group.id} />
                </span>
                <span className="nav-group-title">{group.label}</span>
                <svg
                  className="nav-group-chevron"
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>
            </h2>
            <ul
              id={listId}
              className="nav-group-list"
              hidden={!expanded}
            >
              {group.links.map((link) => {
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
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={active ? "page" : undefined}
                    >
                      <span className="nav-link-icon">
                        <LinkIcon href={link.href} />
                      </span>
                      <span className="nav-link-label">{link.label}</span>
                      {badge ? (
                        <span className="nav-badge" aria-label={badgeLabel}>
                          {badge}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </nav>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";

import { logoutAction } from "@/app/login/actions";
import { roleLabel } from "@/domain/access";
import { breadcrumbTrailForPathname } from "@/domain/breadcrumbs";
import {
  formatUnreadBadge,
  unreadBadgeLabel,
} from "@/lib/notifications";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + last).toUpperCase() || "?";
}

// Flow 03 row 10: shared app-shell top bar. Breadcrumbs come from the single
// static route map (exact static routes only; dynamic detail pages keep their
// entity-specific page-level Breadcrumbs). No data fetching happens here —
// unread count is passed from the layout's existing best-effort fetch.
export function Topbar({
  roles,
  name,
  unreadCount = null,
}: {
  roles: string[];
  name: string;
  unreadCount?: number | null;
}) {
  const pathname = usePathname();
  const trail = breadcrumbTrailForPathname(pathname ?? "", roles);
  const badge = formatUnreadBadge(unreadCount);
  const bellLabel =
    typeof unreadCount === "number" && unreadCount > 0
      ? `Notifications, ${unreadBadgeLabel(unreadCount)}`
      : "Notifications";
  const roleText = roles.map((role) => roleLabel(role)).join(" · ");

  return (
    <header className="topbar">
      {trail.length > 0 ? (
        <nav className="crumb topbar-crumb" aria-label="Breadcrumb">
          {trail.map((item, index) => (
            <Fragment key={`${item.label}-${index}`}>
              {index > 0 ? (
                <span className="crumb-sep" aria-hidden="true">
                  /
                </span>
              ) : null}
              {item.href ? (
                <Link href={item.href}>{item.label}</Link>
              ) : (
                <span
                  className={item.current ? "crumb-current" : "crumb-plain"}
                  aria-current={item.current ? "page" : undefined}
                >
                  {item.label}
                </span>
              )}
            </Fragment>
          ))}
        </nav>
      ) : (
        <span className="topbar-spacer" aria-hidden="true" />
      )}
      <div className="topbar-right">
        <Link
          href="/notifications"
          className="topbar-icon"
          aria-label={bellLabel}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6z" />
            <path d="M10 20a2 2 0 0 0 4 0" />
          </svg>
          {badge ? <span className="topbar-badge">{badge}</span> : null}
        </Link>
        <details className="topbar-user">
          <summary aria-label={`Account menu for ${name}`}>
            <span className="topbar-avatar" aria-hidden="true">
              {initials(name)}
            </span>
          </summary>
          <div className="topbar-menu">
            <div className="topbar-user-name">{name}</div>
            <div className="topbar-user-roles">{roleText}</div>
            <form action={logoutAction}>
              <button className="logout" type="submit">
                Sign out
              </button>
            </form>
          </div>
        </details>
      </div>
    </header>
  );
}

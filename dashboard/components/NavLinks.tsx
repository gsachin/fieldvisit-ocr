"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const links = [
  { href: "/queue", label: "Approvals" },
  { href: "/tickets", label: "Tickets" },
  { href: "/commercial", label: "Commercial" },
  { href: "/inventory", label: "Inventory" },
  { href: "/centres", label: "Centres" },
];

// Master-data curation; the pages repeat the gate.
const masterLinks = [
  { href: "/equipment/review", label: "Model review" },
  { href: "/admin/models", label: "Models" },
  { href: "/admin/materials", label: "Materials" },
  { href: "/admin/service-types", label: "Service types" },
];

// Account administration is system-admin only; mirrors the server gate.
const systemLinks = [
  { href: "/admin/users", label: "Users" },
  { href: "/admin/teams", label: "Teams" },
  { href: "/admin/config", label: "Configuration" },
];

const reportRoles = [
  "reporting_manager",
  "master_data_admin",
  "system_admin",
  "inventory_user",
];

export function NavLinks({ roles = [] }: { roles?: string[] }) {
  const pathname = usePathname();
  const visible = [
    ...links,
    ...(reportRoles.some((role) => roles.includes(role))
      ? [{ href: "/reports", label: "Reports" }]
      : []),
    ...(roles.includes("master_data_admin") || roles.includes("system_admin")
      ? masterLinks
      : []),
    ...(roles.includes("system_admin") ? systemLinks : []),
  ];
  return (
    <nav className="nav" aria-label="Main">
      {visible.map((link) => {
        const active =
          pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

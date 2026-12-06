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

export function NavLinks() {
  const pathname = usePathname();
  return (
    <nav className="nav" aria-label="Main">
      {links.map((link) => {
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

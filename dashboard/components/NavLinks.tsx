"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { activeNavHref, visibleNavLinks } from "@/domain/access";

export function NavLinks({ roles = [] }: { roles?: string[] }) {
  const pathname = usePathname();
  const visible = visibleNavLinks(roles);
  const activeHref = activeNavHref(pathname, visible);
  return (
    <nav className="nav" aria-label="Main">
      {visible.map((link) => {
        const active = activeHref === link.href;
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

import { Fragment } from "react";
import Link from "next/link";

import {
  breadcrumbTrail,
  type BreadcrumbOptions,
  type BreadcrumbRoute,
} from "@/domain/breadcrumbs";

export function Breadcrumbs({
  route,
  roles,
  currentLabel,
  parentHref,
  includeHome,
}: {
  route: BreadcrumbRoute;
  roles: string[];
} & BreadcrumbOptions) {
  const items = breadcrumbTrail(
    route,
    roles,
    {
      currentLabel,
      parentHref,
      includeHome,
    },
  );
  if (items.length === 0) return null;
  return (
    <nav className="crumb" aria-label="Breadcrumb">
      {items.map((item, index) => (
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
  );
}

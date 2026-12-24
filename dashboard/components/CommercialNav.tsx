import Link from "next/link";

export type CommercialNavSection = "register" | "approvals" | "finance";

/**
 * G12 / MDA-129: consistent Register | Approval inbox (with count) | Finance
 * export sub-navigation across commercial pages.
 */
export function CommercialNav({
  active,
  inboxCount = null,
  canRegister = true,
}: {
  active: CommercialNavSection;
  inboxCount?: number | null;
  canRegister?: boolean;
}) {
  return (
    <nav className="commercial-subnav" aria-label="Commercial sections">
      {canRegister ? (
        <Link
          href="/commercial"
          aria-current={active === "register" ? "page" : undefined}
        >
          Commercial register
        </Link>
      ) : null}
      <Link
        href="/commercial/approvals"
        aria-current={active === "approvals" ? "page" : undefined}
      >
        Approval inbox
        {typeof inboxCount === "number" ? ` (${inboxCount})` : ""}
      </Link>
      <Link
        href="/commercial/finance-export"
        aria-current={active === "finance" ? "page" : undefined}
      >
        Finance export
      </Link>
    </nav>
  );
}

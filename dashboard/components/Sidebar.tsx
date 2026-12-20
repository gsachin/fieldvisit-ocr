import Link from "next/link";

import { logoutAction } from "@/app/login/actions";
import { roleLabel } from "@/domain/access";
import type { Session } from "@/domain/types";

import { Brand } from "@/components/ui/Brand";
import { NavLinks } from "./NavLinks";

export function Sidebar({ session }: { session: Session }) {
  return (
    <aside className="sidebar">
      <Link href="/queue" className="brand-link">
        <Brand />
      </Link>
      <NavLinks roles={session.roles} />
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

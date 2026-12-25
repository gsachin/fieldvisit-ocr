import { redirect } from "next/navigation";

import { homeRouteForRoles } from "@/domain/access";
import { getSession } from "@/infrastructure/auth";

export const metadata = { title: "Home" };

export default async function Home() {
  const session = await getSession();
  redirect(session ? homeRouteForRoles(session.roles) : "/login");
}

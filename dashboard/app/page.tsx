import { redirect } from "next/navigation";

import { getSession } from "@/infrastructure/auth";

export default async function Home() {
  const session = await getSession();
  redirect(session ? "/queue" : "/login");
}

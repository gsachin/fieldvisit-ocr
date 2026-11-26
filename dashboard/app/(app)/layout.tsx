import { Sidebar } from "@/components/Sidebar";
import { requireSession } from "@/infrastructure/auth";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await requireSession();
  return (
    <div className="shell">
      <Sidebar session={session} />
      <main className="workspace">{children}</main>
    </div>
  );
}

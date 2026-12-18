import { getWorkspace } from "@/lib/workspace";
import { MobileNav, Sidebar } from "@/components/nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ws = await getWorkspace();
  return (
    <div className="flex min-h-dvh">
      <Sidebar user={ws.role === "admin" ? { ...ws.user, email: "Admin" } : ws.user} company={ws.company} companies={ws.companies} />
      <div className="min-w-0 flex-1">
        <MobileNav companyName={ws.company.name} />
        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-5 sm:px-6 md:pb-10 md:pt-8">{children}</main>
      </div>
    </div>
  );
}

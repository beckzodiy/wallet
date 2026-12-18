import { redirect } from "next/navigation";
import { getStaffMe } from "@/lib/staff-auth";
import { StaffLoginForm } from "@/components/staff-portal";
import { Logo } from "@/components/auth-form";

export const metadata = { title: "Staff sign in", manifest: "/manifest.webmanifest" };

export default async function StaffLogin() {
  if (await getStaffMe()) redirect("/me");
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo />
          <h1 className="mt-5 text-2xl font-bold tracking-tight">Staff sign in</h1>
          <p className="mt-1 text-sm text-muted">See your balance with the company</p>
        </div>
        <StaffLoginForm />
        <p className="mt-6 text-center text-xs text-faint">No login? Ask your manager to create one for you.</p>
      </div>
    </main>
  );
}

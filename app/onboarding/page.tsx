import { requireUser } from "@/lib/auth";
import { CompanyForm } from "@/components/company-form";
import { Logo } from "@/components/auth-form";

export const metadata = { title: "Set up" };

export default async function Onboarding() {
  const user = await requireUser();
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo />
          <h1 className="mt-5 text-2xl font-bold tracking-tight">Hi {user.name.split(" ")[0]} 👋</h1>
          <p className="mt-1 text-sm text-muted">Create a workspace for your business.</p>
        </div>
        <CompanyForm />
      </div>
    </main>
  );
}
